// ─────────────────────────────────────────────────────────────────────────────
// Statistiques (logique pure, sans base de données → testable avec Vitest).
//
// Règles :
//   • Une session est rattachée au JOUR LOCAL de son début (comme l'historique).
//   • Seules les sessions terminées sont comptées (la page filtre en amont).
//   • Les sessions manuelles comptent dans les stats (décision du projet).
//   • Les semaines commencent le lundi.
// ─────────────────────────────────────────────────────────────────────────────
import { countPenalizedPauses, pauseMultiplier, POINTS_RULES } from "./points";
import { addDays, localDateKey, localTime } from "./time";
import type { Pause, Segment } from "./timer";

export type StatsPeriod = "week" | "month" | "year";
export const STATS_PERIODS: StatsPeriod[] = ["week", "month", "year"];

/** Ce dont les stats ont besoin d'une session (sous-ensemble de la ligne SQL). */
export type StatSession = {
  started_at: string;
  ended_at: string | null;
  focus_seconds: number;
  break_seconds?: number;
  is_manual: boolean;
  segments?: Segment[] | null;
  pauses?: Pause[] | null;
  activity?: { id: string; name: string; emoji: string; color: string } | null;
};

// ─── Dates ───────────────────────────────────────────────────────────────────

const keyToUtc = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** Jour de la semaine d'une clé AAAA-MM-JJ : 0 = lundi … 6 = dimanche. */
export function weekdayIndex(key: string): number {
  return (keyToUtc(key).getUTCDay() + 6) % 7;
}

/** Nombre de jours entre deux clés (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((keyToUtc(b).getTime() - keyToUtc(a).getTime()) / 86_400_000);
}

/** Liste des clés de `start` à `end` inclus. */
export function dayKeys(start: string, end: string): string[] {
  const n = daysBetween(start, end);
  return Array.from({ length: Math.max(0, n + 1) }, (_, i) => addDays(start, i));
}

export type PeriodRange = {
  period: StatsPeriod;
  start: string; // premier jour (inclus)
  end: string; // dernier jour (inclus)
  prevAnchor: string; // un jour de la période précédente (pour le bouton ◀)
  nextAnchor: string; // un jour de la période suivante (pour le bouton ▶)
};

/** Bornes de la semaine / du mois / de l'année qui contient le jour `anchor`. */
export function periodRange(period: StatsPeriod, anchor: string): PeriodRange {
  const [y, m] = anchor.split("-").map(Number);
  let start: string;
  let end: string;
  if (period === "week") {
    start = addDays(anchor, -weekdayIndex(anchor));
    end = addDays(start, 6);
  } else if (period === "month") {
    start = `${y}-${String(m).padStart(2, "0")}-01`;
    // Jour 0 du mois suivant = dernier jour du mois.
    end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  } else {
    start = `${y}-01-01`;
    end = `${y}-12-31`;
  }
  return { period, start, end, prevAnchor: addDays(start, -1), nextAnchor: addDays(end, 1) };
}

/** Titre de la période : « 1 – 7 déc. 2026 », « Décembre 2026 », « 2026 ». */
export function periodLabel(range: PeriodRange): string {
  const d = (key: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...opts }).format(keyToUtc(key));
  if (range.period === "year") return range.start.slice(0, 4);
  if (range.period === "month") {
    const s = d(range.start, { month: "long", year: "numeric" });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const sameMonth = range.start.slice(0, 7) === range.end.slice(0, 7);
  const from = sameMonth ? d(range.start, { day: "numeric" }) : d(range.start, { day: "numeric", month: "short" });
  return `${from} – ${d(range.end, { day: "numeric", month: "short", year: "numeric" })}`;
}

// ─── Agrégations ─────────────────────────────────────────────────────────────

// Créer un Intl.DateTimeFormat coûte cher : on en garde un par fuseau.
const hourFormatters = new Map<string, Intl.DateTimeFormat>();
function localHour(ms: number, tz: string): number {
  let f = hourFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" });
    hourFormatters.set(tz, f);
  }
  return Number(f.format(ms)) % 24;
}

/** Temps de focus (secondes) par jour local. */
export function dailyTotals(sessions: StatSession[], tz: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of sessions) {
    const key = localDateKey(new Date(s.started_at), tz);
    map.set(key, (map.get(key) ?? 0) + s.focus_seconds);
  }
  return map;
}

