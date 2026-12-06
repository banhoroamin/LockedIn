"use server";

// Défis : créer, rejoindre (mise), inviter, quitter, annuler, chat, choix des sessions comptées.
// Toutes les écritures passent par le serveur (client admin) après vérification des droits ;
// tout ce qui touche aux pièces passe par des fonctions SQL atomiques.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { getFriendIds } from "@/lib/friends/queries";
import { CHALLENGE_TYPES, sessionEligible } from "@/lib/domain/challenges";
import { addDays, localDateKey, zonedToUtc } from "@/lib/domain/time";
import { daysBetween } from "@/lib/domain/stats";
import {
  backfillSessions,
  cancelAndRefund,
  notifyInvites,
  settleIfDue,
} from "@/lib/challenges/server";
import { t } from "@/lib/i18n";
import type { ActionState } from "./types";

export type ChallengeActionResult = { ok: true } | { ok: false; error: string };

const CATEGORIES = ["study", "work", "reading", "sport", "code", "creative", "other"] as const;

async function me() {
  const profile = await getCurrentProfile();
  return profile && profile.is_activated ? profile : null;
}

function refresh(id?: string) {
  revalidatePath("/challenges");
  if (id) revalidatePath(`/challenges/${id}`);
  revalidatePath("/");
}

const fail = (key: Parameters<typeof t>[0]): ChallengeActionResult => ({ ok: false, error: t(key) });

/** Traduit la réponse de la fonction SQL challenge_join. */
function joinError(code: string): string | null {
  if (code === "ok" || code === "already") return null;
  if (code === "insufficient") return t("challenges.errors.insufficient");
  return t("challenges.errors.closed");
}

// ─── Création ────────────────────────────────────────────────────────────────

const createSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(280).default(""),
    type: z.enum(CHALLENGE_TYPES),
    target: z.coerce.number().int().min(1).max(1000),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    categories: z.array(z.enum(CATEGORIES)).default([]),
    is_public: z.boolean(),
    stake: z.coerce.number().int().min(0).max(10000),
    invite: z.array(z.uuid()).max(30).default([]),
  })
  .refine((v) => v.end_date >= v.start_date, { path: ["end_date"] });

export async function createChallenge(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await me();
  if (!profile) return { error: "unauthenticated" };
  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    type: formData.get("type"),
    target: formData.get("target"),
    start_date: formData.get("start_date"),
    end_date: formData.get("end_date"),
    categories: formData.getAll("categories"),
    is_public: formData.get("is_public") === "on",
    stake: formData.get("stake") || 0,
    invite: formData.getAll("invite"),
  });
  if (!parsed.success) {
    // Message précis pour l'erreur la plus fréquente (Safari sur iPhone ne bloque pas ces dates).
    const datesWrong = parsed.error.issues.some((i) => i.path[0] === "end_date");
    return { error: t(datesWrong ? "challenges.errors.endBeforeStart" : "challenges.errors.invalid") };
  }
  const f = parsed.data;

  const tz = profile.timezone;
  const today = localDateKey(new Date(), tz);
  if (f.start_date < today) return { error: t("challenges.errors.pastStart") };
  if (daysBetween(f.start_date, f.end_date) > 365) return { error: t("challenges.errors.tooLong") };
  // Cible : heures au total (solo, course, équipe) ou minutes par jour (série).
  const targetSeconds = f.type === "streak" ? Math.min(f.target, 720) * 60 : f.target * 3600;

  // On n'invite que des amis.
  const friends = new Set(await getFriendIds(profile.id));
  const invite = [...new Set(f.invite)].filter((id) => friends.has(id));

  const admin = createAdminClient();
  const { data: created, error } = await admin
    .from("challenges")
    .insert({
      creator_id: profile.id,
      name: f.name,
      description: f.description,
      type: f.type,
      target_seconds: targetSeconds,
      starts_at: zonedToUtc(f.start_date, "00:00", tz).toISOString(),
      ends_at: zonedToUtc(addDays(f.end_date, 1), "00:00", tz).toISOString(),
      timezone: tz,
      categories: f.categories.length > 0 ? f.categories : null,
      is_public: f.is_public,
      stake: f.stake,
    })
    .select("id")
    .single();
  if (error || !created) return { error: t("common.error") };

  // Le créateur rejoint son défi (et mise). Solde insuffisant → on annule la création.
  const { data: code } = await admin.rpc("challenge_join", { p_challenge: created.id, p_user: profile.id });
  const problem = joinError(code ?? "closed");
  if (problem) {
    await admin.from("challenges").delete().eq("id", created.id);
    return { error: problem };
  }
  if (invite.length > 0) {
    await admin.from("challenge_participants").insert(
      invite.map((user_id) => ({ challenge_id: created.id, user_id, invited_by: profile.id })),
    );
    await notifyInvites(created.id, profile, invite);
  }
  await backfillSessions(created.id, profile.id);
  refresh();
  redirect(`/challenges/${created.id}`);
}

