// ─────────────────────────────────────────────────────────────────────────────
// Notifications : QUAND envoyer QUOI (logique pure, testée par Vitest).
// L'envoi lui-même (Web Push) est dans src/lib/notifications/server.ts.
// ─────────────────────────────────────────────────────────────────────────────
import {
  MAX_SESSION_SECONDS,
  STILL_THERE_AFTER_SECONDS,
  nextPhase,
  phaseDurationSeconds,
  phaseElapsedSeconds,
  phaseKind,
  totals,
  type PomodoroPhase,
  type TimerState,
} from "./timer";
import { formatDuration } from "./time";

export type NotificationKind =
  | "timer"
  | "still_there"
  | "reminder"
  | "streak"
  | "friend_request"
  | "friend_accepted"
  | "encourage"
  | "overtaken"
  | "challenge_invite"
  | "challenge_ending"
  | "challenge_result"
  | "test";

/** Réglages (une colonne de notification_settings par catégorie). */
export type NotificationSettings = {
  timer: boolean;
  reminder: boolean;
  reminder_time: string; // "HH:MM" ou "HH:MM:SS"
  streak: boolean;
  friends: boolean;
  leaderboard: boolean;
  challenges: boolean;
};

export const DEFAULT_SETTINGS: NotificationSettings = {
  timer: true,
  reminder: true,
  reminder_time: "20:00",
  streak: true,
  friends: true,
  leaderboard: true,
  challenges: true,
};

export const SETTING_KEYS = ["timer", "reminder", "streak", "friends", "leaderboard", "challenges"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** Quelle case des réglages autorise chaque type de notification (null = toujours). */
export const KIND_SETTING: Record<NotificationKind, SettingKey | null> = {
  timer: "timer",
  still_there: "timer",
  reminder: "reminder",
  streak: "streak",
  friend_request: "friends",
  friend_accepted: "friends",
  encourage: "friends",
  overtaken: "leaderboard",
  challenge_invite: "challenges",
  challenge_ending: "challenges",
  challenge_result: "challenges",
  test: null,
};

export function allowed(kind: NotificationKind, settings: NotificationSettings | null | undefined): boolean {
  const key = KIND_SETTING[kind];
  return key === null || (settings ?? DEFAULT_SETTINGS)[key];
}

// ─── Alertes du chrono ───────────────────────────────────────────────────────

export type TimerAlert = { at: number; title: string; body: string; key: string; opensRecap?: boolean };

const PHASE_END_TEXT: Record<PomodoroPhase, { title: string; body: string }> = {
  focus: { title: "Bloc de focus terminé 🎉", body: "Prends ta pause, tu l'as méritée." },
  short_break: { title: "Fin de la pause", body: "C'est reparti pour un bloc de focus 💪" },
  long_break: { title: "Fin de la grande pause", body: "On s'y remet ? 💪" },
};

/**
 * Prochaines alertes d'une session qui TOURNE, en supposant qu'on n'y touche plus :
 *   • Pomodoro : fin de chaque phase (si l'enchaînement est automatique, on prévoit
 *     les `max` suivantes ; sinon seulement la prochaine) ;
 *   • chrono libre avec durée cible : moment où elle est atteinte (la session se termine alors).
 * En pause ou terminée : aucune alerte. On ne dépasse jamais la limite de 12 h.
 */
export function upcomingTimerAlerts(s: TimerState, nowMs: number, max = 8): TimerAlert[] {
  if (s.status !== "running") return [];
  const t = totals(s, nowMs);
  const limitMs = nowMs + (MAX_SESSION_SECONDS - t.focus - t.break) * 1000;
  const alerts: TimerAlert[] = [];

  if (s.mode === "pomodoro" && s.pomodoro_config) {
    const cfg = s.pomodoro_config;
    let phase: PomodoroPhase = s.pomodoro_phase ?? "focus";
    let blocks = s.focus_blocks_done;
    let seq = s.phase_seq;
    let at = nowMs + (phaseDurationSeconds(cfg, phase) - phaseElapsedSeconds(s, nowMs)) * 1000;
    while (alerts.length < max && at <= limitMs) {
      alerts.push({ at: Math.round(at), ...PHASE_END_TEXT[phase], key: `phase:${seq}` });
      if (!cfg.auto_continue) break;
      const next = nextPhase(cfg, phase, blocks);
      phase = next.phase;
      blocks = next.blocksDone;
      seq += 1;
      at += phaseDurationSeconds(cfg, phase) * 1000;
    }
    return alerts;
  }

  if (s.target_seconds !== null && t.focus < s.target_seconds) {
    const at = nowMs + (s.target_seconds - t.focus) * 1000;
    if (at <= limitMs) {
      alerts.push({
        at: Math.round(at),
        title: "Temps de focus terminé 🎯",
        body: `${formatDuration(s.target_seconds)} de focus, bravo ! Touche pour voir ton récap.`,
        key: "target",
        opensRecap: true,
      });
    }
  }
  return alerts;
}

/**
 * Notification « session en cours » affichée quand on quitte l'app (ou verrouille l'écran) :
 * l'heure de fin du bloc reste visible sur l'écran verrouillé. Une app web ne peut pas
 * afficher de compte à rebours qui défile (réservé aux apps iPhone natives), donc on
 * donne l'HEURE de fin. La notification de fin de bloc (même étiquette) la remplace ensuite.
 * `timeZone` : fuseau de l'appareil par défaut. Renvoie null si rien d'utile à montrer.
 */
export function ongoingNotice(s: TimerState, nowMs: number, timeZone?: string): { title: string; body: string } | null {
  if (s.status !== "running") return null;
  const clock = (ms: number) =>
    new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone }).format(new Date(ms));

  if (s.mode === "pomodoro" && s.pomodoro_config) {
    const phase = s.pomodoro_phase ?? "focus";
    const remaining = Math.max(0, phaseDurationSeconds(s.pomodoro_config, phase) - phaseElapsedSeconds(s, nowMs));
    const end = clock(nowMs + remaining * 1000);
    return phaseKind(phase) === "break"
      ? { title: "☕ Pause en cours", body: `Reprise à ${end}` }
      : { title: "🍅 Focus en cours", body: `Fin du bloc à ${end}` };
  }

  const t = totals(s, nowMs);
  if (s.target_seconds !== null && t.focus < s.target_seconds) {
    return { title: "⏱️ Session en cours", body: `Fin à ${clock(nowMs + (s.target_seconds - t.focus) * 1000)}` };
  }
  return { title: "⏱️ Session en cours", body: `${formatDuration(t.focus)} de focus depuis ${clock(Date.parse(s.started_at))}` };
}

