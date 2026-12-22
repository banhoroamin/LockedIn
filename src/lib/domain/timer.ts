// ─────────────────────────────────────────────────────────────────────────────
// Cœur du chronomètre (logique pure, sans base de données → testable avec Vitest).
//
// Une session est décrite par une liste de SEGMENTS (le chrono tourne) et de PAUSES.
// Toutes les fonctions prennent un état + l'heure « maintenant » et renvoient un
// NOUVEL état (on ne modifie jamais l'objet reçu).
//
// Pourquoi « reconcile » ? Si l'app est fermée pendant un Pomodoro, personne ne
// déclenche la fin du bloc. À la réouverture, reconcile() rejoue ce qui aurait dû se
// passer (fin de bloc à l'heure exacte, pause, enchaînement…), termine un chrono arrivé à la
// durée choisie et applique la limite de 12 h.
// ─────────────────────────────────────────────────────────────────────────────
import { computeSessionCoins } from "./points";

export const MAX_SESSION_SECONDS = 12 * 3600;
export const STILL_THERE_AFTER_SECONDS = 4 * 3600;

export type SessionMode = "stopwatch" | "pomodoro";
export type SessionStatus = "running" | "paused" | "finished";
export type SegmentKind = "focus" | "break";
export type PauseReason = "manual" | "strict" | "phase_end";
export type PomodoroPhase = "focus" | "short_break" | "long_break";

export type Segment = {
  kind: SegmentKind;
  start: string; // ISO (UTC)
  end: string | null; // null = en cours
  phase: number; // numéro de phase (Pomodoro) ; 0 pour le chrono libre
};

export type Pause = { reason: PauseReason; start: string; end: string | null };

/** Durées en minutes. */
export type PomodoroConfig = {
  focus: number;
  short_break: number;
  long_break: number;
  cycles: number; // nombre de blocs de focus avant une pause longue
  auto_continue: boolean;
  /** Mode test (admin) : chaque phase dure ce nombre de SECONDES (pour tester les notifications). */
  test_seconds?: number;
};

export const DEFAULT_POMODORO: PomodoroConfig = {
  focus: 25,
  short_break: 5,
  long_break: 15,
  cycles: 4,
  auto_continue: true,
};

export type TimerState = {
  mode: SessionMode;
  status: SessionStatus;
  started_at: string;
  ended_at: string | null;
  target_seconds: number | null;
  pomodoro_config: PomodoroConfig | null;
  pomodoro_phase: PomodoroPhase | null;
  phase_seq: number;
  focus_blocks_done: number;
  segments: Segment[];
  pauses: Pause[];
};

// ─── Petits utilitaires ──────────────────────────────────────────────────────
const toMs = (iso: string) => new Date(iso).getTime();
const toIso = (ms: number) => new Date(ms).toISOString();
const clone = (s: TimerState): TimerState => ({
  ...s,
  segments: s.segments.map((x) => ({ ...x })),
  pauses: s.pauses.map((x) => ({ ...x })),
});

function openSegment(s: TimerState): Segment | undefined {
  const last = s.segments[s.segments.length - 1];
  return last && last.end === null ? last : undefined;
}

function openPause(s: TimerState): Pause | undefined {
  const last = s.pauses[s.pauses.length - 1];
  return last && last.end === null ? last : undefined;
}

/** Durée d'un segment ou d'une pause en secondes (jusqu'à `nowMs` s'il est en cours). */
export function spanSeconds(
  item: { start: string; end: string | null },
  nowMs: number,
): number {
  const end = item.end ? toMs(item.end) : nowMs;
  return Math.max(0, (end - toMs(item.start)) / 1000);
}

/** Temps de focus et de pause (Pomodoro) cumulés, en secondes. */
export function totals(s: TimerState, nowMs: number) {
  let focus = 0;
  let brk = 0;
  for (const seg of s.segments) {
    const d = spanSeconds(seg, nowMs);
    if (seg.kind === "focus") focus += d;
    else brk += d;
  }
  return { focus, break: brk };
}

export function phaseKind(phase: PomodoroPhase | null): SegmentKind {
  return phase === "short_break" || phase === "long_break" ? "break" : "focus";
}

export function phaseDurationSeconds(cfg: PomodoroConfig, phase: PomodoroPhase): number {
  if (cfg.test_seconds) return cfg.test_seconds;
  const minutes =
    phase === "focus" ? cfg.focus : phase === "short_break" ? cfg.short_break : cfg.long_break;
  return minutes * 60;
}

/** Phase suivante : après un focus → pause courte (ou longue tous les `cycles` blocs) ; après une pause → focus. */
export function nextPhase(
  cfg: PomodoroConfig,
  phase: PomodoroPhase,
  blocksDone: number,
): { phase: PomodoroPhase; blocksDone: number } {
  if (phase === "focus") {
    const done = blocksDone + 1;
    return { phase: done % cfg.cycles === 0 ? "long_break" : "short_break", blocksDone: done };
  }
  return { phase: "focus", blocksDone };
}

