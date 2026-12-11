import { describe, expect, it } from "vitest";
import {
  BADGE_FAMILIES,
  BADGES,
  computeStreak,
  familyProgress,
  levelFromMinutes,
  minutesForLevel,
  newBadges,
  type BadgeStats,
} from "@/lib/domain/progression";

const GOAL = 3600;
const days = (entries: [string, number][]) => new Map(entries.map(([d, min]) => [d, min * 60]));

describe("série", () => {
  it("compte les jours consécutifs avec l'objectif atteint, aujourd'hui compris", () => {
    const daily = days([["2026-12-03", 60], ["2026-12-04", 90], ["2026-12-05", 60]]);
    expect(computeStreak(daily, "2026-12-05", GOAL)).toEqual({ current: 3, best: 3, todayDone: true });
  });

  it("aujourd'hui pas encore validé : la série d'hier reste affichée", () => {
    const daily = days([["2026-12-03", 60], ["2026-12-04", 60], ["2026-12-05", 20]]);
    expect(computeStreak(daily, "2026-12-05", GOAL)).toEqual({ current: 2, best: 2, todayDone: false });
  });

  it("un jour manqué casse la série ; la meilleure série est gardée", () => {
    const daily = days([
      ["2026-11-20", 60], ["2026-11-21", 60], ["2026-11-22", 60], ["2026-11-23", 60],
      ["2026-12-04", 60], ["2026-12-05", 60],
    ]);
    expect(computeStreak(daily, "2026-12-05", GOAL)).toMatchObject({ current: 2, best: 4 });
  });

  it("hier manqué et aujourd'hui pas validé : série à 0", () => {
    const daily = days([["2026-12-03", 60], ["2026-12-05", 30]]);
    expect(computeStreak(daily, "2026-12-05", GOAL).current).toBe(0);
  });

  it("passe les fins de mois", () => {
    const daily = days([["2026-02-27", 60], ["2026-02-28", 60], ["2026-03-01", 60]]);
    expect(computeStreak(daily, "2026-03-01", GOAL).current).toBe(3);
  });
});

describe("niveaux", () => {
  it("seuils : niveau 2 à 1 h, niveau 3 à 3 h, niveau 10 à 45 h", () => {
    expect(minutesForLevel(1)).toBe(0);
    expect(minutesForLevel(2)).toBe(60);
    expect(minutesForLevel(3)).toBe(180);
    expect(minutesForLevel(10)).toBe(45 * 60);
  });

  it("niveau, titre et progression", () => {
    expect(levelFromMinutes(0)).toMatchObject({ level: 1, title: "Débutant·e", toNext: 60, progress: 0 });
    expect(levelFromMinutes(59).level).toBe(1);
    expect(levelFromMinutes(60).level).toBe(2);
    const l = levelFromMinutes(120); // niveau 2 (60 → 180)
    expect(l).toMatchObject({ level: 2, intoLevel: 60, toNext: 60, progress: 0.5 });
    expect(levelFromMinutes(45 * 60).title).toBe("Concentré·e");
  });
});

describe("badges", () => {
  const zero: BadgeStats = {
    timedSessions: 0, totalTimedSeconds: 0, maxSessionSeconds: 0, maxCleanSeconds: 0,
    pomodoroSessions: 0, earlySessions: 0, lateSessions: 0, bestStreak: 0, challengesWon: 0,
  };

  it("identifiants uniques et compatibles avec la base", () => {
    const ids = BADGES.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9_]{2,40}$/);
  });

  it("aucun badge sans rien faire", () => {
    expect(newBadges(zero, [])).toEqual([]);
  });

  it("première session d'1 h sans pause : 2 badges", () => {
    const stats = { ...zero, timedSessions: 1, totalTimedSeconds: 3600, maxSessionSeconds: 3600, maxCleanSeconds: 3600 };
    expect(newBadges(stats, []).map((b) => b.id)).toEqual(["first_session", "deep_focus"]);
  });

  it("ne redonne pas un badge déjà obtenu", () => {
    const stats = { ...zero, timedSessions: 5, bestStreak: 7 };
    expect(newBadges(stats, ["first_session", "streak_3"]).map((b) => b.id)).toEqual(["streak_7"]);
  });

  it("les identifiants d'origine existent toujours (base + boutique)", () => {
    const ids = new Set(BADGES.map((b) => b.id));
    for (const id of ["first_session", "deep_focus", "marathon", "early_bird", "night_owl", "pomodoro_10",
      "streak_3", "streak_7", "streak_30", "challenge_win", "hours_10", "hours_100"]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("paliers rangés du plus facile au plus dur, récompense croissante", () => {
    for (const f of BADGE_FAMILIES) {
      for (let i = 1; i < f.tiers.length; i++) {
        expect(f.tiers[i].goal, f.id).toBeGreaterThan(f.tiers[i - 1].goal);
        expect(f.tiers[i].reward, f.id).toBeGreaterThan(f.tiers[i - 1].reward);
      }
    }
  });

  it("plusieurs paliers d'un coup quand on les mérite tous", () => {
    const stats = { ...zero, pomodoroSessions: 60 };
    expect(newBadges(stats, []).map((b) => b.id)).toEqual(["pomodoro_10", "pomodoro_50"]);
  });

  it("progression vers le palier suivant", () => {
    const hoursFamily = BADGE_FAMILIES.find((f) => f.id === "hours")!;
    const p = familyProgress(hoursFamily, new Set(["hours_10"]), { ...zero, totalTimedSeconds: 50 * 3600 });
    expect(p.best?.id).toBe("hours_10");
    expect(p.next?.id).toBe("hours_100");
    expect(p.ratio).toBeCloseTo(0.5);
    expect(hoursFamily.format(p.value)).toBe("50 h");
  });

  it("famille terminée : plus de palier suivant, barre pleine", () => {
    const streak = BADGE_FAMILIES.find((f) => f.id === "streak")!;
    const p = familyProgress(streak, new Set(["streak_3", "streak_7", "streak_30"]), null);
    expect(p.best?.tier).toBe("gold");
    expect(p.next).toBeNull();
    expect(p.ratio).toBe(1);
  });
});
