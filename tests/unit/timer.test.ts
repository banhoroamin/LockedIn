import { describe, expect, it } from "vitest";
import {
  MAX_SESSION_SECONDS,
  finalTotals,
  finishAt,
  pauseTimer,
  reconcile,
  resumeTimer,
  skipPhase,
  startTimer,
  endedAtTarget,
  timerView,
  type PomodoroConfig,
} from "@/lib/domain/timer";

const T0 = Date.UTC(2026, 11, 5, 9, 0, 0); // 5 déc. 2026, 09:00 UTC
const min = (n: number) => T0 + n * 60_000;
const POMO: PomodoroConfig = { focus: 25, short_break: 5, long_break: 15, cycles: 4, auto_continue: true };

describe("chrono libre", () => {
  it("ne compte que le temps de focus, pas les pauses", () => {
    let s = startTimer({ mode: "stopwatch", nowMs: min(0) });
    s = pauseTimer(s, min(30));
    s = resumeTimer(s, min(40)); // 10 min de pause
    s = finishAt(s, min(60));
    const r = finalTotals(s, { isManual: false, streakDays: 0 });
    expect(r.focusSeconds).toBe(50 * 60);
    expect(r.breakSeconds).toBe(0);
  });

  it("calcule les pièces avec la décote des pauses (1re gratuite)", () => {
    let s = startTimer({ mode: "stopwatch", nowMs: min(0) });
    // 3 pauses manuelles de 1 min, 45 min de focus au total
    s = pauseTimer(s, min(10)); s = resumeTimer(s, min(11));
    s = pauseTimer(s, min(21)); s = resumeTimer(s, min(22));
    s = pauseTimer(s, min(32)); s = resumeTimer(s, min(33));
    s = finishAt(s, min(48));
    const r = finalTotals(s, { isManual: false, streakDays: 0 });
    expect(r.focusSeconds).toBe(45 * 60);
    expect(r.coins.coins).toBe(22); // 3 pauses → 90 %
  });

  it("signale la durée cible atteinte", () => {
    const s = startTimer({ mode: "stopwatch", nowMs: min(0), targetSeconds: 1800 });
    expect(timerView(s, min(29)).targetReached).toBe(false);
    expect(timerView(s, min(30)).targetReached).toBe(true);
  });

  it("s'arrête pile à la durée choisie, même si l'app est rouverte bien plus tard", () => {
    const s0 = startTimer({ mode: "stopwatch", nowMs: min(0), targetSeconds: 1800 });
    expect(reconcile(s0, min(29)).status).toBe("running");
    const s = reconcile(s0, min(95));
    expect(s.status).toBe("finished");
    expect(s.ended_at).toBe(new Date(min(30)).toISOString());
    expect(finalTotals(s, { isManual: false, streakDays: 0 }).focusSeconds).toBe(1800);
    expect(endedAtTarget(s)).toBe(true);
  });

  it("les pauses repoussent la fin : seul le temps de focus compte", () => {
    let s = startTimer({ mode: "stopwatch", nowMs: min(0), targetSeconds: 1800 });
    s = pauseTimer(s, min(20));
    expect(reconcile(s, min(300)).status).toBe("paused"); // en pause : rien ne se termine
    s = resumeTimer(s, min(50));
    expect(reconcile(s, min(59)).status).toBe("running");
    expect(reconcile(s, min(200)).ended_at).toBe(new Date(min(60)).toISOString());
  });

  it("sans durée choisie, le chrono continue ; terminé avant l'heure = pas « durée atteinte »", () => {
    const free = startTimer({ mode: "stopwatch", nowMs: min(0) });
    expect(reconcile(free, min(300)).status).toBe("running");
    const early = finishAt(startTimer({ mode: "stopwatch", nowMs: min(0), targetSeconds: 1800 }), min(10));
    expect(endedAtTarget(early)).toBe(false);
  });

  it("une pause du mode strict peut être datée dans le passé, jamais avant le segment", () => {
    let s = startTimer({ mode: "stopwatch", nowMs: min(0) });
    s = pauseTimer(s, min(-5), "strict");
    expect(s.pauses[0].start).toBe(new Date(min(0)).toISOString());
    expect(s.pauses[0].reason).toBe("strict");
  });
});

