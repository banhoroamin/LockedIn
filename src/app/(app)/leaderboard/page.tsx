// Classement : moi + mes amis, ou tous les profils publics ; par jour, semaine, mois ou depuis toujours.
// Se met à jour en direct quand quelqu'un termine une session (Supabase Realtime).
import type { Metadata } from "next";
import Link from "next/link";
import { Info, Lock, Trophy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { UserAvatar } from "@/components/profile/user-avatar";
import { ProfileTitle } from "@/components/profile/profile-title";
import { RankMark } from "@/components/friends/rank-mark";
import { SegmentedNav } from "@/components/layout/segmented";
import { RealtimeRefresh } from "@/components/friends/realtime-refresh";
import { requireProfile } from "@/lib/auth";
import { getLeaderboard } from "@/lib/friends/leaderboard";
import {
  gapToNext,
  LEADERBOARD_PERIODS,
  LEADERBOARD_SCOPES,
  ordinalSuffix,
  type LeaderboardPeriod,
  type LeaderboardScope,
} from "@/lib/domain/leaderboard";
import { currentDate, formatDuration } from "@/lib/domain/time";
import { EmptyState } from "@/components/feedback/empty-state";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: t("leaderboard.title") };

export default async function LeaderboardPage({ searchParams }: PageProps<"/leaderboard">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const scope: LeaderboardScope = LEADERBOARD_SCOPES.includes(sp.scope as LeaderboardScope)
    ? (sp.scope as LeaderboardScope)
    : "friends";
  const period: LeaderboardPeriod = LEADERBOARD_PERIODS.includes(sp.period as LeaderboardPeriod)
    ? (sp.period as LeaderboardPeriod)
    : "week";

  const rows = await getLeaderboard(scope, period, profile, currentDate());
  const mine = rows.find((r) => r.user_id === profile.id);
  const gap = gapToNext(rows, profile.id);
  const anyTime = rows.some((r) => r.focus_seconds > 0);
  const href = (s: LeaderboardScope, p: LeaderboardPeriod) => `/leaderboard?scope=${s}&period=${p}`;

  return (
    <div className="space-y-5">
      <RealtimeRefresh />
      <PageHeader title={t("leaderboard.title")} backHref="/friends" />

      <div className="space-y-3">
        <SegmentedNav
          label={t("leaderboard.title")}
          items={LEADERBOARD_SCOPES.map((s) => ({ key: s, label: t(`leaderboard.${s}`), href: href(s, period), active: s === scope }))}
        />
        <SegmentedNav
          label={t("leaderboard.period")}
          items={LEADERBOARD_PERIODS.map((p) => ({ key: p, label: t(`leaderboard.${p}`), href: href(scope, p), active: p === period }))}
        />
      </div>

      {/* Ma position */}
      {mine && anyTime && (
        <Card>
          <CardContent className="flex items-center gap-3">
            <Trophy className="size-6 shrink-0 text-coin" />
            <div className="text-sm">
              <p className="font-semibold" data-testid="my-rank">
                {mine.rank === 1
                  ? t("leaderboard.first")
                  : t("leaderboard.myRank", { rank: mine.rank, suffix: ordinalSuffix(mine.rank), total: rows.length })}
              </p>
              {gap && (
                <p className="text-muted-foreground">
                  {t("leaderboard.gap", {
                    time: formatDuration(gap.seconds),
                    name: gap.who.display_name || `@${gap.who.handle}`,
                  })}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {scope === "global" && profile.visibility !== "public" && (
        <div className="flex items-start gap-2 rounded-[1.25rem] border p-3 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>
            {t("leaderboard.privateNote")}{" "}
            <Link href="/settings" className="font-medium text-foreground underline">
              {t("leaderboard.privateAction")}
            </Link>
          </p>
        </div>
      )}

      {scope === "friends" && rows.length <= 1 ? (
        <EmptyState
          bare
          icon={Trophy}
          title={t("leaderboard.noFriendsTitle")}
          text={t("leaderboard.noFriends")}
          action={
            <Button asChild>
              <Link href="/friends/manage">
                <UserPlus /> {t("friends.addFriends")}
              </Link>
            </Button>
          }
        />
      ) : !anyTime ? (
        <EmptyState bare compact icon={Trophy} title={t("leaderboard.nobodyYet")} />
      ) : (
        <ol className="space-y-2" aria-label={t("leaderboard.title")}>
          {rows.map((r) => {
            const isMe = r.user_id === profile.id;
            return (
              <li key={r.user_id} data-testid="leaderboard-row">
                <Link
                  href={isMe ? "/profile" : `/u/${r.handle}`}
                  className={cn(
                    "flex items-center gap-3 surface p-3 transition-colors hover:bg-muted",
                    isMe && "border-primary bg-primary/10",
                  )}
                >
                  <RankMark rank={r.rank} />
                  <UserAvatar name={r.display_name || r.handle} url={r.avatar_url} color={r.avatar_color} frame={r.avatar_frame} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {r.display_name || `@${r.handle}`}
                      {isMe && <span className="text-muted-foreground"> ({t("leaderboard.you")})</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      <ProfileTitle title={r.title} className="mr-1.5" />
                      {t("leaderboard.sessions", { n: r.sessions })}
                    </p>
                  </div>
                  <span className="font-serif text-lg tabular-nums">{formatDuration(r.focus_seconds)}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" /> {t("leaderboard.rules")}
      </p>
    </div>
  );
}