/** Faut-il envoyer « Tu es toujours là ? » (4 h sans interaction, session qui tourne) ? */
export function stillThereDue(status: string, lastInteractionAt: string, nowMs: number): boolean {
  return status === "running" && nowMs - Date.parse(lastInteractionAt) >= STILL_THERE_AFTER_SECONDS * 1000;
}

// ─── Rappels quotidiens ──────────────────────────────────────────────────────

/** "20:00" ou "20:00:00" → minutes depuis minuit. */
export function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Heure locale (minutes depuis minuit) dans le fuseau `tz`. */
export function localMinutes(nowMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(nowMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** Fenêtre de tolérance : le job tourne chaque minute, mais peut avoir un peu de retard. */
export const REMINDER_WINDOW_MIN = 15;
/** Heure locale de l'alerte « série en danger » (il reste 2 h avant minuit). */
export const STREAK_DANGER_MINUTES = 22 * 60;

export type DailyCheckInput = {
  nowMs: number;
  today: string; // AAAA-MM-JJ local
  tz: string;
  settings: NotificationSettings;
  goalSeconds: number;
  todaySeconds: number;
  streak: number; // série en cours (jours)
  hasRunningSession: boolean;
};

export type PlannedNotification = {
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
  dedupKey: string;
};

/** Rappel quotidien et « série en danger » à envoyer maintenant (au plus une fois par jour chacun). */
export function dailyChecks(userId: string, x: DailyCheckInput): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  const now = localMinutes(x.nowMs, x.tz);
  const missing = Math.max(0, x.goalSeconds - x.todaySeconds);
  if (missing === 0 || x.hasRunningSession) return out;

  const reminderAt = minutesOfDay(x.settings.reminder_time);
  if (x.settings.reminder && now >= reminderAt && now < reminderAt + REMINDER_WINDOW_MIN) {
    out.push({
      kind: "reminder",
      title: "Ton objectif du jour t'attend ⏳",
      body: `Encore ${formatDuration(missing)} pour l'atteindre. Une petite session ?`,
      url: "/",
      dedupKey: `reminder:${userId}:${x.today}`,
    });
  }
  if (x.settings.streak && x.streak > 0 && now >= STREAK_DANGER_MINUTES) {
    out.push({
      kind: "streak",
      title: `Ta série de ${x.streak} jour${x.streak > 1 ? "s" : ""} est en danger 🔥`,
      body: `Plus que ${Math.max(1, Math.round((24 * 60 - now) / 60))} h pour faire ${formatDuration(missing)} et la garder.`,
      url: "/",
      dedupKey: `streak:${userId}:${x.today}`,
    });
  }
  return out;
}

/** Un ami a-t-il été dépassé ? (son total est entre mon ancien et mon nouveau total) */
export function overtakenFriends(
  myBefore: number,
  myAfter: number,
  friends: { userId: string; seconds: number }[],
): string[] {
  return friends.filter((f) => f.seconds > 0 && f.seconds >= myBefore && f.seconds < myAfter).map((f) => f.userId);
}

/** Tranche de 10 minutes (limite les encouragements : un par tranche et par personne). */
export function encourageBucket(nowMs: number): number {
  return Math.floor(nowMs / (10 * 60_000));
}

// re-export pratique pour les tests
export { phaseKind };
