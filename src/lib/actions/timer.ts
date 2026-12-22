"use server";

// Actions du chronomètre (démarrer, pause, reprendre, passer, terminer…).
// Chaque action : vérifie l'utilisateur → modifie la session côté serveur → renvoie
// l'état à jour au navigateur. L'heure de référence est TOUJOURS celle du serveur.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth";
import {
  DEFAULT_POMODORO,
  TimerError,
  endedAtTarget,
  finishAt,
  pauseTimer,
  phaseKind,
  resumeTimer,
  skipPhase,
  startTimer,
  type TimerState,
} from "@/lib/domain/timer";
import {
  getActiveSnapshot,
  getStrictModeSeconds,
  mutateActiveSession,
  rowToState,
  stateToPatch,
  toSnapshot,
} from "@/lib/sessions/server";
import type { SessionActionResult } from "@/lib/sessions/types";
import { afterSessionFinished } from "@/lib/sessions/complete";
import { scheduleTimerAlerts } from "@/lib/notifications/server";
import { after } from "next/server";
import type { SessionRow, SessionUpdate } from "@/types/database";

const pomodoroSchema = z.object({
  focus: z.number().int().min(1).max(180),
  short_break: z.number().int().min(1).max(60),
  long_break: z.number().int().min(1).max(120),
  cycles: z.number().int().min(1).max(12),
  auto_continue: z.boolean(),
  test_seconds: z.number().int().min(5).max(120).optional(), // mode test, réservé à l'admin
});

const startSchema = z.object({
  activityId: z.uuid(),
  note: z.string().trim().max(280).default(""),
  mode: z.enum(["stopwatch", "pomodoro"]),
  targetMinutes: z.number().int().min(1).max(720).nullable().optional(),
  pomodoro: pomodoroSchema.optional(),
});

export type StartSessionInput = z.input<typeof startSchema>;

function fail(error: unknown): SessionActionResult {
  if (error instanceof TimerError) return { ok: false, error: error.message };
  console.error(error);
  return { ok: false, error: "server_error" };
}

/** Démarre une nouvelle session. */
export async function startSession(input: StartSessionInput): Promise<SessionActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const p = parsed.data;

  // L'activité doit être à l'utilisateur et non archivée (lecture via RLS).
  // (en parallèle avec la lecture du mode strict, pour gagner un aller-retour réseau)
  const supabase = await createClient();
  const [{ data: activity }, strict] = await Promise.all([
    supabase
      .from("activities")
      .select("id")
      .eq("id", p.activityId)
      .eq("user_id", user.id)
      .is("archived_at", null)
      .maybeSingle(),
    getStrictModeSeconds(user.id),
  ]);
  if (!activity) return { ok: false, error: "invalid_activity" };
  // Mode test (phases de quelques secondes) : admin seulement.
  if (p.pomodoro?.test_seconds && (await getCurrentProfile())?.role !== "admin") {
    return { ok: false, error: "invalid_input" };
  }

  const state = startTimer({
    mode: p.mode,
    nowMs: Date.now(),
    targetSeconds: p.targetMinutes ? p.targetMinutes * 60 : null,
    pomodoro: p.mode === "pomodoro" ? (p.pomodoro ?? DEFAULT_POMODORO) : null,
  });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sessions")
    .insert({
      user_id: user.id,
      activity_id: p.activityId,
      note: p.note,
      mode: p.mode,
      ...stateToPatch(state),
    })
    .select("*, activity:activities(id, name, emoji, color)")
    .single();

  if (error) {
    // 23505 = index unique « une seule session en cours »
    if (error.code === "23505") return { ok: false, error: "already_active" };
    return fail(error);
  }
  // Alertes de fin de bloc / de durée cible, programmées après la réponse.
  const created = data as SessionRow;
  after(() => scheduleTimerAlerts(user.id, created.id, rowToState(created)).catch((e) => console.error(e)));
  // Pas de revalidatePath ici : le navigateur reçoit directement la session (snapshot),
  // inutile de recalculer toute la page d'accueil avant de répondre.
  return { ok: true, snapshot: toSnapshot(data as never, strict) };
}

