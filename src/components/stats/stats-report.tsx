// Affichage des statistiques d'une période (partagé entre « mes stats » et « les stats d'un ami »).
// Les chiffres sont calculés par buildStatsReport (src/lib/stats/report.ts).
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressRing } from "@/components/timer/progress-ring";
import { FocusBarChart } from "@/components/stats/focus-bar-chart";
import { Heatmap } from "@/components/stats/heatmap";
import { formatDuration } from "@/lib/domain/time";
import { periodLabel, STATS_PERIODS, type StatsPeriod } from "@/lib/domain/stats";
import { HEATMAP_WEEKS, type PeriodView, type StatsReport } from "@/lib/stats/report";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Onglets Semaine / Mois / Année + flèches période précédente / suivante. */
export function PeriodNav({ view, href }: { view: PeriodView; href: (p: StatsPeriod, date: string) => string }) {
  const { period, anchor, range, hasNext } = view;
  return (
    <>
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
    </>
  );
}

/** Chiffres clés, graphique, score, activités, heures et heatmap. `mine` : textes à la 2e personne. */
export function StatsReportView({ report, view, today, mine }: { report: StatsReport; view: PeriodView; today: string; mine: boolean }) {
  const { total, score, activities, bestHour, hours } = report;
  const period = view.period;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Kpi label={t("stats.total")} value={formatDuration(total)} hint={t("stats.previousTotal", { time: formatDuration(report.prevTotal) })} />
        <Kpi label={t("stats.dailyAverage")} value={formatDuration(report.average)} />
        <Kpi label={t("stats.sessions")} value={String(report.sessionCount)} />
        <Kpi label={t("stats.goalDays")} value={t("stats.goalDaysValue", { n: report.goalDays, total: report.days })} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("stats.chartTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <FocusBarChart
            data={report.series}
            goalMinutes={period === "year" ? undefined : report.goalMinutes}
            ariaLabel={t("stats.chartAria", { total: formatDuration(total) })}
          />
          {period !== "year" && (
            <p className="text-xs text-muted-foreground">
              {t(mine ? "stats.goalLine" : "stats.goalLineOther", { n: report.goalMinutes })}
            </p>
          )}
          {total === 0 && <p className="text-center text-sm text-muted-foreground">{t("stats.empty")}</p>}
        </CardContent>
      </Card>

      {score && (
        <Card>
          <CardHeader>
            <CardTitle>{t("stats.score")}</CardTitle>
            <p className="text-xs text-muted-foreground">{t("stats.scoreHelp")}</p>
          </CardHeader>
          <CardContent className="flex items-center gap-5">
            <ProgressRing progress={score.score / 100} size={104} stroke={3}>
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

      {bestHour !== null && (
        <Card>
          <CardHeader>
            <CardTitle>{t(mine ? "stats.hours" : "stats.hoursOther")}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {t(mine ? "stats.bestHour" : "stats.bestHourOther", { from: bestHour, to: (bestHour + 1) % 24 })}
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

      <Card>
        <CardHeader>
          <CardTitle>{t("stats.heatmap")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Heatmap today={today} daily={report.daily} goalSeconds={report.goalSeconds} weeks={HEATMAP_WEEKS} />
        </CardContent>
      </Card>
    </>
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
