// Accès aux sessions côté serveur.
// Toutes les écritures passent ici, avec le client admin (clé secrète) :
// le navigateur n'a qu'un droit de lecture sur la table `sessions`.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { afterSessionFinished, streakAtFinish } from "./complete";
import {
  endedAtTarget,
  finalTotals,
  reconcile,
  type Pause,
  type PomodoroConfig,
  type Segment,
  type TimerState,
} from "@/lib/domain/timer";
import type { Json, SessionRow, SessionUpdate } from "@/types/database";
import type { ActiveSessionSnapshot, ActivityLite } from "./types";

type RowWithActivity = SessionRow & { activity: ActivityLite | null };

const SELECT = "*, activity:activities(id, name, emoji, color)";

/** Ligne SQL → état du chrono (les colonnes JSON sont typées « Json » par Supabase). */
export function rowToState(row: SessionRow): TimerState {
  return {
    mode: row.mode,
    status: row.status,
    started_at: row.started_at,
    ended_at: row.ended_at,
    target_seconds: row.target_seconds,
    pomodoro_config: row.pomodoro_config as unknown as PomodoroConfig | null,
    pomodoro_phase: row.pomodoro_phase as TimerState["pomodoro_phase"],
    phase_seq: row.phase_seq,
    focus_blocks_done: row.focus_blocks_done,
    segments: row.segments as unknown as Segment[],
    pauses: row.pauses as unknown as Pause[],
  };
}

/** État du chrono → colonnes à écrire. Si la session est terminée, on calcule les totaux et les pièces. */
export function stateToPatch(state: TimerState, isManual = false, streakDays = 0) {
  const patch = {
    status: state.status,
    started_at: state.started_at,
    ended_at: state.ended_at,
    target_seconds: state.target_seconds,
    pomodoro_config: state.pomodoro_config as unknown as Json,
    pomodoro_phase: state.pomodoro_phase,
    phase_seq: state.phase_seq,
    focus_blocks_done: state.focus_blocks_done,
    segments: state.segments as unknown as Json[],
    pauses: state.pauses as unknown as Json[],
  };
  if (state.status !== "finished") return patch;
  // `streakDays` = série en cours au moment de terminer (bonus de +5 % par semaine complète).
  const totals = finalTotals(state, { isManual, streakDays });
  return {
    ...patch,
    streak_days: streakDays,
    focus_seconds: totals.focusSeconds,
    break_seconds: totals.breakSeconds,
    coins_earned: totals.coins.coins,
  };
}

export async function getStrictModeSeconds(userId: string): Promise<number | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("strict_mode_seconds")
    .eq("id", userId)
    .single();
  return data?.strict_mode_seconds ?? null;
}

export function toSnapshot(
  row: RowWithActivity,
  strictModeSeconds: number | null,
): ActiveSessionSnapshot {
  return {
    id: row.id,
    note: row.note,
    activity: row.activity ?? { id: row.activity_id, name: "?", emoji: "⏱️", color: "#7c3aed" },
    state: rowToState(row),
    tabExits: row.tab_exits,
    awaySeconds: row.away_seconds,
    lastInteractionAt: row.last_interaction_at,
    strictModeSeconds,
    serverNow: Date.now(),
  };
}

/** Session en cours (running/paused) de l'utilisateur, ou null. */
async function loadActiveRow(userId: string): Promise<RowWithActivity | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("sessions")
    .select(SELECT)
    .eq("user_id", userId)
    .neq("status", "finished")
    .maybeSingle();
  return (data as RowWithActivity | null) ?? null;
}

export class SessionConflictError extends Error {}

/**
 * Lit la session en cours, applique `change` (ou seulement reconcile) puis enregistre.
 * Le champ `version` garantit qu'on n'écrase pas une modification faite entre-temps
 * sur un autre appareil : dans ce cas on relit et on recommence (3 essais).
 */
export async function mutateActiveSession(
  userId: string,
  change?: (state: TimerState, nowMs: number, row: RowWithActivity) => {
    state: TimerState;
    extra?: SessionUpdate;
  } | null,
  opts: { expectedId?: string } = {},
): Promise<RowWithActivity | null> {
  const admin = createAdminClient();
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await loadActiveRow(userId);
    if (!row) return null;
    if (opts.expectedId && row.id !== opts.expectedId) return null;

    const now = Date.now();
    const reconciled = reconcile(rowToState(row), now);
    const result = reconciled.status === "finished" ? null : change?.(reconciled, now, row);
    const nextState = result?.state ?? reconciled;
    const extra = result?.extra ?? {};

    const unchanged =
      JSON.stringify(nextState) === JSON.stringify(rowToState(row)) &&
      Object.keys(extra).length === 0;
    if (unchanged) return row;

    // Bonus de série : session terminée à la main ou arrivée à la durée choisie
    // (mais pas une session oubliée, coupée par la limite de 12 h).
    const earnsBonus = nextState.status === "finished" && (Boolean(result) || endedAtTarget(nextState));
    const streakDays = earnsBonus ? await streakAtFinish(userId, nextState) : 0;

    const { data, error } = await admin
      .from("sessions")
      .update({ ...stateToPatch(nextState, false, streakDays), ...extra, version: row.version + 1 })
      .eq("id", row.id)
      .eq("version", row.version)
      .select(SELECT)
      .maybeSingle();
    if (error) throw error;
    if (data) return data as RowWithActivity;
    // version différente : quelqu'un a modifié la session entre-temps → on recommence
  }
  throw new SessionConflictError("conflict");
}

/** Pour les pages : session en cours à jour (blocs Pomodoro rattrapés), prête à afficher. */
export async function getActiveSnapshot(userId: string): Promise<ActiveSessionSnapshot | null> {
  const [row, strict] = await Promise.all([mutateActiveSession(userId), getStrictModeSeconds(userId)]);
  if (!row) return null;
  if (row.status === "finished") {
    // Elle vient d'arriver à son terme pendant que l'app était fermée.
    await afterSessionFinished(userId, row.id);
    return null;
  }
  return toSnapshot(row, strict);
}

/**
 * Job de la minute : termine les chronos arrivés à la durée choisie alors que l'app est fermée
 * ou le téléphone verrouillé (sinon la session resterait « en cours » pour les amis et les défis).
 */
export async function finishDueSessions(nowMs = Date.now()): Promise<number> {
  const { data, error } = await createAdminClient()
    .from("sessions")
    .select("*")
    .eq("status", "running")
    .eq("mode", "stopwatch")
    .not("target_seconds", "is", null);
  if (error) console.error(error);
  let finished = 0;
  for (const due of (data ?? []).filter((r) => reconcile(rowToState(r), nowMs).status === "finished")) {
    try {
      const row = await mutateActiveSession(due.user_id, undefined, { expectedId: due.id });
      if (row?.status !== "finished") continue;
      await afterSessionFinished(row.user_id, row.id);
      finished++;
    } catch (e) {
      console.error(e); // une session en erreur ne bloque pas les autres
    }
  }
  return finished;
}