describe("Pomodoro", () => {
  it("enchaîne focus → pause courte → focus automatiquement", () => {
    const s0 = startTimer({ mode: "pomodoro", nowMs: min(0), pomodoro: POMO });
    const s = reconcile(s0, min(27)); // 25 min de focus puis 2 min de pause
    expect(s.pomodoro_phase).toBe("short_break");
    expect(s.status).toBe("running");
    expect(s.segments[0].end).toBe(new Date(min(25)).toISOString());
    const v = timerView(s, min(27));
    expect(v.isBreak).toBe(true);
    expect(v.phaseRemaining).toBe(3 * 60);
    expect(v.focusSeconds).toBe(25 * 60);
    expect(v.breakSeconds).toBe(2 * 60);
  });

  it("rattrape plusieurs blocs si l'app était fermée, avec pause longue au 4e", () => {
    const s0 = startTimer({ mode: "pomodoro", nowMs: min(0), pomodoro: POMO });
    // 4 × (25 + 5) = 120 min, mais le 4e focus est suivi d'une pause LONGUE :
    // focus fini à 25, 55, 85, 115 → pause longue 115→130
    const s = reconcile(s0, min(120));
    expect(s.focus_blocks_done).toBe(4);
    expect(s.pomodoro_phase).toBe("long_break");
    expect(timerView(s, min(120)).phaseRemaining).toBe(10 * 60);
    expect(timerView(s, min(120)).focusSeconds).toBe(100 * 60);
  });

  it("sans enchaînement automatique, attend l'utilisateur (pause non pénalisée)", () => {
    const cfg = { ...POMO, auto_continue: false };
    const s0 = startTimer({ mode: "pomodoro", nowMs: min(0), pomodoro: cfg });
    let s = reconcile(s0, min(40));
    expect(s.status).toBe("paused");
    expect(s.pomodoro_phase).toBe("short_break");
    expect(s.pauses[0].reason).toBe("phase_end");
    expect(timerView(s, min(40)).focusSeconds).toBe(25 * 60);
    // L'utilisateur lance la pause à 40 min
    s = resumeTimer(s, min(40));
    expect(s.segments[1].kind).toBe("break");
    s = finishAt(reconcile(s, min(50)), min(50));
    const r = finalTotals(s, { isManual: false, streakDays: 0 });
    expect(r.coins.countedPauses).toBe(0); // les pauses de fin de bloc ne comptent pas
  });

  it("« Passer » termine la phase et lance la suivante", () => {
    let s = startTimer({ mode: "pomodoro", nowMs: min(0), pomodoro: POMO });
    s = skipPhase(s, min(10));
    expect(s.pomodoro_phase).toBe("short_break");
    expect(s.status).toBe("running");
    expect(timerView(s, min(10)).focusSeconds).toBe(10 * 60);
  });

  it("une pause manuelle en plein bloc ne fait pas avancer la phase", () => {
    let s = startTimer({ mode: "pomodoro", nowMs: min(0), pomodoro: POMO });
    s = pauseTimer(s, min(10));
    s = reconcile(s, min(60)); // en pause : rien ne bouge
    expect(s.pomodoro_phase).toBe("focus");
    s = resumeTimer(s, min(60));
    expect(timerView(reconcile(s, min(70)), min(70)).phaseRemaining).toBe(5 * 60);
  });
});

describe("garde-fou des 12 h", () => {
  it("termine la session au moment exact où elle atteint 12 h", () => {
    const s0 = startTimer({ mode: "stopwatch", nowMs: min(0) });
    const s = reconcile(s0, min(13 * 60));
    expect(s.status).toBe("finished");
    expect(s.ended_at).toBe(new Date(min(12 * 60)).toISOString());
    expect(finalTotals(s, { isManual: false, streakDays: 0 }).focusSeconds).toBe(MAX_SESSION_SECONDS);
  });

  it("ne termine pas une session en pause depuis longtemps", () => {
    let s = startTimer({ mode: "stopwatch", nowMs: min(0) });
    s = pauseTimer(s, min(60));
    expect(reconcile(s, min(20 * 60)).status).toBe("paused");
  });
});
