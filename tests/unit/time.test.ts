import { describe, expect, it } from "vitest";
import {
  addDays,
  dayLabel,
  formatClock,
  formatDuration,
  localDateKey,
  zonedToUtc,
} from "@/lib/domain/time";

describe("fuseaux horaires", () => {
  it("convertit une heure locale de Paris en UTC (hiver et été)", () => {
    expect(zonedToUtc("2026-01-15", "14:30", "Europe/Paris").toISOString()).toBe("2026-01-15T13:30:00.000Z");
    expect(zonedToUtc("2026-07-15", "14:30", "Europe/Paris").toISOString()).toBe("2026-07-15T12:30:00.000Z");
  });

  it("gère le jour du passage à l'heure d'été", () => {
    // 29 mars 2026 : à 2 h il est 3 h à Paris
    expect(zonedToUtc("2026-03-29", "10:00", "Europe/Paris").toISOString()).toBe("2026-03-29T08:00:00.000Z");
  });

  it("une journée se coupe à minuit LOCAL", () => {
    const d = new Date("2026-12-05T23:30:00Z"); // 00:30 le 6 à Paris
    expect(localDateKey(d, "Europe/Paris")).toBe("2026-12-06");
    expect(localDateKey(d, "America/New_York")).toBe("2026-12-05");
  });

  it("libellés de jour", () => {
    const now = new Date("2026-12-05T10:00:00Z");
    expect(dayLabel("2026-12-05", "Europe/Paris", now)).toBe("Aujourd'hui");
    expect(dayLabel("2026-12-04", "Europe/Paris", now)).toBe("Hier");
    expect(dayLabel("2026-12-01", "Europe/Paris", now)).toBe("Mardi 1 décembre");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("formats", () => {
  it("durées", () => {
    expect(formatDuration(8100)).toBe("2 h 15");
    expect(formatDuration(7200)).toBe("2 h");
    expect(formatDuration(2700)).toBe("45 min");
    expect(formatDuration(30)).toBe("30 s");
  });

  it("chrono", () => {
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(3723)).toBe("1:02:03");
  });
});
