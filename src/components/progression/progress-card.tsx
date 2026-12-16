// Carte « progression » : niveau + barre, série, pièces. Utilisée sur mon profil et celui d'un ami.
import { Coins, Flame } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { minutesForLevel } from "@/lib/domain/progression";
import { formatDuration } from "@/lib/domain/time";
import type { Progress } from "@/lib/progression/server";
import { t } from "@/lib/i18n";

export function ProgressCard({ progress }: { progress: Progress }) {
  const { level, streak, balance } = progress;
  const pct = Math.round(level.progress * 100);
  return (
    <Card data-testid="progress-card">
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <p className="font-serif text-2xl">
              {t("progress.level", { n: level.level })}{" "}
              <span className="font-sans text-sm text-muted-foreground">· {level.title}</span>
            </p>
            <p className="text-xs tabular-nums text-muted-foreground">
              {level.minutes - minutesForLevel(level.level)} / {minutesForLevel(level.level + 1) - minutesForLevel(level.level)} min
            </p>
          </div>
          <div
            className="h-2.5 overflow-hidden rounded-full bg-sunk sunk"
            role="progressbar"
            aria-label={t("progress.level", { n: level.level })}
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("progress.toNext", { time: formatDuration(level.toNext * 60), n: level.level + 1 })}
          </p>
        </div>

        <div className={balance === null ? "grid grid-cols-1" : "grid grid-cols-2 gap-3"}>
          <div className="sunk rounded-[1.1rem] bg-sunk p-3">
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Flame className="size-4 text-primary" /> {t("progress.streak")}
            </p>
            <p className="font-serif text-2xl tabular-nums" data-testid="streak-value">
              {t("progress.streakDays", { n: streak.current })}
            </p>
            <p className="text-xs text-muted-foreground">{t("progress.streakBest", { n: streak.best })}</p>
          </div>
          {balance !== null && (
            <div className="sunk rounded-[1.1rem] bg-sunk p-3">
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Coins className="size-4 text-coin" /> {t("progress.coins")}
              </p>
              <p className="font-serif text-2xl tabular-nums" data-testid="coin-balance">
                {balance}
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