/** Applique une transformation à la session en cours et renvoie le nouvel état. */
async function run(
  sessionId: string,
  change: (s: TimerState, now: number, row: SessionRow) => {
    state: TimerState;
    extra?: SessionUpdate;
  } | null,
): Promise<SessionActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  try {
    // Les deux lectures partent en même temps (un aller-retour réseau de gagné).
    const [row, strict] = await Promise.all([
      mutateActiveSession(user.id, change, { expectedId: sessionId }),
      getStrictModeSeconds(user.id),
    ]);
    if (!row) {
      // Plus de session en cours : soit elle vient d'être terminée ailleurs (job de la minute,
      // autre appareil) → récap ; soit elle a été abandonnée.
      const { data: done } = await createAdminClient()
        .from("sessions")
        .select("id")
        .eq("id", sessionId)
        .eq("user_id", user.id)
        .eq("status", "finished")
        .maybeSingle();
      return { ok: true, snapshot: null, finishedId: done?.id };
    }
    // Après chaque changement, on reprogramme les alertes (aucune si en pause ou terminée).
    // Durée choisie atteinte : on passe l'état, pour que l'alerte déjà échue parte tout de suite.
    const state = rowToState(row);
    const noMoreAlerts = row.status === "finished" && !endedAtTarget(state);
    after(() => scheduleTimerAlerts(user.id, row.id, noMoreAlerts ? null : state).catch((e) => console.error(e)));
    if (row.status === "finished") {
      // Terminée par l'utilisateur, par la durée choisie ou par la limite de 12 h.
      await afterSessionFinished(user.id, row.id);
      revalidatePath("/");
      revalidatePath("/sessions");
      revalidatePath("/profile");
      revalidatePath("/challenges", "layout");
      return { ok: true, snapshot: null, finishedId: row.id };
    }
    return { ok: true, snapshot: toSnapshot(row, strict) };
  } catch (e) {
    return fail(e);
  }
}

const touched = () => ({ last_interaction_at: new Date().toISOString() });

export async function pauseSession(sessionId: string) {
  return run(sessionId, (s, now) => ({ state: pauseTimer(s, now, "manual"), extra: touched() }));
}

export async function resumeSession(sessionId: string) {
  return run(sessionId, (s, now) => ({ state: resumeTimer(s, now), extra: touched() }));
}

export async function skipSessionPhase(sessionId: string) {
  return run(sessionId, (s, now) => ({ state: skipPhase(s, now), extra: touched() }));
}

/** Rafraîchit l'état (fin de bloc Pomodoro, retour dans l'app…). */
export async function syncSession(sessionId: string) {
  return run(sessionId, () => null);
}

/** Réponse au « Tu es toujours là ? ». */
export async function confirmStillThere(sessionId: string) {
  return run(sessionId, (s) => ({ state: s, extra: touched() }));
}

/**
 * Retour dans l'app après l'avoir quittée pendant un bloc de focus.
 * - compte une sortie et le temps passé dehors ;
 * - mode strict : si l'absence a dépassé X secondes, la session est mise en pause
 *   au moment « départ + X secondes » (pause pénalisée comme une pause manuelle).
 */
export async function reportAway(
  sessionId: string,
  input: { leftAt: number; returnedAt: number },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "unauthenticated" };
  const strict = await getStrictModeSeconds(user.id);

  return run(sessionId, (s, now, row) => {
    const segment = s.segments[s.segments.length - 1];
    if (s.status !== "running" || !segment || segment.end !== null) return null;
    if (phaseKind(s.pomodoro_phase) !== "focus") return null;

    // On ne fait pas confiance aveuglément au navigateur : on borne les valeurs.
    const segStart = new Date(segment.start).getTime();
    const leftAt = Math.max(segStart, Math.min(input.leftAt, now));
    const returnedAt = Math.max(leftAt, Math.min(input.returnedAt, now));
    const away = Math.round((returnedAt - leftAt) / 1000);
    if (away < 2) return null;

    const extra: SessionUpdate = {
      tab_exits: row.tab_exits + 1,
      away_seconds: row.away_seconds + away,
    };
    const state = strict && away >= strict ? pauseTimer(s, leftAt + strict * 1000, "strict") : s;
    return { state, extra };
  });
}

/** Termine la session et renvoie son identifiant (pour l'écran récapitulatif). */
export async function finishSession(sessionId: string): Promise<SessionActionResult> {
  return run(sessionId, (s, now) => ({ state: finishAt(s, now), extra: touched() }));
}

/** Abandonne la session en cours sans l'enregistrer. */
export async function discardSession(sessionId: string): Promise<SessionActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("sessions")
    .delete()
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .neq("status", "finished");
  if (error) return fail(error);
  revalidatePath("/");
  return { ok: true, snapshot: null };
}

/** Session en cours (utilisé quand l'app revient au premier plan). */
export async function fetchActiveSession(): Promise<SessionActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  try {
    return { ok: true, snapshot: await getActiveSnapshot(user.id) };
  } catch (e) {
    return fail(e);
  }
}

