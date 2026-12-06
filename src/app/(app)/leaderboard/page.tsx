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
import { RealtimeRefresh } from "@/components/friends/realtime-refresh";
import { requireProfile } from "@/lib/auth";
import { getLeaderboard } from "@/lib/friends/leaderboard";
import {
  gapToNext,
  LEADERBOARD_PERIODS,
  LEADERBOARD_SCOPES,
  medal,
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

      <Segmented
        label={t("leaderboard.title")}
        items={LEADERBOARD_SCOPES.map((s) => ({ key: s, label: t(`leaderboard.${s}`), href: href(s, period) }))}
        current={scope}
      />
      <Segmented
        label={t("leaderboard.title")}
        items={LEADERBOARD_PERIODS.map((p) => ({ key: p, label: t(`leaderboard.${p}`), href: href(scope, p) }))}
        current={period}
      />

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
        <div className="flex items-start gap-2 rounded-sm border p-3 text-sm text-muted-foreground">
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
                    "flex items-center gap-3 rounded-sm border bg-card p-3 transition-colors hover:bg-muted",
                    isMe && "border-primary bg-primary/10",
                  )}
                >
                  <span className="w-8 text-center text-lg font-bold tabular-nums">
                    {medal(r.rank) ?? <span className="text-sm text-muted-foreground">{r.rank}</span>}
                  </span>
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
                  <span className="font-mono text-sm font-semibold tabular-nums">{formatDuration(r.focus_seconds)}</span>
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

/** Rangée de boutons-liens (un seul actif), comme des onglets. */
function Segmented({
  label,
  items,
  current,
}: {
  label: string;
  items: { key: string; label: string; href: string }[];
  current: string;
}) {
  return (
    <nav aria-label={label} className="flex gap-6 border-b">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          scroll={false}
          aria-current={it.key === current ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 border-transparent pb-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
            it.key === current && "border-primary font-semibold text-foreground",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
