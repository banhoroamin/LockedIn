"use server";

// Administration : supprimer un compte, modérer les messages des défis,
// choisir les sessions qui comptent pour un défi, ajouter une session pour quelqu'un.
// Chaque action vérifie d'abord que l'utilisateur connecté est admin.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import { settleIfDue } from "@/lib/challenges/server";
import { awardBadges } from "@/lib/progression/server";
import { manualColumns, ownsActivity, validateRange } from "@/lib/sessions/manual";
import { zonedToUtc } from "@/lib/domain/time";

type Result = { ok: true } | { ok: false; error: string };

async function requireAdmin() {
  const profile = await getCurrentProfile();
  return profile?.role === "admin" ? profile : null;
}

/** Supprime un compte et toutes ses données (sessions, amis, défis… via « on delete cascade »). */
export async function adminDeleteUser(userId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  if (!z.uuid().safeParse(userId).success) return { ok: false, error: "Identifiant invalide." };
  if (userId === admin.id) return { ok: false, error: "Tu ne peux pas supprimer ton propre compte ici." };
  const db = createAdminClient();
  // Photos de profil : le stockage n'est pas supprimé automatiquement avec le compte.
  const { data: files } = await db.storage.from("avatars").list(userId);
  if (files && files.length > 0) await db.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin");
  return { ok: true };
}

/** Masque (ou ré-affiche) un message du chat d'un défi. */
export async function adminModerateMessage(messageId: string, hidden: boolean): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  if (!z.uuid().safeParse(messageId).success) return { ok: false, error: "Identifiant invalide." };
  const { data, error } = await createAdminClient()
    .from("challenge_messages")
    .update({ deleted_at: hidden ? new Date().toISOString() : null })
    .eq("id", messageId)
    .select("challenge_id")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Message introuvable." };
  revalidatePath("/admin");
  revalidatePath(`/challenges/${data.challenge_id}`);
  return { ok: true };
}

/**
 * Admin : fait compter (ou retire) une session pour un défi, sans les règles habituelles
 * (une session ajoutée à la main peut compter). Limites gardées : le défi doit être en cours
 * (pas encore clôturé, sinon le pot est déjà distribué), la session terminée, faite par un
 * participant pendant la période du défi.
 */
export async function adminSetChallengeSession(challengeId: string, sessionId: string, counted: boolean): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  if (!z.uuid().safeParse(challengeId).success || !z.uuid().safeParse(sessionId).success) {
    return { ok: false, error: "Identifiant invalide." };
  }
  const db = createAdminClient();
  const [{ data: c }, { data: s }] = await Promise.all([
    db.from("challenges").select("status, starts_at, ends_at").eq("id", challengeId).maybeSingle(),
    db.from("sessions").select("user_id, status, started_at").eq("id", sessionId).maybeSingle(),
  ]);
  if (!c || !s) return { ok: false, error: "Introuvable." };
  if (c.status !== "active") return { ok: false, error: "Ce défi est clôturé : ses résultats ne changent plus." };

  if (counted) {
    const problem = await linkToChallenge(challengeId, c, { id: sessionId, ...s });
    if (problem) return { ok: false, error: problem };
  } else {
    const { error } = await db.from("challenge_sessions").delete().eq("challenge_id", challengeId).eq("session_id", sessionId);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath(`/challenges/${challengeId}`);
  return { ok: true };
}

/** Fait compter une session pour un défi (vérifie période et participation). Renvoie un message d'erreur ou null. */
async function linkToChallenge(
  challengeId: string,
  c: { starts_at: string; ends_at: string },
  s: { id: string; user_id: string; status: string; started_at: string },
): Promise<string | null> {
  const db = createAdminClient();
  const start = Date.parse(s.started_at);
  if (s.status !== "finished" || start < Date.parse(c.starts_at) || start >= Date.parse(c.ends_at)) {
    return "Session hors de la période du défi.";
  }
  const { data: member } = await db
    .from("challenge_participants")
    .select("user_id")
    .eq("challenge_id", challengeId)
    .eq("user_id", s.user_id)
    .eq("status", "joined")
    .maybeSingle();
  if (!member) return "Cette personne ne participe pas au défi.";
  const { error } = await db
    .from("challenge_sessions")
    .upsert({ challenge_id: challengeId, session_id: s.id, user_id: s.user_id }, {
      onConflict: "challenge_id,session_id",
      ignoreDuplicates: true,
    });
  if (error) return error.message;
  await settleIfDue(challengeId); // une course peut être gagnée à cet instant
  return null;
}

