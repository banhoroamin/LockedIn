"use client";

// Grille des badges : une case par famille (ex. « Heures de focus »), avec la médaille du
// meilleur palier obtenu et une barre vers le palier suivant. Toucher une case ouvre la
// fiche de la famille : tous ses paliers, la date d'obtention ou ce qu'il reste à faire.
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BadgeMedal } from "./badge-medal";
import {
  BADGE_FAMILIES,
  BADGES,
  TIER_LABEL,
  familyProgress,
  type BadgeStats,
  type FamilyProgress,
} from "@/lib/domain/progression";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

type Owned = { badge_id: string; awarded_at: string };

export function BadgeGrid({ owned, stats }: { owned: Owned[]; stats: BadgeStats | null }) {
  const have = new Set(owned.map((b) => b.badge_id));
  const earnedAt = new Map(owned.map((b) => [b.badge_id, b.awarded_at]));
  const families = BADGE_FAMILIES.map((f) => familyProgress(f, have, stats));
  const [open, setOpen] = useState<FamilyProgress | null>(null);
  const count = BADGES.filter((b) => have.has(b.id)).length;

  return (
    <section className="space-y-2">
      <h2 className="label-caps">{t("progress.badges", { n: count, total: BADGES.length })}</h2>
      <ul className="grid grid-cols-3 gap-2">
        {families.map((p) => (
          <li key={p.family.id}>
            <FamilyTile progress={p} hasStats={stats !== null} onOpen={() => setOpen(p)} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("progress.badgeHint")}</p>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        {open && <FamilySheet progress={open} earnedAt={earnedAt} hasStats={stats !== null} />}
      </Dialog>
    </section>
  );
}

function FamilyTile({ progress, hasStats, onOpen }: { progress: FamilyProgress; hasStats: boolean; onOpen: () => void }) {
  const { family, best, next, value, ratio } = progress;
  const shown = best ?? family.tiers[0]; // pas encore de palier : on montre le premier, grisé
  const pct = Math.round(ratio * 100);
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="badge"
      data-earned={best !== null}
      className={cn(
        "flex h-full w-full flex-col items-center gap-1.5 rounded-[1.25rem] border p-2 pt-3 text-center transition-colors hover:bg-muted",
        best ? "surface" : "border-dashed bg-muted/30",
      )}
    >
      <BadgeMedal icon={family.icon} tier={shown.tier} earned={best !== null} />
      <span className={cn("text-xs font-medium leading-tight", !best && "text-muted-foreground")}>
        {best?.name ?? family.name}
        {!best && <span className="sr-only"> ({t("progress.badgeLocked")})</span>}
      </span>
      <span className="text-[10px] leading-tight text-muted-foreground">
        {best && best.tier !== "unique" ? TIER_LABEL[best.tier] : null}
        {best && best.tier !== "unique" && next ? " · " : null}
        {next && hasStats ? t("progress.badgeProgress", { value: Math.floor(value), goal: family.format(next.goal) }) : null}
        {next && !hasStats && !best ? t("progress.badgeLocked") : null}
      </span>
      {next && hasStats && (
        <span
          className="mt-auto h-1 w-full overflow-hidden rounded-full bg-sunk sunk"
          role="progressbar"
          aria-label={`${family.name} : ${next.name}`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </span>
      )}
    </button>
  );
}

function FamilySheet({
  progress,
  earnedAt,
  hasStats,
}: {
  progress: FamilyProgress;
  earnedAt: Map<string, string>;
  hasStats: boolean;
}) {
  const { family, value } = progress;
  const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle className="font-serif">{family.name}</DialogTitle>
        {hasStats && <DialogDescription>{t("progress.badgeCurrent", { value: family.format(value) })}</DialogDescription>}
      </DialogHeader>
      <ol className="space-y-3">
        {family.tiers.map((b) => {
          const at = earnedAt.get(b.id);
          return (
            <li key={b.id} className="flex items-center gap-3" data-testid="badge-tier" data-earned={Boolean(at)}>
              <BadgeMedal icon={b.icon} tier={b.tier} earned={Boolean(at)} size={44} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {b.name}
                  {b.tier !== "unique" && <span className="font-normal text-muted-foreground"> · {TIER_LABEL[b.tier]}</span>}
                </p>
                <p className="text-xs text-muted-foreground">{b.description}</p>
                <p className="text-xs text-muted-foreground">
                  {at
                    ? t("progress.badgeEarnedOn", { date: dateFmt.format(new Date(at)) })
                    : hasStats
                      ? t("progress.badgeProgress", { value: Math.floor(Math.min(value, b.goal)), goal: family.format(b.goal) })
                      : t("progress.badgeLocked")}
                </p>
              </div>
              <span className="shrink-0 text-xs tabular-nums text-coin">{t("progress.badgeReward", { n: b.reward })}</span>
            </li>
          );
        })}
      </ol>
    </DialogContent>
  );
}
