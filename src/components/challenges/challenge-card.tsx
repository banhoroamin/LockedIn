// Carte d'un défi dans la liste.
import Link from "next/link";
import { ChevronRight, Coins, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { challengePhase, type ChallengeType } from "@/lib/domain/challenges";
import type { ChallengeSummary } from "@/lib/challenges/queries";
import { t } from "@/lib/i18n";
import { TYPE_EMOJI, dateRange, inTime, targetLabel } from "./format";

export function ChallengeCard({ c, nowMs, children }: { c: ChallengeSummary; nowMs: number; children?: React.ReactNode }) {
  const type = c.type as ChallengeType;
  const phase = c.status === "active" ? challengePhase(c, nowMs) : null;
  return (
    <li className="rounded-xl border bg-card" data-testid="challenge-card">
      <Link href={`/challenges/${c.id}`} className="flex items-center gap-3 p-3">
        <span className="text-2xl" aria-hidden>
          {TYPE_EMOJI[type]}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="truncate font-medium">{c.name}</p>
          <p className="text-xs text-muted-foreground">
            {t(`challenges.types.${type}`)} · {targetLabel(type, c.target_seconds)}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <span>{dateRange(c.starts_at, c.ends_at, c.timezone)}</span>
            <span className="inline-flex items-center gap-1">
              <Users className="size-3" /> {c.joinedCount}
            </span>
            {c.pot > 0 && (
              <span className="inline-flex items-center gap-1">
                <Coins className="size-3 text-amber-500" /> {c.pot}
              </span>
            )}
          </p>
        </div>
        {phase === "upcoming" && <Badge variant="secondary">{t("challenges.upcoming")}</Badge>}
        {phase === "active" && (
          <span className="text-xs text-muted-foreground">{inTime(c.ends_at, nowMs).replace("dans ", "")}</span>
        )}
        {c.status === "finished" && <Badge variant="secondary">{t("challenges.finished")}</Badge>}
        {c.status === "cancelled" && <Badge variant="outline">{t("challenges.cancelled")}</Badge>}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      {children && <div className="border-t px-3 py-2">{children}</div>}
    </li>
  );
}