/** Activités (non archivées) d'un membre, pour le formulaire « ajouter une session ». */
export async function adminListActivities(
  userId: string,
): Promise<{ ok: true; activities: { id: string; name: string; emoji: string }[]; timezone: string } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  if (!z.uuid().safeParse(userId).success) return { ok: false, error: "Identifiant invalide." };
  const db = createAdminClient();
  const [{ data: activities }, { data: profile }] = await Promise.all([
    db.from("activities").select("id, name, emoji").eq("user_id", userId).is("archived_at", null).order("sort_order"),
    db.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ]);
  if (!profile) return { ok: false, error: "Membre introuvable." };
  return { ok: true, activities: activities ?? [], timezone: profile.timezone };
}

const addSessionSchema = z.object({
  userId: z.uuid(),
  activityId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  hours: z.number().int().min(0).max(12),
  minutes: z.number().int().min(0).max(59),
  note: z.string().trim().max(280).default(""),
  // Facultatif : défi pour lequel la session doit compter tout de suite.
  challengeId: z.uuid().optional(),
});

/**
 * Admin : ajoute une session terminée pour un autre membre (comme un ajout manuel :
 * 0 pièce, marquée « manuelle »). Elle compte pour sa série et ses stats ; avec `challengeId`,
 * elle compte aussi pour ce défi (s'il est en cours et que la session est dans sa période).
 */
export async function adminAddSession(input: z.input<typeof addSessionSchema>): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Action réservée à l'admin." };
  const parsed = addSessionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Formulaire incomplet." };
  const f = parsed.data;

  const db = createAdminClient();
  const { data: target } = await db
    .from("profiles")
    .select("id, timezone, daily_goal_minutes")
    .eq("id", f.userId)
    .maybeSingle();
  if (!target) return { ok: false, error: "Membre introuvable." };
  if (!(await ownsActivity(target.id, f.activityId))) return { ok: false, error: "Activité introuvable." };

  // L'heure saisie est celle du membre (son fuseau horaire).
  const start = zonedToUtc(f.date, f.startTime, target.timezone);
  const duration = f.hours * 3600 + f.minutes * 60;
  const problem = await validateRange(target.id, start, duration);
  if (problem) return { ok: false, error: problem };

  let challenge: { status: string; starts_at: string; ends_at: string } | null = null;
  if (f.challengeId) {
    const { data } = await db.from("challenges").select("status, starts_at, ends_at").eq("id", f.challengeId).maybeSingle();
    if (!data) return { ok: false, error: "Défi introuvable." };
    if (data.status !== "active") return { ok: false, error: "Ce défi est clôturé : ses résultats ne changent plus." };
    const t0 = start.getTime();
    if (t0 < Date.parse(data.starts_at) || t0 >= Date.parse(data.ends_at)) {
      return { ok: false, error: "Cette date est hors de la période du défi." };
    }
    challenge = data;
  }

  const { data: session, error } = await db
    .from("sessions")
    .insert({
      user_id: target.id,
      activity_id: f.activityId,
      note: f.note || "Ajoutée par l'admin",
      ...manualColumns(start, duration),
    })
    .select("id, user_id, status, started_at")
    .single();
  if (error || !session) return { ok: false, error: error?.message ?? "Ajout impossible." };

  if (challenge && f.challengeId) {
    const linkProblem = await linkToChallenge(f.challengeId, challenge, session);
    if (linkProblem) return { ok: false, error: `Session ajoutée, mais pas comptée : ${linkProblem}` };
    revalidatePath(`/challenges/${f.challengeId}`);
  }

  try {
    await awardBadges(target, null, new Date()); // la série a pu s'allonger
  } catch (e) {
    console.error(e);
  }
  revalidatePath("/admin");
  return { ok: true };
}
