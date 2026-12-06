// Calcul des statistiques d'une personne sur une période (page Stats, stats d'un ami,
// mode comparatif). Lecture sous RLS : on ne voit les sessions d'un autre que si on en a le droit.
import "server-only";
import { getFinishedSessions } from "@/lib/sessions/stats-queries";
import { addDays, localDateKey, zonedToUtc } from "@/lib/domain/time";
import {
  activityTotals,
  chartSeries,
  dailyTotals,
  dayKeys,
  heatmapWeeks,
  hourlyMinutes,
  periodRange,
  productivityScore,
  sessionsBetween,
  STATS_PERIODS,
  type StatsPeriod,
} from "@/lib/domain/stats";

export const HEATMAP_WEEKS = 53;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Période demandée dans l'adresse (?period=week|month|year&date=AAAA-MM-JJ). */
export function parsePeriod(sp: Record<string, string | string[] | undefined>, today: string) {
  const period: StatsPeriod = STATS_PERIODS.includes(sp.period as StatsPeriod) ? (sp.period as StatsPeriod) : "week";
  const rawDate = typeof sp.date === "string" && DATE_RE.test(sp.date) ? sp.date : today;
  const anchor = rawDate > today ? today : rawDate; // pas de navigation dans le futur
  const range = periodRange(period, anchor);
  return { period, anchor, range, prevRange: periodRange(period, range.prevAnchor), hasNext: range.nextAnchor <= today };
}

export type PeriodView = ReturnType<typeof parsePeriod>;

/** Ce qu'il faut savoir de la personne dont on calcule les stats. */
export type StatsOwner = { id: string; timezone: string; daily_goal_minutes: number; created_at: string };

export async function buildStatsReport(owner: StatsOwner, view: PeriodView, today: string, withHeatmap = true) {
  const tz = owner.timezone;
  const { range, prevRange } = view;

  // Une seule lecture couvrant : période précédente + période (+ heatmap sur 12 mois).
  const heatStart = heatmapWeeks(today, HEATMAP_WEEKS)[0][0]!;
  const fetchFrom = withHeatmap && heatStart < prevRange.start ? heatStart : prevRange.start;
  const fetchTo = addDays(range.end > today ? range.end : today, 1);
  const sessions = await getFinishedSessions(owner.id, zonedToUtc(fetchFrom, "00:00", tz), zonedToUtc(fetchTo, "00:00", tz));

  const daily = dailyTotals(sessions, tz);
  const inPeriod = sessionsBetween(sessions, tz, range.start, range.end);
  const goalSeconds = owner.daily_goal_minutes * 60;

  // Jours « comptables » : déjà écoulés et après l'inscription.
  const signupDay = localDateKey(new Date(owner.created_at), tz);
  const firstDay = range.start > signupDay ? range.start : signupDay;
  const lastDay = range.end < today ? range.end : today;
  const days = dayKeys(firstDay, lastDay);

  const total = inPeriod.reduce((acc, s) => acc + s.focus_seconds, 0);
  const prevTotal = sessionsBetween(sessions, tz, prevRange.start, prevRange.end).reduce((acc, s) => acc + s.focus_seconds, 0);
  const hours = hourlyMinutes(inPeriod, tz);

  return {
    daily,
    goalMinutes: owner.daily_goal_minutes,
    goalSeconds,
    total,
    prevTotal,
    average: days.length ? total / days.length : 0,
    sessionCount: inPeriod.length,
    days: days.length,
    goalDays: days.filter((d) => (daily.get(d) ?? 0) >= goalSeconds).length,
    score: productivityScore({ days, daily, goalSeconds, sessions: inPeriod }),
    series: chartSeries(range, daily),
    activities: activityTotals(inPeriod),
    hours,
    bestHour: hours.some((m) => m > 0) ? hours.indexOf(Math.max(...hours)) : null,
  };
}

export type StatsReport = Awaited<ReturnType<typeof buildStatsReport>>;
