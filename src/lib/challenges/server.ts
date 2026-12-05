// Défis côté serveur (client admin) : compter les sessions, clôturer, distribuer le pot.
// La décision « qui gagne combien » vient de src/lib/domain/challenges.ts (testé) ;
// l'écriture des résultats et des pièces se fait en une fois par la fonction SQL challenge_settle.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  refundAll,
  sessionEligible,
  settleChallenge,
  type ChallengeDef,
  type Contribution,
} from "@/lib/domain/challenges";
import { awardBadges } from "@/lib/progression/server";
import { notify } from "@/lib/notifications/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Json } from "@/types/database";
import type { Database } from "@/types/supabase";

type Admin = ReturnType<typeof createAdminClient>;

const DEF_COLUMNS = "id, type, target_seconds, starts_at, ends_at, timezone, categories, status";

/** Sessions comptées pour un défi (avec leurs durées). */
export async function loadContributions(db: SupabaseClient<Database>, challengeId: string): Promise<Contribution[]> {
  const { data, error } = await db
    .from("challenge_sessions")
    .select("user_id, session:sessions(started_at, ended_at, focus_seconds)")
    .eq("challenge_id", challengeId);
  if (error) throw error;
  return (data ?? [])
    .filter((r) => r.session)
    .map((r) => ({
      userId: r.user_id,
      startedAt: r.session!.started_at,
      endedAt: r.session!.ended_at ?? r.session!.started_at,
      focusSeconds: r.session!.focus_seconds,
    }));
}

/**
 * Clôture le défi s'il est terminé (date de fin passée, ou course gagnée).
 * Sans risque si appelé plusieurs fois en même temps : la fonction SQL ne clôture qu'une fois.
 */
export async function settleIfDue(challengeId: string, now = new Date()): Promise<boolean> {
  const admin = createAdminClient();
  const [{ data: c }, { data: parts }, contributions] = await Promise.all([
    admin.from("challenges").select(DEF_COLUMNS).eq("id", challengeId).single(),
    admin.from("challenge_participants").select("user_id, stake_paid").eq("challenge_id", challengeId).eq("status", "joined"),
    loadContributions(admin, challengeId),
  ]);
  if (!c || c.status !== "active") return false;
  const stakes = new Map((parts ?? []).map((p) => [p.user_id, p.stake_paid]));
  const result = settleChallenge(c as ChallengeDef, stakes, contributions, now.getTime());
  if (!result.decided) return false;

  const { data: done, error } = await admin.rpc("challenge_settle", {
    p_challenge: challengeId,
    p_status: "finished",
    p_results: result.results as unknown as Json,
  });
  if (error) throw error;
  if (done) {
    await rewardWinners(admin, result.results.filter((r) => r.is_winner).map((r) => r.user_id), now);
    const { data: info } = await admin.from("challenges").select("name").eq("id", challengeId).single();
    await notify(
      result.results.map((r) => ({
        userId: r.user_id,
        kind: "challenge_result" as const,
        title: r.is_winner ? `Défi gagné 🏆 ${info?.name ?? ""}` : `Défi terminé : ${info?.name ?? ""}`,
        body: r.payout > 0
          ? `Tu récupères ${r.payout} pièce${r.payout > 1 ? "s" : ""}.`
          : r.is_winner ? "Bravo !" : `Tu termines ${r.rank}${r.rank === 1 ? "er" : "e"}.`,
        url: `/challenges/${challengeId}`,
        dedupKey: `challenge_result:${challengeId}:${r.user_id}`,
      })),
    );
  }
  return Boolean(done);
}

/** Badge « premier défi gagné » pour les gagnants. */
async function rewardWinners(admin: Admin, userIds: string[], now: Date) {
  if (userIds.length === 0) return;
  const { data: profiles } = await admin.from("profiles").select("id, timezone, daily_goal_minutes").in("id", userIds);
  await Promise.all((profiles ?? []).map((p) => awardBadges(p, null, now).catch((e) => console.error(e))));
}

/** Annule un défi : chacun récupère sa mise. */
export async function cancelAndRefund(challengeId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: parts } = await admin
    .from("challenge_participants")
    .select("user_id, stake_paid")
    .eq("challenge_id", challengeId)
    .eq("status", "joined");
  const results = refundAll(new Map((parts ?? []).map((p) => [p.user_id, p.stake_paid])));
  const { data, error } = await admin.rpc("challenge_settle", {
    p_challenge: challengeId,
    p_status: "cancelled",
    p_results: results as unknown as Json,
  });
  if (error) throw error;
  if (data) {
    const { data: info } = await admin.from("challenges").select("name").eq("id", challengeId).single();
    await notify(
      results.map((r) => ({
        userId: r.user_id,
        kind: "challenge_result" as const,
        title: `Défi annulé : ${info?.name ?? ""}`,
        body: r.payout > 0 ? `Ta mise de ${r.payout} pièces t'a été rendue.` : "Le créateur a annulé le défi.",
        url: `/challenges/${challengeId}`,
        dedupKey: `challenge_result:${challengeId}:${r.user_id}`,
      })),
    );
  }
  return Boolean(data);
}

