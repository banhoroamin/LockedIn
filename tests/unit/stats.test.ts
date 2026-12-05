import { describe, expect, it } from "vitest";
import {
  activityTotals,
  chartSeries,
  csvField,
  dailyTotals,
  dayKeys,
  heatLevel,
  heatmapWeeks,
  hourlyMinutes,
  periodLabel,
  periodRange,
  productivityScore,
  sessionQuality,
  sessionsToCsv,
  weekdayIndex,
  type StatSession,
} from "@/lib/domain/stats";

const TZ = "Europe/Paris";
const math = { id: "a1", name: "Maths", emoji: "📐", color: "#ff0000" };
const code = { id: "a2", name: "Code", emoji: "💻", color: "#00ff00" };

/** Petite fabrique de session terminée, sans pause. */
function session(startIso: string, minutes: number, extra: Partial<StatSession> = {}): StatSession {
  const end = new Date(Date.parse(startIso) + minutes * 60_000).toISOString();
  return {
    started_at: startIso,
    ended_at: end,
    focus_seconds: minutes * 60,
    is_manual: false,
    segments: [{ kind: "focus", start: startIso, end, phase: 0 }],
    pauses: [],
    activity: math,
    ...extra,
  };
}

describe("périodes", () => {
  it("la semaine va du lundi au dimanche", () => {
    expect(weekdayIndex("2026-12-07")).toBe(0); // lundi
    expect(weekdayIndex("2026-12-06")).toBe(6); // dimanche
    const r = periodRange("week", "2026-12-05"); // samedi
    expect([r.start, r.end]).toEqual(["2026-11-30", "2026-12-06"]);
    expect(r.prevAnchor).toBe("2026-11-29");
    expect(r.nextAnchor).toBe("2026-12-07");
    expect(periodLabel(r)).toBe("30 nov. – 6 déc. 2026");
  });

  it("mois (y compris février bissextile) et année", () => {
    expect(periodRange("month", "2028-02-10")).toMatchObject({ start: "2028-02-01", end: "2028-02-29" });
    const m = periodRange("month", "2026-12-05");
    expect(periodLabel(m)).toBe("Décembre 2026");
    expect(m.nextAnchor).toBe("2027-01-01");
    expect(periodRange("year", "2026-06-15")).toMatchObject({ start: "2026-01-01", end: "2026-12-31" });
  });

  it("liste les jours", () => {
    expect(dayKeys("2026-02-27", "2026-03-02")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
  });
});

describe("agrégations", () => {
  it("rattache une session au jour LOCAL de son début", () => {
    // 23:30 UTC le 4 décembre = 00:30 le 5 décembre à Paris.
    const daily = dailyTotals([session("2026-12-04T23:30:00Z", 60)], TZ);
    expect(daily.get("2026-12-05")).toBe(3600);
    expect(daily.has("2026-12-04")).toBe(false);
  });

  it("série du graphique : 7 jours pour la semaine, 12 mois pour l'année", () => {
    const daily = new Map([["2026-12-01", 1800], ["2026-03-10", 3600]]);
    const week = chartSeries(periodRange("week", "2026-12-01"), daily);
    expect(week.map((p) => p.label)).toEqual(["L", "M", "M", "J", "V", "S", "D"]);
    expect(week[1].minutes).toBe(30);
    const year = chartSeries(periodRange("year", "2026-12-01"), daily);
    expect(year).toHaveLength(12);
    expect(year[2].minutes).toBe(60);
    expect(year[11].minutes).toBe(30);
  });

  it("temps par activité, trié", () => {
    const list = activityTotals([
      session("2026-12-01T08:00:00Z", 30),
      session("2026-12-01T10:00:00Z", 90, { activity: code }),
      session("2026-12-02T08:00:00Z", 30),
    ]);
    expect(list.map((a) => [a.name, a.seconds])).toEqual([["Code", 5400], ["Maths", 3600]]);
  });

  it("découpe le focus heure par heure, en heure locale", () => {
    // 08:40 → 09:20 UTC = 09:40 → 10:20 à Paris (hiver).
    const hours = hourlyMinutes([session("2026-12-01T08:40:00Z", 40)], TZ);
    expect(hours[9]).toBe(20);
    expect(hours[10]).toBe(20);
    expect(hours.reduce((a, b) => a + b, 0)).toBe(40);
  });

  it("ignore les segments de pause Pomodoro dans les heures", () => {
    const s = session("2026-12-01T08:00:00Z", 30);
    s.segments = [
      { kind: "focus", start: "2026-12-01T08:00:00Z", end: "2026-12-01T08:25:00Z", phase: 0 },
      { kind: "break", start: "2026-12-01T08:25:00Z", end: "2026-12-01T08:30:00Z", phase: 1 },
    ];
    expect(hourlyMinutes([s], TZ)[9]).toBe(25);
  });
});

describe("score de productivité", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
  const goalSeconds = 3600;

  it("100 quand l'objectif est atteint chaque jour sans pause", () => {
    const sessions = days.map((d) => session(`${d}T08:00:00Z`, 60));
    const r = productivityScore({ days, daily: dailyTotals(sessions, TZ), goalSeconds, sessions })!;
    expect(r.score).toBe(100);
  });

  it("0 sans aucune session ; null sans jour à compter", () => {
    expect(productivityScore({ days, daily: new Map(), goalSeconds, sessions: [] })!.score).toBe(0);
    expect(productivityScore({ days: [], daily: new Map(), goalSeconds, sessions: [] })).toBeNull();
  });

  it("combine objectif (50 %), régularité (30 %) et qualité (20 %)", () => {
    // 2 jours sur 4, à 50 % de l'objectif, sans pause → objectif 0,25, régularité 0,5, qualité 1.
    const sessions = [session("2026-12-01T08:00:00Z", 30), session("2026-12-02T08:00:00Z", 30)];
    const r = productivityScore({ days, daily: dailyTotals(sessions, TZ), goalSeconds, sessions })!;
    expect(r.goal).toBeCloseTo(0.25);
    expect(r.regularity).toBeCloseTo(0.5);
    expect(r.quality).toBe(1);
    expect(r.score).toBe(Math.round(100 * (0.5 * 0.25 + 0.3 * 0.5 + 0.2 * 1)));
  });

  it("dépasser l'objectif un jour ne compense pas un autre jour", () => {
    const sessions = [session("2026-12-01T08:00:00Z", 240)];
    const r = productivityScore({ days, daily: dailyTotals(sessions, TZ), goalSeconds, sessions })!;
    expect(r.goal).toBeCloseTo(0.25);
  });

  it("sessions manuelles seulement : la qualité est ignorée", () => {
    const sessions = days.map((d) => session(`${d}T08:00:00Z`, 60, { is_manual: true }));
    const r = productivityScore({ days, daily: dailyTotals(sessions, TZ), goalSeconds, sessions })!;
    expect(r.quality).toBeNull();
    expect(r.score).toBe(100);
  });

  it("qualité d'une session selon ses pauses manuelles", () => {
    const pause = (i: number) => ({
      reason: "manual" as const,
      start: `2026-12-01T08:0${i}:00Z`,
      end: `2026-12-01T08:0${i}:30Z`,
    });
    expect(sessionQuality(session("2026-12-01T08:00:00Z", 60, { pauses: [pause(1)] }))).toBe(1); // 1re gratuite
    expect(sessionQuality(session("2026-12-01T08:00:00Z", 60, { pauses: [pause(1), pause(3)] }))).toBeCloseTo(0.8);
    const many = [1, 2, 3, 4, 5, 6, 7].map(pause);
    expect(sessionQuality(session("2026-12-01T08:00:00Z", 60, { pauses: many }))).toBe(0);
    // Pause prévue d'un Pomodoro : pas de pénalité.
    const phaseEnd = { reason: "phase_end" as const, start: "2026-12-01T08:01:00Z", end: "2026-12-01T08:09:00Z" };
    expect(sessionQuality(session("2026-12-01T08:00:00Z", 60, { pauses: [phaseEnd, phaseEnd, phaseEnd] }))).toBe(1);
  });
});

