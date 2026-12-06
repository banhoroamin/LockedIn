import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  allowed,
  dailyChecks,
  localMinutes,
  ongoingNotice,
  overtakenFriends,
  stillThereDue,
  upcomingTimerAlerts,
} from "@/lib/domain/notifications";
import { DEFAULT_POMODORO, pauseTimer, startTimer } from "@/lib/domain/timer";

const T0 = Date.parse("2026-12-05T08:00:00Z");
const min = (n: number) => T0 + n * 60_000;

describe("alertes du chrono", () => {
  it("Pomodoro enchaîné : fins de phases 25 / 30 / 55 / 60 …", () => {
    const s = startTimer({ mode: "pomodoro", nowMs: T0, targetSeconds: null, pomodoro: DEFAULT_POMODORO });
    const alerts = upcomingTimerAlerts(s, min(10), 4);
    expect(alerts.map((a) => (a.at - T0) / 60_000)).toEqual([25, 30, 55, 60]);
    expect(alerts[0].title).toMatch(/focus terminé/);
    expect(alerts[1].title).toMatch(/Fin de la pause/);
    expect(alerts.map((a) => a.key)).toEqual(["phase:0", "phase:1", "phase:2", "phase:3"]);
  });

  it("pause longue après 4 blocs", () => {
    const s = startTimer({ mode: "pomodoro", nowMs: T0, targetSeconds: null, pomodoro: DEFAULT_POMODORO });
    const alerts = upcomingTimerAlerts(s, T0, 8);
    expect(alerts[7].title).toMatch(/grande pause/); // 8e alerte = fin de la pause longue
  });

  it("sans enchaînement automatique : seulement la prochaine", () => {
    const s = startTimer({
      mode: "pomodoro",
      nowMs: T0,
      targetSeconds: null,
      pomodoro: { ...DEFAULT_POMODORO, auto_continue: false },
    });
    expect(upcomingTimerAlerts(s, T0)).toHaveLength(1);
  });

  it("chrono libre avec cible ; rien en pause", () => {
    const s = startTimer({ mode: "stopwatch", nowMs: T0, targetSeconds: 3600, pomodoro: null });
    const [a] = upcomingTimerAlerts(s, min(20));
    expect((a.at - T0) / 60_000).toBe(60);
    expect(upcomingTimerAlerts(pauseTimer(s, min(20)), min(21))).toEqual([]);
    expect(upcomingTimerAlerts(startTimer({ mode: "stopwatch", nowMs: T0, targetSeconds: null, pomodoro: null }), T0)).toEqual([]);
  });

  it("« toujours là ? » après 4 h sans interaction", () => {
    expect(stillThereDue("running", new Date(T0).toISOString(), min(239))).toBe(false);
    expect(stillThereDue("running", new Date(T0).toISOString(), min(240))).toBe(true);
    expect(stillThereDue("paused", new Date(T0).toISOString(), min(300))).toBe(false);
  });
});

describe("rappels quotidiens", () => {
  // 2026-12-05 19:05 à Paris = 18:05 UTC
  const base = {
    today: "2026-12-05",
    tz: "Europe/Paris",
    settings: DEFAULT_SETTINGS,
    goalSeconds: 7200,
    todaySeconds: 1800,
    streak: 4,
    hasRunningSession: false,
  };

  it("heure locale", () => {
    expect(localMinutes(Date.parse("2026-12-05T19:05:00Z"), "Europe/Paris")).toBe(20 * 60 + 5);
  });

  it("rappel à 20 h (fenêtre de 15 min) si l'objectif n'est pas atteint", () => {
    const at = (iso: string) => dailyChecks("u", { ...base, nowMs: Date.parse(iso) }).map((n) => n.kind);
    expect(at("2026-12-05T18:59:00Z")).toEqual([]); // 19:59
    expect(at("2026-12-05T19:05:00Z")).toEqual(["reminder"]); // 20:05
    expect(at("2026-12-05T19:20:00Z")).toEqual([]); // 20:20
  });

  it("série en danger à partir de 22 h, avec la série et le temps restant", () => {
    const [n] = dailyChecks("u", { ...base, nowMs: Date.parse("2026-12-05T21:00:00Z") });
    expect(n.kind).toBe("streak");
    expect(n.title).toContain("4 jours");
    expect(n.body).toContain("Plus que 2 h");
    expect(n.dedupKey).toBe("streak:u:2026-12-05");
  });

  it("rien si objectif atteint, session en cours, ou réglage désactivé", () => {
    const now = Date.parse("2026-12-05T21:00:00Z");
    expect(dailyChecks("u", { ...base, nowMs: now, todaySeconds: 7200 })).toEqual([]);
    expect(dailyChecks("u", { ...base, nowMs: now, hasRunningSession: true })).toEqual([]);
    expect(dailyChecks("u", { ...base, nowMs: now, settings: { ...DEFAULT_SETTINGS, streak: false } })).toEqual([]);
    expect(dailyChecks("u", { ...base, nowMs: now, streak: 0 })).toEqual([]);
  });
});

describe("divers", () => {
  it("réglages par catégorie (le test passe toujours)", () => {
    const off = { ...DEFAULT_SETTINGS, friends: false };
    expect(allowed("encourage", off)).toBe(false);
    expect(allowed("challenge_invite", off)).toBe(true);
    expect(allowed("test", { ...off, timer: false })).toBe(true);
    expect(allowed("timer", null)).toBe(true);
  });

  it("amis dépassés au classement", () => {
    const friends = [
      { userId: "a", seconds: 3000 },
      { userId: "b", seconds: 5000 },
      { userId: "c", seconds: 9000 },
      { userId: "d", seconds: 0 },
    ];
    expect(overtakenFriends(2000, 6000, friends)).toEqual(["a", "b"]);
  });
});

describe("ongoingNotice (notification « session en cours »)", () => {
  const T0 = Date.UTC(2026, 11, 6, 13, 0); // 14:00 à Paris
  const min = (m: number) => T0 + m * 60_000;
  const cfg = { focus: 25, short_break: 5, long_break: 15, cycles: 4, auto_continue: true };

  it("Pomodoro : heure de fin du bloc", () => {
    const s = startTimer({ mode: "pomodoro", nowMs: T0, targetSeconds: null, pomodoro: cfg });
    expect(ongoingNotice(s, min(10), "Europe/Paris")).toEqual({ title: "🍅 Focus en cours", body: "Fin du bloc à 14:25" });
  });

  it("chrono avec objectif, chrono libre, pause", () => {
    const target = startTimer({ mode: "stopwatch", nowMs: T0, targetSeconds: 3600, pomodoro: null });
    expect(ongoingNotice(target, min(10), "Europe/Paris")?.body).toBe("Objectif atteint à 15:00");
    const free = startTimer({ mode: "stopwatch", nowMs: T0, targetSeconds: null, pomodoro: null });
    expect(ongoingNotice(free, min(12), "Europe/Paris")?.body).toBe("12 min de focus depuis 14:00");
    expect(ongoingNotice(pauseTimer(free, min(12)), min(13), "Europe/Paris")).toBeNull();
  });
});

describe("mode test (admin) : phases de quelques secondes", () => {
  it("chaque phase dure test_seconds, et l'alerte tombe 10 s après le départ", () => {
    const cfg = { ...DEFAULT_POMODORO, test_seconds: 10 };
    const s = startTimer({ mode: "pomodoro", nowMs: T0, targetSeconds: null, pomodoro: cfg });
    const alerts = upcomingTimerAlerts(s, T0, 3);
    expect(alerts.map((a) => (a.at - T0) / 1000)).toEqual([10, 20, 30]);
  });
});