/** Temps déjà passé dans la phase Pomodoro en cours. */
export function phaseElapsedSeconds(s: TimerState, nowMs: number): number {
  return s.segments
    .filter((seg) => seg.phase === s.phase_seq)
    .reduce((acc, seg) => acc + spanSeconds(seg, nowMs), 0);
}

// ─── Transitions ─────────────────────────────────────────────────────────────

/** Termine la phase en cours à `atMs` et passe à la suivante (enchaînée ou en attente). */
function completePhase(s0: TimerState, atMs: number, autoContinue: boolean): TimerState {
  const s = clone(s0);
  const cfg = s.pomodoro_config!;
  const seg = openSegment(s);
  if (seg) seg.end = toIso(atMs);
  const op = openPause(s);
  if (op) op.end = toIso(atMs);

  const next = nextPhase(cfg, s.pomodoro_phase ?? "focus", s.focus_blocks_done);
  s.phase_seq += 1;
  s.pomodoro_phase = next.phase;
  s.focus_blocks_done = next.blocksDone;

  if (autoContinue) {
    s.status = "running";
    s.segments.push({ kind: phaseKind(next.phase), start: toIso(atMs), end: null, phase: s.phase_seq });
  } else {
    // On attend que l'utilisateur lance la phase suivante : pause « gratuite ».
    s.status = "paused";
    s.pauses.push({ reason: "phase_end", start: toIso(atMs), end: null });
  }
  return s;
}

/** Arrête définitivement la session à `atMs` (ce qui commence après est ignoré). */
export function finishAt(s0: TimerState, atMs: number): TimerState {
  const s = clone(s0);
  const at = toIso(atMs);
  s.segments = s.segments
    .filter((seg) => toMs(seg.start) < atMs)
    .map((seg) => ({ ...seg, end: seg.end && toMs(seg.end) <= atMs ? seg.end : at }));
  s.pauses = s.pauses
    .filter((p) => toMs(p.start) < atMs)
    .map((p) => ({ ...p, end: p.end && toMs(p.end) <= atMs ? p.end : at }));
  s.status = "finished";
  s.ended_at = at;
  return s;
}

/**
 * Instant exact où le temps de focus atteint la durée choisie (chrono avec durée),
 * ou null si ce n'est pas encore le cas. On additionne les segments un par un :
 * les pauses repoussent donc la fin d'autant.
 */
function targetEndMs(s: TimerState, nowMs: number): number | null {
  if (s.mode !== "stopwatch" || !s.target_seconds) return null;
  let left = s.target_seconds * 1000;
  for (const seg of s.segments) {
    const start = toMs(seg.start);
    const length = Math.max(0, (seg.end ? toMs(seg.end) : nowMs) - start);
    if (length >= left) return start + left;
    left -= length;
  }
  return null;
}

/** Session terminée parce que la durée choisie est atteinte (et non à la main avant). */
export function endedAtTarget(s: TimerState): boolean {
  return s.status === "finished" && s.ended_at !== null && targetEndMs(s, toMs(s.ended_at)) !== null;
}

/**
 * Rejoue tout ce qui aurait dû se passer jusqu'à `nowMs` :
 *  - fins de blocs Pomodoro (éventuellement plusieurs si l'app est restée fermée) ;
 *  - chrono avec durée choisie : la session se termine pile quand elle est atteinte ;
 *  - limite de 12 h : la session est terminée au moment exact où elle est atteinte.
 */
export function reconcile(s0: TimerState, nowMs: number): TimerState {
  let s = s0;
  for (let guard = 0; guard < 1000; guard++) {
    if (s.status !== "running" || s.mode !== "pomodoro" || !s.pomodoro_config) break;
    const phase = s.pomodoro_phase ?? "focus";
    const duration = phaseDurationSeconds(s.pomodoro_config, phase);
    const elapsed = phaseElapsedSeconds(s, nowMs);
    if (elapsed < duration) break;
    const phaseEndMs = nowMs - (elapsed - duration) * 1000;
    s = completePhase(s, phaseEndMs, s.pomodoro_config.auto_continue);
  }

  if (s.status === "running") {
    const endMs = targetEndMs(s, nowMs);
    if (endMs !== null) return finishAt(s, endMs);
  }

  if (s.status !== "finished") {
    const t = totals(s, nowMs);
    const total = t.focus + t.break;
    if (total >= MAX_SESSION_SECONDS) {
      // Le chrono tourne forcément (sinon le total n'augmenterait pas) : on remonte le temps.
      s = finishAt(s, nowMs - (total - MAX_SESSION_SECONDS) * 1000);
    }
  }
  return s;
}

