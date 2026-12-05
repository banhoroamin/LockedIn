import { describe, expect, it } from "vitest";
import {
  computeSessionCoins,
  countPenalizedPauses,
  pauseMultiplier,
  streakBonus,
} from "@/lib/domain/points";

const MIN = 60;

// Raccourci : n pauses manuelles de 2 minutes chacune.
const pauses = (n: number) => Array.from({ length: n }, () => 2 * MIN);

describe("computeSessionCoins — barème validé", () => {
  it.each([
    // [pauses, série (jours), pièces attendues]
    [0, 0, 24],
    [1, 0, 24], // 1re pause gratuite
    [3, 0, 22], // 90 % → 21,6 → 22
    [6, 0, 18], // plancher 75 %
    [12, 0, 18], // toujours le plancher
    [0, 28, 29], // +20 % → 28,8 → 29
    [3, 28, 26], // 21,6 × 1,2 = 25,92 → 26
    [6, 28, 22], // 18 × 1,2 = 21,6 → 22
  ])("45 min, %i pause(s), série %i j → %i pièces", (n, streak, expected) => {
    const r = computeSessionCoins({
      focusSeconds: 45 * MIN,
      manualPauseDurations: pauses(n),
      streakDays: streak,
      isManual: false,
    });
    expect(r.coins).toBe(expected);
  });

  it("est proportionnel à la durée", () => {
    const make = (minutes: number) =>
      computeSessionCoins({
        focusSeconds: minutes * MIN,
        manualPauseDurations: [],
        streakDays: 0,
        isManual: false,
      }).coins;
    expect(make(90)).toBe(48);
    expect(make(20)).toBe(11); // 10,67 → 11
    expect(make(0)).toBe(0);
  });

  it("donne 0 pièce pour une session manuelle", () => {
    const r = computeSessionCoins({
      focusSeconds: 120 * MIN,
      manualPauseDurations: [],
      streakDays: 30,
      isManual: true,
    });
    expect(r.coins).toBe(0);
  });
});

describe("règles de détail", () => {
  it("ignore les pauses de moins de 15 s", () => {
    expect(countPenalizedPauses([5, 10, 14])).toBe(0);
    expect(countPenalizedPauses([5, 15, 30])).toBe(1); // 2 vraies pauses − 1 gratuite
  });

  it("le coefficient de pause ne descend jamais sous 0,75", () => {
    expect(pauseMultiplier(0)).toBe(1);
    expect(pauseMultiplier(2)).toBe(0.9);
    expect(pauseMultiplier(50)).toBe(0.75);
  });

  it("bonus de série : +5 % par semaine complète, max +20 %", () => {
    expect(streakBonus(0)).toBe(0);
    expect(streakBonus(6)).toBe(0);
    expect(streakBonus(7)).toBe(0.05);
    expect(streakBonus(20)).toBe(0.1);
    expect(streakBonus(28)).toBe(0.2);
    expect(streakBonus(365)).toBe(0.2);
  });
});
