// Profil d'un autre membre : carte, bouton d'amitié et, si j'ai le droit de le voir
// (ami ou profil public), son statut en direct, ses totaux et ses sessions récentes.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeftRight, ChartColumn, ChevronLeft, Lock, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { UserAvatar } from "@/components/profile/user-avatar";
import { ProfileTitle } from "@/components/profile/profile-title";
import { FeedList } from "@/components/friends/feed-list";
import { FriendActions } from "@/components/friends/friend-actions";
import { LiveFriends } from "@/components/friends/live-friends";
import { RealtimeRefresh } from "@/components/friends/realtime-refresh";
import { ProgressCard } from "@/components/progression/progress-card";
import { BadgeGrid } from "@/components/progression/badge-grid";
import { requireProfile } from "@/lib/auth";
import { getProgress } from "@/lib/progression/server";
import { createClient } from "@/lib/supabase/server";
import { getFeed, getFriendshipWith, getLiveSessions, getUserCardByHandle } from "@/lib/friends/queries";
import { getFinishedSessions } from "@/lib/sessions/stats-queries";
import { relationOf } from "@/lib/domain/friends";
import { normalizeHandle } from "@/lib/domain/profile";
import { dailyTotals, periodRange } from "@/lib/domain/stats";
import { addDays, currentDate, formatDuration, localDateKey, zonedToUtc } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/u/[handle]">): Promise<Metadata> {
  const { handle } = await params;
  return { title: `@${normalizeHandle(decodeURIComponent(handle))}` };
}

export default async function UserPage({ params }: PageProps<"/u/[handle]">) {
  const me = await requireProfile();
  const handle = normalizeHandle(decodeURIComponent((await params).handle));
  const card = await getUserCardByHandle(handle);
  if (!card || (card.is_demo && me.role !== "admin")) notFound();
  if (card.id === me.id) redirect("/profile");

  // Profil complet : lisible seulement si la RLS m'y autorise (ami, public, admin).
  const supabase = await createClient();
  const [{ data: full }, link] = await Promise.all([
    supabase.from("profiles").select("bio, timezone, daily_goal_minutes").eq("id", card.id).maybeSingle(),
    getFriendshipWith(me.id, card.id),
  ]);
  const relation = relationOf(link, me.id);
  const name = card.display_name || `@${card.handle}`;
  const now = currentDate().getTime();

  let details: React.ReactNode = (
    <Card>
      <CardContent className="flex items-center gap-3 py-6 text-sm text-muted-foreground">
        <Lock className="size-5 shrink-0" /> {t("friends.profilePrivate")}
      </CardContent>
    </Card>
  );

  if (full) {
    const tz = full.timezone;
    const today = localDateKey(new Date(now), tz);
    const week = periodRange("week", today);
    const [live, recent, weekSessions, progress] = await Promise.all([
      getLiveSessions([card.id]),
      getFeed([card.id], 10),
      getFinishedSessions(card.id, zonedToUtc(week.start, "00:00", tz), zonedToUtc(addDays(week.end, 1), "00:00", tz)),
      getProgress({ id: card.id, timezone: tz, daily_goal_minutes: full.daily_goal_minutes }, me.id, new Date(now)),
    ]);
    const daily = dailyTotals(weekSessions, tz);
    const weekTotal = weekSessions.reduce((acc, s) => acc + s.focus_seconds, 0);

    details = (
      <div className="space-y-6">
        {live.length > 0 && (
          <section className="space-y-2">
            <h2 className="label-caps">{t("friends.liveNow")}</h2>
            <LiveFriends sessions={live} serverNow={now} />
          </section>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-sm border bg-card p-3">
            <p className="text-xs text-muted-foreground">{t("friends.todayTotal")}</p>
            <p className="text-xl font-semibold tabular-nums">{formatDuration(daily.get(today) ?? 0)}</p>
          </div>
          <div className="rounded-sm border bg-card p-3">
            <p className="text-xs text-muted-foreground">{t("friends.weekTotal")}</p>
            <p className="text-xl font-semibold tabular-nums">{formatDuration(weekTotal)}</p>
          </div>
        </div>
        <ProgressCard progress={progress} />
        <BadgeGrid owned={progress.badges} stats={progress.badgeStats} />
        <section className="space-y-2">
          <h2 className="label-caps">{t("friends.recent")}</h2>
          <FeedList items={recent} me={me.id} now={now} />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RealtimeRefresh />
      <Link href="/friends" className="-ml-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> {t("common.back")}
      </Link>
      <section className="flex flex-col items-center gap-3 text-center">
        <UserAvatar name={card.display_name || card.handle} url={card.avatar_url} color={card.avatar_color} frame={card.avatar_frame} className="size-20 text-xl" />
        <div>
          <h1 className="title-serif">{name}</h1>
          <p className="text-muted-foreground">@{card.handle}</p>
          <ProfileTitle title={card.title} className="text-sm" />
        </div>
        {full?.bio && <p className="max-w-xs text-sm">{full.bio}</p>}
        {full && (
          <Badge variant="secondary">
            <Target /> {t("profile.goalPerDay", { n: full.daily_goal_minutes })}
          </Badge>
        )}
        <FriendActions userId={card.id} name={name} relation={relation} friendshipId={link?.id} />
        {full && (
          // Stats détaillées et mode comparatif (seulement si je peux voir ce profil).
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline">
              <Link href={`/u/${card.handle}/stats`}>
                <ChartColumn /> {t("stats.seeStats")}
              </Link>
            </Button>
            <Button asChild variant="accent">
              <Link href={`/u/${card.handle}/stats?view=compare`}>
                <ArrowLeftRight /> {t("stats.compare")}
              </Link>
            </Button>
          </div>
        )}
      </section>
      {details}
    </div>
  );
}