/** Sessions dont le jour local de début est dans [start, end]. */
export function sessionsBetween(sessions: StatSession[], tz: string, start: string, end: string) {
  return sessions.filter((s) => {
    const key = localDateKey(new Date(s.started_at), tz);
    return key >= start && key <= end;
  });
}

export type ChartPoint = { key: string; label: string; minutes: number };

/** Points du graphique : un par jour (semaine, mois) ou un par mois (année). */
export function chartSeries(range: PeriodRange, daily: Map<string, number>): ChartPoint[] {
  if (range.period === "year") {
    const months = Array.from({ length: 12 }, () => 0);
    for (const [key, sec] of daily) {
      if (key >= range.start && key <= range.end) months[Number(key.slice(5, 7)) - 1] += sec;
    }
    const fmt = new Intl.DateTimeFormat("fr-FR", { month: "narrow", timeZone: "UTC" });
    return months.map((sec, i) => ({
      key: `${range.start.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`,
      label: fmt.format(new Date(Date.UTC(2026, i, 1))),
      minutes: Math.round(sec / 60),
    }));
  }
  const weekdays = ["L", "M", "M", "J", "V", "S", "D"];
  return dayKeys(range.start, range.end).map((key) => ({
    key,
    label: range.period === "week" ? weekdays[weekdayIndex(key)] : String(Number(key.slice(8))),
    minutes: Math.round((daily.get(key) ?? 0) / 60),
  }));
}

/** Temps par activité, du plus grand au plus petit. */
export function activityTotals(sessions: StatSession[]) {
  const map = new Map<string, { id: string; name: string; emoji: string; color: string; seconds: number }>();
  for (const s of sessions) {
    const a = s.activity ?? { id: "?", name: "?", emoji: "⏱️", color: "#7c3aed" };
    const cur = map.get(a.id) ?? { ...a, seconds: 0 };
    cur.seconds += s.focus_seconds;
    map.set(a.id, cur);
  }
  return [...map.values()].filter((a) => a.seconds > 0).sort((a, b) => b.seconds - a.seconds);
}

/**
 * Minutes de focus par heure de la journée (0 → 23, heure locale).
 * On découpe chaque segment de focus heure par heure : une session 9:40–10:20
 * compte 20 min à 9 h et 20 min à 10 h.
 */
export function hourlyMinutes(sessions: StatSession[], tz: string): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const s of sessions) {
    const focusSegs = (s.segments ?? []).filter((g) => g.kind === "focus" && g.end);
    // Sans segments (cas improbable) : un seul bloc à partir du début.
    const spans = focusSegs.length
      ? focusSegs.map((g) => [Date.parse(g.start), Date.parse(g.end!)] as const)
      : [[Date.parse(s.started_at), Date.parse(s.started_at) + s.focus_seconds * 1000] as const];
    for (const [from, to] of spans) {
      let t = from;
      while (t < to) {
        // Fin de l'heure en cours (les fuseaux ont des décalages en minutes : on avance par 15 min max).
        const next = Math.min(to, Math.floor(t / 900_000) * 900_000 + 900_000);
        const hour = localHour(t, tz);
        hours[hour] += (next - t) / 60_000;
        t = next;
      }
    }
  }
  return hours.map((m) => Math.round(m));
}

// ─── Score de productivité ───────────────────────────────────────────────────

export const SCORE_WEIGHTS = { goal: 0.5, regularity: 0.3, quality: 0.2 } as const;

export type ProductivityScore = {
  score: number; // 0 → 100
  goal: number; // 0 → 1 : moyenne de (focus du jour / objectif), plafonnée à 1 par jour
  regularity: number; // 0 → 1 : part des jours avec au moins une session
  quality: number | null; // 0 → 1 : peu de pauses manuelles (null si aucune session chronométrée)
  days: number; // nombre de jours pris en compte
};

/** Qualité d'une session chronométrée : 1 sans pause pénalisée, 0 au plancher (75 %). */
export function sessionQuality(s: StatSession): number {
  const durations = (s.pauses ?? [])
    .filter((p) => (p.reason === "manual" || p.reason === "strict") && p.end)
    .map((p) => (Date.parse(p.end!) - Date.parse(p.start)) / 1000);
  const m = pauseMultiplier(countPenalizedPauses(durations));
  return (m - POINTS_RULES.minMultiplier) / (1 - POINTS_RULES.minMultiplier);
}