/** Notifie des invitations à un défi. */
export async function notifyInvites(challengeId: string, inviter: { display_name: string; handle: string }, userIds: string[]) {
  if (userIds.length === 0) return;
  const admin = createAdminClient();
  const { data: c } = await admin.from("challenges").select("name, stake").eq("id", challengeId).single();
  await notify(
    userIds.map((userId) => ({
      userId,
      kind: "challenge_invite" as const,
      title: `Invitation à un défi ⚔️`,
      body: `${inviter.display_name || `@${inviter.handle}`} t'invite à « ${c?.name ?? ""} »${c && c.stake > 0 ? ` (mise : ${c.stake} pièces)` : ""}.`,
      url: "/challenges",
      dedupKey: `challenge_invite:${challengeId}:${userId}`,
    })),
  );
}

/** Clôture tous les défis arrivés à échéance (appelé après l'affichage des pages et par le cron). */
export async function settleDueChallenges(now = new Date()): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("challenges")
    .select("id")
    .eq("status", "active")
    .lte("ends_at", now.toISOString())
    .limit(20);
  let n = 0;
  for (const { id } of data ?? []) {
    try {
      if (await settleIfDue(id, now)) n++;
    } catch (e) {
      console.error("clôture du défi", id, e);
    }
  }
  return n;
}

type SessionLite = {
  id: string;
  user_id: string;
  is_manual: boolean;
  status: string;
  started_at: string;
  activity: { category: string } | null;
};

const SESSION_COLUMNS = "id, user_id, is_manual, status, started_at, activity:activities(category)";

/** Défis actifs auxquels la session PEUT compter (l'utilisateur y est inscrit, bonne période / catégorie). */
export async function eligibleChallengesFor(admin: Admin, session: SessionLite) {
  const { data } = await admin
    .from("challenge_participants")
    .select(`challenge:challenges(${DEF_COLUMNS}, name)`)
    .eq("user_id", session.user_id)
    .eq("status", "joined");
  return (data ?? [])
    .map((r) => r.challenge)
    .filter((c): c is NonNullable<typeof c> => Boolean(c) && c!.status === "active")
    .filter((c) =>
      sessionEligible(c, { ...session, category: session.activity?.category ?? null }),
    );
}

/**
 * Fin de session : la session est comptée pour TOUS les défis compatibles (cochés par défaut ;
 * on peut décocher dans le récapitulatif). Une course peut se terminer à ce moment-là.
 */
export async function attachFinishedSession(sessionId: string): Promise<void> {
  const admin = createAdminClient();
  const { data: session } = await admin.from("sessions").select(SESSION_COLUMNS).eq("id", sessionId).single();
  if (!session) return;
  const challenges = await eligibleChallengesFor(admin, session as SessionLite);
  if (challenges.length === 0) return;
  const { error } = await admin.from("challenge_sessions").upsert(
    challenges.map((c) => ({ challenge_id: c.id, session_id: sessionId, user_id: session.user_id })),
    { onConflict: "challenge_id,session_id", ignoreDuplicates: true },
  );
  if (error) throw error;
  for (const c of challenges.filter((c) => c.type === "race")) await settleIfDue(c.id);
}

/** En rejoignant un défi déjà commencé, on compte les sessions déjà faites pendant la période. */
export async function backfillSessions(challengeId: string, userId: string): Promise<void> {
  const admin = createAdminClient();
  const { data: c } = await admin.from("challenges").select(DEF_COLUMNS).eq("id", challengeId).single();
  if (!c) return;
  const { data: sessions } = await admin
    .from("sessions")
    .select(SESSION_COLUMNS)
    .eq("user_id", userId)
    .eq("status", "finished")
    .eq("is_manual", false)
    .gte("started_at", c.starts_at)
    .lt("started_at", c.ends_at);
  const rows = (sessions ?? [])
    .filter((s) => sessionEligible(c, { ...s, category: s.activity?.category ?? null }))
    .map((s) => ({ challenge_id: challengeId, session_id: s.id, user_id: userId }));
  if (rows.length === 0) return;
  await admin.from("challenge_sessions").upsert(rows, { onConflict: "challenge_id,session_id", ignoreDuplicates: true });
  if (c.type === "race") await settleIfDue(challengeId);
}
