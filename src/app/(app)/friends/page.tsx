// Amis : qui est en session en ce moment (temps réel) + fil d'activité avec réactions.
import type { Metadata } from "next";
import Link from "next/link";
import { Trophy, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { FeedList } from "@/components/friends/feed-list";
import { LiveFriends } from "@/components/friends/live-friends";
import { RealtimeRefresh } from "@/components/friends/realtime-refresh";
import { requireProfile } from "@/lib/auth";
import { countIncomingRequests, getFeed, getFriendIds, getLiveSessions } from "@/lib/friends/queries";
import { currentDate } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("friends.title") };

export default async function FriendsPage() {
  const profile = await requireProfile();
  const friendIds = await getFriendIds(profile.id);
  const [live, feed, incoming] = await Promise.all([
    getLiveSessions(friendIds),
    getFeed([profile.id, ...friendIds]),
    countIncomingRequests(profile.id),
  ]);
  const now = currentDate().getTime();

  return (
    <div className="space-y-6">
      <RealtimeRefresh />
      <PageHeader
        title={t("friends.title")}
        action={
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/leaderboard">
                <Trophy /> {t("leaderboard.open")}
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/friends/manage">
                <Users /> {t("friends.manage")}
                {incoming > 0 && (
                  <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                    {incoming}
                  </span>
                )}
              </Link>
            </Button>
          </div>
        }
      />

      {friendIds.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <Users className="size-8 text-muted-foreground" />
            <div>
              <p className="font-semibold">{t("friends.noFriendsTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("friends.noFriendsBody")}</p>
            </div>
            <Button asChild>
              <Link href="/friends/manage">
                <UserPlus /> {t("friends.addFriends")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
            {t("friends.liveNow")}
          </h2>
          <LiveFriends sessions={live} serverNow={now} />
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">{t("friends.feed")}</h2>
        <FeedList items={feed} me={profile.id} now={now} />
      </section>
    </div>
  );
}
