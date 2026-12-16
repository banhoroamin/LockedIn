// Mode comparatif : mes chiffres face à ceux d'un ami, sur la même période.
// Chaque ligne met en avant celui qui mène ; une barre partagée montre l'écart.
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityMark } from "@/components/activities/activity-icon";
import { UserAvatar } from "@/components/profile/user-avatar";
import { CompareBarChart } from "@/components/stats/compare-bar-chart";
import { dayWins, leaderOf, shareOf, type Leader } from "@/lib/domain/compare";
import { formatDuration } from "@/lib/domain/time";
import type { StatsReport } from "@/lib/stats/report";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type ComparePerson = {
  name: string;
  /** Nom complet, pour les initiales de l'avatar. */
  fullName: string;
  avatarUrl: string | null;
  frame: string | null;
  report: StatsReport;
  streak: number;
};

type Line = { label: string; me: number | null; friend: number | null; meText: string; friendText: string };

export function CompareView({ me, friend }: { me: ComparePerson; friend: ComparePerson }) {
  const a = me.report;
  const b = friend.report;
  const meLabel = t("stats.you");
  const lead = leaderOf(a.total, b.total);
  const points = a.series.map((p, i) => ({ key: p.key, label: p.label, me: p.minutes, friend: b.series[i]?.minutes ?? 0 }));
  const wins = dayWins(points);
  const ratio = (r: StatsReport) => (r.days ? r.goalDays / r.days : null);

  const lines: Line[] = [
    { label: t("stats.total"), me: a.total, friend: b.total, meText: formatDuration(a.total), friendText: formatDuration(b.total) },
    {
      label: t("stats.dailyAverage"),
      me: a.average,
      friend: b.average,
      meText: formatDuration(a.average),
      friendText: formatDuration(b.average),
    },
    { label: t("stats.sessions"), me: a.sessionCount, friend: b.sessionCount, meText: String(a.sessionCount), friendText: String(b.sessionCount) },
    {
      label: t("stats.goalDays"),
      me: ratio(a),
      friend: ratio(b),
      meText: t("stats.goalDaysValue", { n: a.goalDays, total: a.days }),
      friendText: t("stats.goalDaysValue", { n: b.goalDays, total: b.days }),
    },
    {
      label: t("stats.score"),
      me: a.score?.score ?? null,
      friend: b.score?.score ?? null,
      meText: a.score ? String(a.score.score) : t("stats.scoreNone"),
      friendText: b.score ? String(b.score.score) : t("stats.scoreNone"),
    },
    {
      label: t("stats.streak"),
      me: me.streak,
      friend: friend.streak,
      meText: t("stats.streakValue", { n: me.streak }),
      friendText: t("stats.streakValue", { n: friend.streak }),
    },
  ];

  const hour = (h: number | null) => (h === null ? t("stats.scoreNone") : `${h} h – ${(h + 1) % 24} h`);
  const topActivity = (r: StatsReport) => {
    const top = r.activities[0];
    if (!top) return t("stats.scoreNone");
    return (
      <>
        <ActivityMark emoji={top.emoji} color={top.color} className="mr-1" />
        {top.name}
      </>
    );
  };

  return (
    <div className="space-y-5" data-testid="compare-view">
      {/* Face-à-face */}
      <Card className="bg-soft/40">
        <CardContent className="space-y-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <Side person={me} label={meLabel} total={a.total} leading={lead === "me"} />
            <span className="font-serif text-lg text-muted-foreground italic">vs</span>
            <Side person={friend} label={friend.name} total={b.total} leading={lead === "friend"} />
          </div>
          <p className="text-center text-sm font-medium" data-testid="compare-summary">
            {a.total === 0 && b.total === 0
              ? t("stats.compareEmpty")
              : lead === "me"
                ? t("stats.compareLeadMe", { time: formatDuration(a.total - b.total) })
                : lead === "friend"
                  ? t("stats.compareLeadFriend", { name: friend.name, time: formatDuration(b.total - a.total) })
                  : t("stats.compareTie")}
          </p>
          {wins.me + wins.friend + wins.tie > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              {t("stats.compareDays", { me: wins.me, name: friend.name, friend: wins.friend })}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Graphique */}
      <Card>
        <CardHeader>
          <CardTitle>{t("stats.chartTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CompareBarChart
            data={points}
            meLabel={meLabel}
            friendLabel={friend.name}
            ariaLabel={t("stats.compareChartAria", { me: formatDuration(a.total), name: friend.name, friend: formatDuration(b.total) })}
          />
        </CardContent>
      </Card>

      {/* Chiffres ligne par ligne */}
      <Card>
        <CardHeader>
          <CardTitle>{t("stats.compareFigures")}</CardTitle>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{meLabel}</span>
            <span>{friend.name}</span>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="space-y-4" data-testid="compare-lines">
            {lines.map((l) => (
              <CompareLine key={l.label} line={l} leader={leaderOf(l.me, l.friend)} share={shareOf(l.me, l.friend)} />
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">{t("stats.compareGoalHint")}</p>
        </CardContent>
      </Card>

      {/* Habitudes (pas de gagnant) */}
      <Card>
        <CardContent>
          <div className="space-y-3 text-sm">
            <Habit label={t("stats.compareBestHour")} me={hour(a.bestHour)} friend={hour(b.bestHour)} />
            <Habit label={t("stats.compareActivities")} me={topActivity(a)} friend={topActivity(b)} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Side({ person, label, total, leading }: { person: ComparePerson; label: string; total: number; leading: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <UserAvatar name={person.fullName} url={person.avatarUrl} frame={person.frame} className="size-12" />
      <span className="max-w-full truncate text-sm font-medium">{label}</span>
      <span className={cn("font-serif text-2xl tabular-nums", leading && "text-primary")}>{formatDuration(total)}</span>
    </div>
  );
}

function CompareLine({ line, leader, share }: { line: Line; leader: Leader | null; share: number }) {
  const ahead = <span className="sr-only"> ({t("stats.compareAhead")})</span>;
  return (
    <li className="space-y-1.5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2">
        <span className={cn("font-serif text-xl tabular-nums", leader === "me" && "font-semibold text-primary")}>
          {line.meText}
          {leader === "me" && ahead}
        </span>
        <span className="text-center text-xs text-muted-foreground">{line.label}</span>
        <span className={cn("text-right font-serif text-xl tabular-nums", leader === "friend" && "font-semibold text-primary")}>
          {line.friendText}
          {leader === "friend" && ahead}
        </span>
      </div>
      {/* Barre partagée : ma part à gauche, la sienne à droite */}
      <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        <span className="rounded-l-full bg-primary" style={{ width: `${share * 100}%` }} />
        <span className="flex-1 rounded-r-full bg-muted-foreground" />
      </div>
    </li>
  );
}

function Habit({ label, me, friend }: { label: string; me: React.ReactNode; friend: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2">
      <span className="truncate">{me}</span>
      <span className="text-center text-xs text-muted-foreground">{label}</span>
      <span className="truncate text-right">{friend}</span>
    </div>
  );
}