describe("heatmap", () => {
  it("niveaux relatifs à l'objectif", () => {
    expect([0, 1000, 1800, 3600, 5400].map((s) => heatLevel(s, 3600))).toEqual([0, 1, 2, 3, 4]);
  });

  it("colonnes du lundi au dimanche, se terminant aujourd'hui", () => {
    const weeks = heatmapWeeks("2026-12-05", 3); // samedi
    expect(weeks).toHaveLength(3);
    expect(weeks[0][0]).toBe("2026-11-16");
    expect(weeks[2][5]).toBe("2026-12-05");
    expect(weeks[2][6]).toBeNull(); // dimanche à venir
  });
});

describe("export CSV", () => {
  it("échappe les champs et neutralise les formules", () => {
    expect(csvField("simple")).toBe("simple");
    expect(csvField('a;b "c"')).toBe('"a;b ""c"""');
    expect(csvField("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvField(-5)).toBe("-5");
  });

  it("produit l'en-tête et une ligne par session, en heure locale", () => {
    const csv = sessionsToCsv(
      [{ ...session("2026-12-01T08:00:00Z", 45), mode: "pomodoro", coins_earned: 24, note: "Chap. 3; ex 2", break_seconds: 300 }],
      TZ,
    );
    expect(csv.startsWith("﻿date;debut;fin;activite")).toBe(true);
    const line = csv.trim().split("\r\n")[1];
    expect(line).toBe('2026-12-01;09:00;09:45;Maths;pomodoro;45;5;24;non;"Chap. 3; ex 2"');
  });
});
