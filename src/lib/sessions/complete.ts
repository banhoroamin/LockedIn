// Tout ce qui accompagne la fin d'une session chronométrée : bonus de série, badges, défis,
// amis dépassés. Une session peut se terminer de trois façons (bouton « Terminer », durée
// choisie atteinte dans l'app, durée atteinte app fermée → job de la minute) : elles passent
// toutes par ici, sans utilisateur connecté obligatoire (client admin).
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { attachFinishedSession } from "@/lib/challenges/server";
import { leaderboardRange } from "@/lib/domain/leaderboard";
import { overtakenFriends } from "@/lib/domain/notifications";
import { computeStreak } from "@/lib/domain/progression";
import { localDateKey } from "@/lib/domain/time";
import { finalTotals, type TimerState } from "@/lib/domain/timer";
import { notify } from "@/lib/notifications/server";
import { awardBadges, dailyFocus } from "@/lib/progression/server";

async function loadProfile(userId: string) {
  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("id, timezone, daily_goal_minutes, display_name, handle")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data;
}
type FinishProfile = Awaited<ReturnType<typeof loadProfile>>;

/** Série en cours au moment où la session se termine (en comptant son propre temps) → bonus de pièces. */
export async function streakAtFinish(userId: string, state: TimerState): Promise<number> {
  const profile = await loadProfile(userId);
  const end = new Date(state.ended_at!);
  const daily = await dailyFocus(createAdminClient(), profile, end);
  const focus = finalTotals(state, { isManual: false, streakDays: 0 }).focusSeconds;
  const day = localDateKey(new Date(state.started_at), profile.timezone);
  daily.set(day, (daily.get(day) ?? 0) + focus);
  return computeStreak(daily, localDateKey(end, profile.timezone), profile.daily_goal_minutes * 60).current;
}

/**
 * À appeler une fois la session enregistrée comme terminée : badges, défis, amis dépassés.
 * Sans risque si appelé deux fois (clés uniques). Un souci ici ne fait jamais échouer la fin.
 */
export async function afterSessionFinished(userId: string, sessionId: string): Promise<void> {
  try {
    const profile = await loadProfile(userId);
    await Promise.all([
      awardBadges(profile, sessionId, new Date()).catch((e) => console.error(e)),
      attachFinishedSession(sessionId).catch((e) => console.error(e)),
      notifyOvertaken(profile, sessionId).catch((e) => console.error(e)),
    ]);
  } catch (e) {
    console.error(e);
  }
}

/** Prévient les amis que je viens de dépasser au classement de la semaine. */
async function notifyOvertaken(profile: FinishProfile, sessionId: string) {
  const admin = createAdminClient();
  const { from, to } = leaderboardRange("week", localDateKey(new Date(), profile.timezone), profile.timezone);
  const { data: links } = await admin
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "accepted")
    .or(`requester_id.eq.${profile.id},addressee_id.eq.${profile.id}`);
  const friends = (links ?? []).map((l) => (l.requester_id === profile.id ? l.addressee_id : l.requester_id));
  if (friends.length === 0) return;

  // Mêmes règles que le classement : sessions terminées, chronométrées, commencées cette semaine.
  const { data: sessions } = await admin
    .from("sessions")
    .select("id, user_id, focus_seconds")
    .in("user_id", [profile.id, ...friends])
    .eq("status", "finished")
    .eq("is_manual", false)
    .gte("started_at", from.toISOString())
    .lt("started_at", to.toISOString());
  const totals = new Map<string, number>();
  for (const s of sessions ?? []) totals.set(s.user_id, (totals.get(s.user_id) ?? 0) + s.focus_seconds);
  const current = (sessions ?? []).find((s) => s.id === sessionId);
  if (!current) return;

  const mine = totals.get(profile.id) ?? 0;
  const passed = overtakenFriends(
    mine - current.focus_seconds,
    mine,
    friends.map((userId) => ({ userId, seconds: totals.get(userId) ?? 0 })),
  );
  if (passed.length === 0) return;
  const week = from.toISOString().slice(0, 10);
  const name = profile.display_name || `@${profile.handle}`;
  await notify(
    passed.map((userId) => ({
      userId,
      kind: "overtaken" as const,
      title: `${name} t'a dépassé 😱`,
      body: "Au classement de la semaine entre amis. Une session pour reprendre ta place ?",
      url: "/leaderboard",
      // une fois par semaine et par personne au maximum
      dedupKey: `overtaken:${profile.id}:${userId}:${week}`,
    })),
  );
}
