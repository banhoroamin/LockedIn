"use client";

// « En ce moment » : les amis en session, avec un chrono qui avance chaque seconde.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ActivityMark } from "@/components/activities/activity-icon";
import { UserAvatar } from "@/components/profile/user-avatar";
import { EncourageButton } from "./encourage-button";
import { liveFocusSeconds, liveStatus } from "@/lib/domain/friends";
import { formatClock } from "@/lib/domain/time";
import type { LiveSession } from "@/lib/friends/queries";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const STATUS_LABEL = {
  focus: "friends.liveFocus",
  break: "friends.liveBreak",
  paused: "friends.livePaused",
} as const;

export function LiveFriends({
  sessions,
  serverNow,
  showEncourage = true,
}: {
  sessions: LiveSession[];
  serverNow: number;
  showEncourage?: boolean;
}) {
  // Décalage entre l'horloge du serveur et celle du téléphone (souvent quelques secondes).
  const [offset] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [offset]);

  if (sessions.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("friends.liveNone")}</p>;
  }

  return (
    <ul className="space-y-2">
      {sessions.map((s) => {
        const status = liveStatus(s.state);
        return (
          <li key={s.id} className="flex items-center gap-2 surface pr-2">
            <Link
              href={`/u/${s.user.handle}`}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-[1.25rem] p-3 transition-colors hover:bg-muted"
            >
              <span className="relative">
                <UserAvatar name={s.user.display_name || s.user.handle} url={s.user.avatar_url} color={s.user.avatar_color} frame={s.user.avatar_frame} />
                <span
                  aria-hidden
                  className={cn(
                    "absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-raised",
                    status === "focus" ? "animate-pulse bg-success" : "bg-soft",
                  )}
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.user.display_name || `@${s.user.handle}`}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {t(STATUS_LABEL[status])} · {s.activity && <ActivityMark emoji={s.activity.emoji} color={s.activity.color} />} {s.activity?.name}
                  {s.note && ` · ${s.note}`}
                </p>
              </div>
              <span className="font-serif text-lg tabular-nums" data-testid="live-clock">
                {formatClock(liveFocusSeconds(s.state, now))}
              </span>
            </Link>
            {showEncourage && <EncourageButton userId={s.user.id} name={s.user.display_name || `@${s.user.handle}`} />}
          </li>
        );
      })}
    </ul>
  );
}
