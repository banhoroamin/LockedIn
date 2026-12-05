// Statistiques personnelles : période (semaine / mois / année), graphique, score,
// répartition par activité, heures de focus, heatmap sur 12 mois et export CSV.
// Tout est calculé ici côté serveur (fonctions pures de src/lib/domain/stats.ts) ;
// seul le graphique en barres s'exécute dans le navigateur.
import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ShareButton } from "@/components/share/share-button";
import { ProgressRing } from "@/components/timer/progress-ring";
import { FocusBarChart } from "@/components/stats/focus-bar-chart";
import { Heatmap } from "@/components/stats/heatmap";
import { requireProfile } from "@/lib/auth";
import { getFinishedSessions } from "@/lib/sessions/stats-queries";
import { addDays, currentDate, formatDuration, localDateKey, zonedToUtc } from "@/lib/domain/time";
import {
  activityTotals,
  chartSeries,
  dailyTotals,
  dayKeys,
  heatmapWeeks,
  hourlyMinutes,
  periodLabel,
  periodRange,
  productivityScore,
  sessionsBetween,
  STATS_PERIODS,
  type StatsPeriod,
} from "@/lib/domain/stats";
import { EmptyState } from "@/components/feedback/empty-state";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: t("stats.title") };

const HEATMAP_WEEKS = 53;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  const profile = await requireProfile();
  const tz = profile.timezone;
  const sp = await searchParams;

  // ── Période affichée (?period=week|month|year&date=AAAA-MM-JJ) ──
  const today = localDateKey(currentDate(), tz);
  const period: StatsPeriod = STATS_PERIODS.includes(sp.period as StatsPeriod)
    ? (sp.period as StatsPeriod)
    : "week";
  const rawDate = typeof sp.date === "string" && DATE_RE.test(sp.date) ? sp.date : today;
  const anchor = rawDate > today ? today : rawDate; // pas de navigation dans le futur
  const range = periodRange(period, anchor);
  const prevRange = periodRange(period, range.prevAnchor);
  const hasNext = range.nextAnchor <= today;

  // ── Une seule lecture couvrant : période précédente + période + heatmap ──
  const heatStart = heatmapWeeks(today, HEATMAP_WEEKS)[0][0]!;
  const fetchFrom = prevRange.start < heatStart ? prevRange.start : heatStart;
  const fetchTo = addDays(range.end > today ? range.end : today, 1);
  const sessions = await getFinishedSessions(
    profile.id,
    zonedToUtc(fetchFrom, "00:00", tz),
    zonedToUtc(fetchTo, "00:00", tz),
  );

  const daily = dailyTotals(sessions, tz);
  const inPeriod = sessionsBetween(sessions, tz, range.start, range.end);
  const goalSeconds = profile.daily_goal_minutes * 60;

  // Jours « comptables » : déjà écoulés et après l'inscription.
  const signupDay = localDateKey(new Date(profile.created_at), tz);
  const firstDay = range.start > signupDay ? range.start : signupDay;
  const lastDay = range.end < today ? range.end : today;
  const days = dayKeys(firstDay, lastDay);

  const total = inPeriod.reduce((acc, s) => acc + s.focus_seconds, 0);
  const prevTotal = sessionsBetween(sessions, tz, prevRange.start, prevRange.end).reduce(
    (acc, s) => acc + s.focus_seconds,
    0,
  );
  const goalDays = days.filter((d) => (daily.get(d) ?? 0) >= goalSeconds).length;
  const score = productivityScore({ days, daily, goalSeconds, sessions: inPeriod });

  const series = chartSeries(range, daily);
  const activities = activityTotals(inPeriod);
  const hours = hourlyMinutes(inPeriod, tz);
  const bestHour = hours.some((m) => m > 0) ? hours.indexOf(Math.max(...hours)) : null;

  const href = (p: StatsPeriod, date: string) => `/stats?period=${p}&date=${date}`;

  return (
    <div className="space-y-5">
      <PageHeader title={t("stats.title")} action={<ShareButton />} />

      {/* Choix de la période */}
      <nav aria-label={t("stats.title")} className="flex gap-6 border-b">
        {STATS_PERIODS.map((p) => (
          <Link
            key={p}
            href={href(p, anchor)}
            aria-current={p === period ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 border-transparent pb-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
              p === period && "border-primary font-semibold text-foreground",
            )}
          >
            {t(`stats.${p}`)}
          </Link>
        ))}
      </nav>

      <div className="flex items-center justify-between">
        <Button asChild variant="ghost" size="icon" aria-label={t("stats.previous")}>
          <Link href={href(period, range.prevAnchor)}>
            <ChevronLeft />
          </Link>
        </Button>
        <h2 className="label-caps">{periodLabel(range)}</h2>
        {hasNext ? (
          <Button asChild variant="ghost" size="icon" aria-label={t("stats.next")}>
            <Link href={href(period, range.nextAnchor)}>
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <span className="size-8" />
        )}
      </div>

      {/* Chiffres clés */}
      <div className="grid grid-cols-2 gap-3">
        <Kpi label={t("stats.total")} value={formatDuration(total)} hint={t("stats.previousTotal", { time: formatDuration(prevTotal) })} />
        <Kpi label={t("stats.dailyAverage")} value={formatDuration(days.length ? total / days.length : 0)} />
        <Kpi label={t("stats.sessions")} value={String(inPeriod.length)} />
        <Kpi label={t("stats.goalDays")} value={t("stats.goalDaysValue", { n: goalDays, total: days.length })} />
      </div>

      {/* Graphique */}
      <Card>
        <CardHeader>
          <CardTitle>{t("stats.chartTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <FocusBarChart
            data={series}
            goalMinutes={period === "year" ? undefined : profile.daily_goal_minutes}
            ariaLabel={t("stats.chartAria", { total: formatDuration(total) })}
          />
          {period !== "year" && (
            <p className="text-xs text-muted-foreground">{t("stats.goalLine", { n: profile.daily_goal_minutes })}</p>
          )}
          {total === 0 && <EmptyState compact icon={BarChart3} title={t("stats.emptyTitle")} text={t("stats.empty")} />}
        </CardContent>
      </Card>

      {/* Score de productivité */}
      {score && (
        <Card>
          <CardHeader>
            <CardTitle>{t("stats.score")}</CardTitle>
            <p className="text-xs text-muted-foreground">{t("stats.scoreHelp")}</p>
          </CardHeader>
          <CardContent className="flex items-center gap-5">
            <ProgressRing progress={score.score / 100} size={104} stroke={9}>
              <span className="font-serif text-4xl font-light tabular-nums" data-testid="productivity-score">
                {score.score}
              </span>
            </ProgressRing>
            <dl className="flex-1 space-y-2 text-sm">
              <ScorePart label={t("stats.scoreGoal")} value={score.goal} />
              <ScorePart label={t("stats.scoreRegularity")} value={score.regularity} />
              <ScorePart label={t("stats.scoreQuality")} value={score.quality} />
            </dl>
          </CardContent>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t("stats.scoreExplain")}</p>
          </CardContent>
        </Card>
      )}

      {/* Répartition par activité */}
      {activities.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("stats.activities")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {activities.map((a) => {
                const pct = Math.round((a.seconds / total) * 100);
                return (
                  <li key={a.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate">
                        {a.emoji} {a.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {formatDuration(a.seconds)} · {pct} %
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: a.color }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Heures de la journée */}
      {bestHour !== null && (
        <Card>
          <CardHeader>
            <CardTitle>{t("stats.hours")}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {t("stats.bestHour", { from: bestHour, to: (bestHour + 1) % 24 })}
            </p>
          </CardHeader>
          <CardContent>
            <FocusBarChart
              height={120}
              ariaLabel={t("stats.hoursAria")}
              data={hours.map((minutes, h) => ({
                key: String(h),
                label: `${h}h`,
                title: `${h} h – ${(h + 1) % 24} h`,
                minutes,
              }))}
            />
          </CardContent>
        </Card>
      )}

      {/* Heatmap 12 mois */}
      <Card>
        <CardHeader>
          <CardTitle>{t("stats.heatmap")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Heatmap today={today} daily={daily} goalSeconds={goalSeconds} weeks={HEATMAP_WEEKS} />
        </CardContent>
      </Card>

      {/* Export CSV : un simple lien, le serveur renvoie un fichier à télécharger */}
      <div className="space-y-1 text-center">
        <Button asChild variant="outline">
          <a href="/stats/export" download>
            <Download /> {t("stats.export")}
          </a>
        </Button>
        <p className="text-xs text-muted-foreground">{t("stats.exportHelp")}</p>
      </div>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-t border-foreground/80 pt-2">
      <p className="font-serif text-3xl tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ScorePart({ label, value }: { label: string; value: number | null }) {
  const pct = value === null ? null : Math.round(value * 100);
  return (
    // dt et dd doivent être des enfants directs du <div> (règle HTML des listes de définitions)
    <div className="flex flex-wrap justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{pct === null ? t("stats.scoreNone") : `${pct} %`}</dd>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct ?? 0}%` }} />
      </div>
    </div>
  );
}