// ─── Actions de l'utilisateur ────────────────────────────────────────────────

export function startTimer(params: {
  mode: SessionMode;
  nowMs: number;
  targetSeconds?: number | null;
  pomodoro?: PomodoroConfig | null;
}): TimerState {
  const at = toIso(params.nowMs);
  const isPomodoro = params.mode === "pomodoro";
  return {
    mode: params.mode,
    status: "running",
    started_at: at,
    ended_at: null,
    target_seconds: isPomodoro ? null : (params.targetSeconds ?? null),
    pomodoro_config: isPomodoro ? (params.pomodoro ?? DEFAULT_POMODORO) : null,
    pomodoro_phase: isPomodoro ? "focus" : null,
    phase_seq: 0,
    focus_blocks_done: 0,
    segments: [{ kind: "focus", start: at, end: null, phase: 0 }],
    pauses: [],
  };
}

export class TimerError extends Error {}

/** Met en pause. `atMs` peut être dans le passé (mode strict : pause au moment du départ + X s). */
export function pauseTimer(s0: TimerState, atMs: number, reason: PauseReason = "manual"): TimerState {
  if (s0.status !== "running") throw new TimerError("not_running");
  const s = clone(s0);
  const seg = openSegment(s)!;
  const at = Math.max(atMs, toMs(seg.start)); // jamais avant le début du segment
  seg.end = toIso(at);
  s.pauses.push({ reason, start: toIso(at), end: null });
  s.status = "paused";
  return s;
}

export function resumeTimer(s0: TimerState, nowMs: number): TimerState {
  if (s0.status !== "paused") throw new TimerError("not_paused");
  const s = clone(s0);
  const op = openPause(s);
  if (op) op.end = toIso(nowMs);
  s.segments.push({
    kind: s.mode === "pomodoro" ? phaseKind(s.pomodoro_phase) : "focus",
    start: toIso(nowMs),
    end: null,
    phase: s.phase_seq,
  });
  s.status = "running";
  return s;
}

/** Pomodoro : « Passer » termine la phase maintenant et lance la suivante. */
export function skipPhase(s0: TimerState, nowMs: number): TimerState {
  if (s0.mode !== "pomodoro" || s0.status === "finished") throw new TimerError("not_pomodoro");
  return completePhase(s0, nowMs, true);
}

// ─── Lecture ─────────────────────────────────────────────────────────────────

export type TimerView = {
  focusSeconds: number;
  breakSeconds: number;
  /** Pomodoro uniquement */
  phaseDuration: number | null;
  phaseElapsed: number | null;
  phaseRemaining: number | null;
  isBreak: boolean;
  targetReached: boolean;
};

export function timerView(s: TimerState, nowMs: number): TimerView {
  const t = totals(s, nowMs);
  let phaseDuration: number | null = null;
  let phaseElapsed: number | null = null;
  if (s.mode === "pomodoro" && s.pomodoro_config) {
    phaseDuration = phaseDurationSeconds(s.pomodoro_config, s.pomodoro_phase ?? "focus");
    phaseElapsed = Math.min(phaseDuration, phaseElapsedSeconds(s, nowMs));
  }
  return {
    focusSeconds: t.focus,
    breakSeconds: t.break,
    phaseDuration,
    phaseElapsed,
    phaseRemaining: phaseDuration !== null ? Math.max(0, phaseDuration - phaseElapsed!) : null,
    isBreak: phaseKind(s.pomodoro_phase) === "break",
    targetReached: s.target_seconds !== null && t.focus >= s.target_seconds,
  };
}

/** Durées des pauses qui comptent pour la décote des pièces (manuelles et mode strict). */
export function penalizedPauseDurations(s: TimerState, nowMs: number): number[] {
  return s.pauses
    .filter((p) => p.reason === "manual" || p.reason === "strict")
    .map((p) => spanSeconds(p, nowMs));
}

/** Totaux définitifs d'une session terminée (secondes entières + pièces). */
export function finalTotals(
  s: TimerState,
  opts: { isManual: boolean; streakDays: number },
) {
  const end = s.ended_at ? toMs(s.ended_at) : Date.now();
  const t = totals(s, end);
  let focus = Math.round(t.focus);
  let brk = Math.round(t.break);
  // Sécurité : jamais plus de 12 h au total (le focus est conservé en priorité).
  if (focus + brk > MAX_SESSION_SECONDS) {
    focus = Math.min(focus, MAX_SESSION_SECONDS);
    brk = MAX_SESSION_SECONDS - focus;
  }
  const coins = computeSessionCoins({
    focusSeconds: focus,
    manualPauseDurations: penalizedPauseDurations(s, end),
    streakDays: opts.streakDays,
    isManual: opts.isManual,
  });
  return { focusSeconds: focus, breakSeconds: brk, coins };
}
