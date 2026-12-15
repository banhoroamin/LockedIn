// Géométrie de l'accueil (logique pure, testée par Vitest) : cadran des durées et course du soleil.
import type { PomodoroConfig } from "./timer";

/** Un tour complet du cadran = 3 h, réglable de 5 min en 5 min. 0 = sans limite. */
export const DIAL_MAX = 180;
export const DIAL_STEP = 5;

export function clampMinutes(n: number): number {
  return Math.min(DIAL_MAX, Math.max(0, Math.round(n / DIAL_STEP) * DIAL_STEP));
}

/** Position du doigt par rapport au centre du cadran → minutes (midi = 0, sens horaire). */
export function pointToMinutes(dx: number, dy: number): number {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return clampMinutes((((deg + 360) % 360) / 360) * DIAL_MAX);
}

/** Pendant un glissement, on ne saute pas de 3 h à 0 (ni l'inverse) en passant par midi : on bute. */
export function dragMinutes(current: number, next: number): number {
  if (Math.abs(next - current) <= DIAL_MAX / 2) return next;
  return current > DIAL_MAX / 2 ? DIAL_MAX : 0;
}

export type DialArc = { kind: "focus" | "break"; start: number; length: number };

/** Un cycle Pomodoro complet en arcs (en % du tour), séparés par un petit vide. */
export function pomodoroArcs(c: PomodoroConfig): DialArc[] {
  const phases: { kind: DialArc["kind"]; min: number }[] = [];
  for (let i = 1; i <= c.cycles; i++) {
    phases.push({ kind: "focus", min: c.test_seconds ?? c.focus });
    phases.push({ kind: "break", min: c.test_seconds ?? (i === c.cycles ? c.long_break : c.short_break) });
  }
  const total = phases.reduce((sum, p) => sum + p.min, 0);
  let at = 0;
  return phases.map((p) => {
    const full = (p.min / total) * 100;
    const gap = Math.min(1, full / 2);
    const arc = { kind: p.kind, start: at + gap / 2, length: full - gap };
    at += full;
    return arc;
  });
}

/** Course du soleil : demi-ellipse de l'horizon gauche (0) à l'horizon droit (1 = objectif atteint). */
export const SUN_PATH = { cx: 187.5, cy: 188, rx: 162, ry: 92 };

export function sunPosition(ratio: number): { x: number; y: number } {
  const a = Math.PI * Math.min(1, Math.max(0, ratio));
  return {
    x: Math.round((SUN_PATH.cx - SUN_PATH.rx * Math.cos(a)) * 100) / 100,
    y: Math.round((SUN_PATH.cy - SUN_PATH.ry * Math.sin(a)) * 100) / 100,
  };
}
