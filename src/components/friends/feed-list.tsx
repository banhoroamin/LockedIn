// Fil d'activité : sessions terminées (les miennes et celles de mes amis).
import Link from "next/link";
import { Newspaper, PenLine, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActivityMark } from "@/components/activities/activity-icon";
import { UserAvatar } from "@/components/profile/user-avatar";
import { ProfileTitle } from "@/components/profile/profile-title";
import { ReactionBar } from "./reaction-bar";
import { summarizeReactions, timeAgo } from "@/lib/domain/friends";
import { formatDuration } from "@/lib/domain/time";
import type { FeedItem } from "@/lib/friends/queries";
import { EmptyState } from "@/components/feedback/empty-state";
import { t } from "@/lib/i18n";

export function FeedList({ items, me, now }: { items: FeedItem[]; me: string; now: number }) {
  if (items.length === 0) {
    return <EmptyState compact icon={Newspaper} title={t("friends.feedEmptyTitle")} text={t("friends.feedEmpty")} />;
  }
  return (
    <ul className="space-y-3">
      {items.map((s) => {
        const mine = s.user.id === me;
        const name = mine ? t("friends.you") : s.user.display_name || `@${s.user.handle}`;
        return (
          <li key={s.id} className="space-y-2 surface p-4" data-testid="feed-item">
            <div className="flex items-start gap-3">
              <Link href={mine ? "/profile" : `/u/${s.user.handle}`} className="shrink-0">
                <UserAvatar name={s.user.display_name || s.user.handle} url={s.user.avatar_url} color={s.user.avatar_color} frame={s.user.avatar_frame} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-semibold">{name}</span>{" "}
                  {!mine && <ProfileTitle title={s.user.title} className="mr-1" />}
                  <span className="text-muted-foreground">· {timeAgo(s.ended_at, now)}</span>
                </p>
                <p className="font-medium">
                  {s.activity && <ActivityMark emoji={s.activity.emoji} color={s.activity.color} className="mr-1.5" />}
                  {t("friends.feedDid", { time: formatDuration(s.focus_seconds), activity: s.activity?.name ?? "?" })}
                </p>
                {s.note && <p className="truncate text-sm text-muted-foreground">{s.note}</p>}
                <div className="mt-1 flex flex-wrap gap-1">
                  {s.is_manual && <Badge variant="outline"><PenLine /> {t("sessions.manualBadge")}</Badge>}
                  {s.mode === "pomodoro" && <Badge variant="secondary"><Repeat /> {t("sessions.pomodoroBadge")}</Badge>}
                  {!s.is_manual && s.manualPauses > 0 && (
                    <Badge variant="outline">{t("friends.feedPauses", { n: s.manualPauses })}</Badge>
                  )}
                </div>
              </div>
            </div>
            <ReactionBar sessionId={s.id} summary={summarizeReactions(s.reactions, me)} canReact={!mine} />
          </li>
        );
      })}
    </ul>
  );
}
