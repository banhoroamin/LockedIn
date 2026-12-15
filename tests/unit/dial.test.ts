import { describe, expect, it } from "vitest";
import { DIAL_MAX, SUN_PATH, dragMinutes, pointToMinutes, pomodoroArcs, sunPosition } from "@/lib/domain/dial";
import { DEFAULT_POMODORO } from "@/lib/domain/timer";

describe("cadran des durées", () => {
  it("midi = 0, puis un quart de tour = 45 min", () => {
    expect(pointToMinutes(0, -10)).toBe(0);
    expect(pointToMinutes(10, 0)).toBe(45);
    expect(pointToMinutes(0, 10)).toBe(90);
    expect(pointToMinutes(-10, 0)).toBe(135);
  });
  it("bute aux deux extrémités au lieu de faire un tour", () => {
    expect(dragMinutes(175, 5)).toBe(DIAL_MAX);
    expect(dragMinutes(5, 175)).toBe(0);
    expect(dragMinutes(45, 50)).toBe(50);
  });
});

describe("arcs du Pomodoro", () => {
  it("un arc de focus et un de pause par cycle, sans dépasser le tour", () => {
    const arcs = pomodoroArcs(DEFAULT_POMODORO);
    expect(arcs).toHaveLength(DEFAULT_POMODORO.cycles * 2);
    const last = arcs.at(-1)!;
    expect(last.start + last.length).toBeLessThanOrEqual(100);
    expect(arcs[0].length).toBeGreaterThan(arcs[1].length);
  });
  it("reste positif avec des réglages extrêmes et en mode test", () => {
    for (const c of [{ ...DEFAULT_POMODORO, focus: 180, short_break: 1, cycles: 12 }, { ...DEFAULT_POMODORO, test_seconds: 10 }]) {
      for (const a of pomodoroArcs(c)) expect(a.length).toBeGreaterThan(0);
    }
  });
});

describe("course du soleil", () => {
  it("se lève à gauche, culmine à la moitié, se couche à droite", () => {
    expect(sunPosition(0)).toEqual({ x: SUN_PATH.cx - SUN_PATH.rx, y: SUN_PATH.cy });
    expect(sunPosition(0.5)).toEqual({ x: SUN_PATH.cx, y: SUN_PATH.cy - SUN_PATH.ry });
    expect(sunPosition(3)).toEqual(sunPosition(1));
  });
});