// ─── Rejoindre / refuser / quitter ───────────────────────────────────────────

async function join(challengeId: string, userId: string): Promise<ChallengeActionResult> {
  const admin = createAdminClient();
  const { data: code, error } = await admin.rpc("challenge_join", { p_challenge: challengeId, p_user: userId });
  if (error) return fail("common.error");
  const problem = joinError(code);
  if (problem) return { ok: false, error: problem };
  await backfillSessions(challengeId, userId);
  refresh(challengeId);
  return { ok: true };
}

/** Rejoindre un défi que je peux voir (invitation ou défi public d'un ami). */
export async function joinChallenge(challengeId: string): Promise<ChallengeActionResult> {
  const profile = await me();
  if (!profile || !z.uuid().safeParse(challengeId).success) return fail("common.error");
  // La RLS dit si je peux voir ce défi.
  const supabase = await createClient();
  const { data } = await supabase.from("challenges").select("id").eq("id", challengeId).maybeSingle();
  if (!data) return fail("challenges.errors.notFound");
  return join(challengeId, profile.id);
}

/** Rejoindre via le lien d'invitation (le code suffit, même pour un défi privé). */
export async function joinByCode(code: string): Promise<ChallengeActionResult & { id?: string }> {
  const profile = await me();
  if (!profile || !/^[a-f0-9]{10}$/.test(code)) return fail("challenges.errors.notFound");
  const admin = createAdminClient();
  const { data } = await admin.from("challenges").select("id").eq("join_code", code).maybeSingle();
  if (!data) return fail("challenges.errors.notFound");
  const res = await join(data.id, profile.id);
  return res.ok ? { ok: true, id: data.id } : res;
}

export async function declineChallenge(challengeId: string): Promise<ChallengeActionResult> {
  const profile = await me();
  if (!profile) return fail("common.error");
  const admin = createAdminClient();
  await admin
    .from("challenge_participants")
    .update({ status: "declined" })
    .eq("challenge_id", challengeId)
    .eq("user_id", profile.id)
    .eq("status", "invited");
  refresh(challengeId);
  return { ok: true };
}

/** Quitter un défi en cours : la mise est rendue, les sessions comptées sont retirées. */
export async function leaveChallenge(challengeId: string): Promise<ChallengeActionResult> {
  const profile = await me();
  if (!profile) return fail("common.error");
  const admin = createAdminClient();
  const { data: c } = await admin.from("challenges").select("creator_id").eq("id", challengeId).maybeSingle();
  if (!c) return fail("challenges.errors.notFound");
  if (c.creator_id === profile.id) return fail("challenges.errors.creatorCantLeave");
  const { data: code } = await admin.rpc("challenge_leave", { p_challenge: challengeId, p_user: profile.id });
  if (code !== "ok") return fail("challenges.errors.closed");
  refresh(challengeId);
  return { ok: true };
}

/** Annuler (créateur seulement) : tout le monde récupère sa mise. */
export async function cancelChallenge(challengeId: string): Promise<ChallengeActionResult> {
  const profile = await me();
  if (!profile) return fail("common.error");
  const admin = createAdminClient();
  const { data: c } = await admin.from("challenges").select("creator_id, status").eq("id", challengeId).maybeSingle();
  if (!c || (c.creator_id !== profile.id && profile.role !== "admin")) return fail("challenges.errors.notFound");
  if (c.status !== "active" || !(await cancelAndRefund(challengeId))) return fail("challenges.errors.closed");
  refresh(challengeId);
  return { ok: true };
}

