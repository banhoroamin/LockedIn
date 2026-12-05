// Vérifications programmées (lancées chaque minute par le job /api/cron/tick) :
// rappel quotidien, série en danger, « Tu es toujours là ? », défi qui se termine bientôt.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  REMINDER_WINDOW_MIN,
  STREAK_DANGER_MINUTES,
  dailyChecks,
  localMinutes,
  minutesOfDay,
  stillThereDue,
  type PlannedNotification,
} from "@/lib/domain/notifications";
import { dailyFocus, getStreak } from "@/lib/progression/server";
import { localDateKey } from "@/lib/domain/time";
import { enqueue, getSettingsMap, type NotificationInput } from "./server";

export async function runScheduledChecks(now = new Date()): Promise<number> {
  const admin = createAdminClient();
  const nowMs = now.getTime();
  const [{ data: profiles }, { data: live }, { data: ending }] = await Promise.all([
    admin.from("profiles").select("id, timezone, daily_goal_minutes").eq("is_activated", true).eq("is_demo", false),
    admin.from("sessions").select("id, user_id, status, last_interaction_at").neq("status", "finished"),
    admin
      .from("challenges")
      .select("id, name, ends_at")
      .eq("status", "active")
      .gt("ends_at", now.toISOString())
      .lte("ends_at", new Date(nowMs + 24 * 3600_000).toISOString()),
  ]);
  const items: NotificationInput[] = [];
  const running = new Set((live ?? []).map((s) => s.user_id));

  // « Tu es toujours là ? » (4 h sans interaction)
  for (const s of live ?? []) {
    if (stillThereDue(s.status, s.last_interaction_at, nowMs)) {
      items.push({
        userId: s.user_id,
        kind: "still_there",
        title: "Tu es toujours là ? 👀",
        body: "Ta session tourne depuis plus de 4 h sans interaction. Touche pour confirmer ou la terminer.",
        url: "/",
        dedupKey: `still:${s.id}:${s.last_interaction_at}`,
      });
    }
  }

  // Rappel quotidien / série en danger : seulement pour ceux dont l'heure locale s'y prête
  // (évite de calculer la série de tout le monde chaque minute).
  const list = profiles ?? [];
  const settings = await getSettingsMap(admin, list.map((p) => p.id));
  const candidates = list.filter((p) => {
    const s = settings.get(p.id)!;
    const m = localMinutes(nowMs, p.timezone);
    const r = minutesOfDay(s.reminder_time);
    return !running.has(p.id) && ((s.reminder && m >= r && m < r + REMINDER_WINDOW_MIN) || (s.streak && m >= STREAK_DANGER_MINUTES));
  });
  // On ne refait pas le calcul pour ceux qui ont déjà reçu les deux aujourd'hui.
  const planned = await Promise.all(
    candidates.map(async (p): Promise<NotificationInput[]> => {
      const today = localDateKey(now, p.timezone);
      const { data: already } = await admin
        .from("notification_outbox")
        .select("dedup_key")
        .in("dedup_key", [`reminder:${p.id}:${today}`, `streak:${p.id}:${today}`]);
      if ((already ?? []).length === 2) return [];
      const [streak, daily] = await Promise.all([getStreak(admin, p, now), dailyFocus(admin, p, now)]);
      return dailyChecks(p.id, {
        nowMs,
        today,
        tz: p.timezone,
        settings: settings.get(p.id)!,
        goalSeconds: p.daily_goal_minutes * 60,
        todaySeconds: daily.get(today) ?? 0,
        streak: streak.current,
        hasRunningSession: false,
      }).map((n: PlannedNotification) => ({ userId: p.id, ...n }));
    }),
  );
  items.push(...planned.flat());

  // Défis qui se terminent dans moins de 24 h
  if ((ending ?? []).length > 0) {
    const { data: parts } = await admin
      .from("challenge_participants")
      .select("challenge_id, user_id")
      .in("challenge_id", ending!.map((c) => c.id))
      .eq("status", "joined");
    for (const p of parts ?? []) {
      const c = ending!.find((x) => x.id === p.challenge_id)!;
      const hours = Math.max(1, Math.round((Date.parse(c.ends_at) - nowMs) / 3600_000));
      items.push({
        userId: p.user_id,
        kind: "challenge_ending",
        title: `Plus que ${hours} h pour « ${c.name} » ⏱️`,
        body: "Le défi se termine bientôt. Une dernière session ?",
        url: `/challenges/${c.id}`,
        dedupKey: `challenge_ending:${c.id}:${p.user_id}`,
      });
    }
  }

  await admin.rpc("purge_notification_outbox");
  return enqueue(items);
}
