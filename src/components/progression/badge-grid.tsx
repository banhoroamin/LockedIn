// Grille des badges : obtenus en couleur, les autres grisés avec la condition à remplir.
import { BADGE_REWARD, BADGES } from "@/lib/domain/progression";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export function BadgeGrid({ owned }: { owned: string[] }) {
  const have = new Set(owned);
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{t("progress.badges", { n: have.size, total: BADGES.length })}</h2>
      <ul className="grid grid-cols-3 gap-2">
        {BADGES.map((b) => {
          const ok = have.has(b.id);
          return (
            <li
              key={b.id}
              data-testid="badge"
              data-earned={ok}
              title={`${b.description}${ok ? "" : ` — ${t("progress.badgeLocked")}`}`}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border p-2 text-center",
                ok ? "bg-card" : "border-dashed bg-muted/30",
              )}
            >
              {/* badge pas encore obtenu : seul l'emoji est estompé, le texte reste lisible */}
              <span className={cn("text-2xl", !ok && "opacity-40 grayscale")} aria-hidden>
                {b.emoji}
              </span>
              <span className={cn("text-xs font-medium leading-tight", !ok && "text-muted-foreground")}>
                {b.name}
                {!ok && <span className="sr-only"> ({t("progress.badgeLocked")})</span>}
              </span>
              <span className="text-[10px] leading-tight text-muted-foreground">{b.description}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">{t("progress.badgeReward", { n: BADGE_REWARD })} / badge</p>
    </section>
  );
}