/**
 * Score sur 100 =
 *   50 % objectif quotidien atteint (en moyenne)
 * + 30 % régularité (jours actifs / jours)
 * + 20 % qualité (sessions sans pauses manuelles)
 * `days` = jours de la période déjà écoulés (on ne compte ni le futur ni les jours
 * avant l'inscription). Sans session chronométrée, la qualité est ignorée et les
 * deux autres critères sont remis à l'échelle.
 */
export function productivityScore(params: {
  days: string[];
  daily: Map<string, number>;
  goalSeconds: number;
  sessions: StatSession[];
}): ProductivityScore | null {
  const { days, daily, goalSeconds, sessions } = params;
  if (days.length === 0 || goalSeconds <= 0) return null;

  const goal = days.reduce((acc, d) => acc + Math.min(1, (daily.get(d) ?? 0) / goalSeconds), 0) / days.length;
  const regularity = days.filter((d) => (daily.get(d) ?? 0) > 0).length / days.length;

  // Qualité : moyenne pondérée par la durée de focus, sessions chronométrées uniquement.
  const timed = sessions.filter((s) => !s.is_manual && s.focus_seconds > 0);
  const weight = timed.reduce((acc, s) => acc + s.focus_seconds, 0);
  const quality = weight > 0 ? timed.reduce((acc, s) => acc + sessionQuality(s) * s.focus_seconds, 0) / weight : null;

  const W = SCORE_WEIGHTS;
  const raw =
    quality === null
      ? (W.goal * goal + W.regularity * regularity) / (W.goal + W.regularity)
      : W.goal * goal + W.regularity * regularity + W.quality * quality;
  return { score: Math.round(raw * 100), goal, regularity, quality, days: days.length };
}

// ─── Heatmap ─────────────────────────────────────────────────────────────────

/**
 * Intensité d'une case (0 → 4), relative à l'objectif quotidien :
 * 0 = rien · 1 = moins de la moitié · 2 = au moins la moitié · 3 = objectif atteint · 4 = 150 % et plus.
 */
export function heatLevel(seconds: number, goalSeconds: number): 0 | 1 | 2 | 3 | 4 {
  if (seconds <= 0) return 0;
  const r = seconds / goalSeconds;
  if (r >= 1.5) return 4;
  if (r >= 1) return 3;
  if (r >= 0.5) return 2;
  return 1;
}

/**
 * Colonnes de la heatmap (une colonne = une semaine, lundi en haut), qui se terminent
 * par la semaine de `today`. Les jours après `today` valent null (cases vides).
 */
export function heatmapWeeks(today: string, weeks: number): (string | null)[][] {
  const lastMonday = addDays(today, -weekdayIndex(today));
  const firstMonday = addDays(lastMonday, -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const key = addDays(firstMonday, w * 7 + d);
      return key <= today ? key : null;
    }),
  );
}

// ─── Export CSV ──────────────────────────────────────────────────────────────

export type CsvSession = StatSession & { mode: string; coins_earned: number; note: string };

/**
 * Un champ CSV sûr : entre guillemets si besoin, et préfixé d'une apostrophe s'il
 * commence par = + - @ (sinon Excel pourrait l'exécuter comme une formule).
 */
export function csvField(value: string | number): string {
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Fichier CSV des sessions (séparateur « ; » et BOM UTF-8 : s'ouvre correctement
 * dans Excel en français, Numbers et Google Sheets).
 */
export function sessionsToCsv(sessions: CsvSession[], tz: string): string {
  const header = [
    "date",
    "debut",
    "fin",
    "activite",
    "mode",
    "focus_minutes",
    "pause_minutes",
    "pieces",
    "ajoutee_manuellement",
    "note",
  ];
  const rows = sessions.map((s) => {
    const start = new Date(s.started_at);
    return [
      localDateKey(start, tz),
      localTime(start, tz),
      s.ended_at ? localTime(new Date(s.ended_at), tz) : "",
      s.activity?.name ?? "",
      s.mode,
      Math.round(s.focus_seconds / 60),
      Math.round((s.break_seconds ?? 0) / 60),
      s.coins_earned,
      s.is_manual ? "oui" : "non",
      s.note,
    ]
      .map(csvField)
      .join(";");
  });
  return "﻿" + [header.join(";"), ...rows].join("\r\n") + "\r\n";
}