/** Inviter des amis (tout participant peut inviter ses amis). */
export async function inviteToChallenge(challengeId: string, userIds: string[]): Promise<ChallengeActionResult> {
  const profile = await me();
  if (!profile) return fail("common.error");
  const admin = createAdminClient();
  const [{ data: member }, friendIds] = await Promise.all([
    admin
      .from("challenge_participants")
      .select("user_id, challenge:challenges(status)")
      .eq("challenge_id", challengeId)
      .eq("user_id", profile.id)
      .eq("status", "joined")
      .maybeSingle(),
    getFriendIds(profile.id),
  ]);
  if (!member || member.challenge?.status !== "active") return fail("challenges.errors.closed");
  const friends = new Set(friendIds);
  const ids = [...new Set(userIds)].filter((id) => friends.has(id)).slice(0, 30);
  if (ids.length === 0) return fail("challenges.errors.invalid");
  // Ceux qui ont déjà une ligne (inscrits, invités, ou ayant refusé) ne sont pas ré-invités.
  const { data: added } = await admin
    .from("challenge_participants")
    .upsert(
      ids.map((user_id) => ({ challenge_id: challengeId, user_id, invited_by: profile.id })),
      { onConflict: "challenge_id,user_id", ignoreDuplicates: true },
    )
    .select("user_id");
  await notifyInvites(challengeId, profile, (added ?? []).map((r) => r.user_id));
  refresh(challengeId);
  return { ok: true };
}

// ─── Chat ────────────────────────────────────────────────────────────────────

export async function sendChallengeMessage(challengeId: string, body: string): Promise<ChallengeActionResult> {
  const profile = await me();
  const text = body.trim();
  if (!profile || text.length === 0 || text.length > 500) return fail("challenges.errors.invalid");
  const admin = createAdminClient();
  const { data: member } = await admin
    .from("challenge_participants")
    .select("user_id")
    .eq("challenge_id", challengeId)
    .eq("user_id", profile.id)
    .eq("status", "joined")
    .maybeSingle();
  if (!member) return fail("challenges.errors.notMember");
  const { error } = await admin
    .from("challenge_messages")
    .insert({ challenge_id: challengeId, user_id: profile.id, body: text });
  if (error) return fail("common.error");
  revalidatePath(`/challenges/${challengeId}`);
  return { ok: true };
}

// ─── Récapitulatif : choisir les défis auxquels la session compte ────────────

export async function setSessionChallenge(
  sessionId: string,
  challengeId: string,
  counted: boolean,
): Promise<ChallengeActionResult> {
  const profile = await me();
  if (!profile) return fail("common.error");
  const admin = createAdminClient();
  const [{ data: session }, { data: c }, { data: member }] = await Promise.all([
    admin
      .from("sessions")
      .select("id, user_id, is_manual, status, started_at, activity:activities(category)")
      .eq("id", sessionId)
      .eq("user_id", profile.id)
      .maybeSingle(),
    admin.from("challenges").select("starts_at, ends_at, categories, status").eq("id", challengeId).maybeSingle(),
    admin
      .from("challenge_participants")
      .select("user_id")
      .eq("challenge_id", challengeId)
      .eq("user_id", profile.id)
      .eq("status", "joined")
      .maybeSingle(),
  ]);
  if (!session || !c || !member || c.status !== "active") return fail("challenges.errors.closed");

  if (counted) {
    if (!sessionEligible(c, { ...session, category: session.activity?.category ?? null })) {
      return fail("challenges.errors.invalid");
    }
    await admin
      .from("challenge_sessions")
      .upsert({ challenge_id: challengeId, session_id: sessionId, user_id: profile.id }, {
        onConflict: "challenge_id,session_id",
        ignoreDuplicates: true,
      });
    await settleIfDue(challengeId); // une course peut être gagnée à cet instant
  } else {
    await admin.from("challenge_sessions").delete().eq("challenge_id", challengeId).eq("session_id", sessionId);
  }
  revalidatePath(`/sessions/${sessionId}/recap`);
  revalidatePath(`/challenges/${challengeId}`);
  return { ok: true };
}
