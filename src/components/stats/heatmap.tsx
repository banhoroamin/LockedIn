// Heatmap façon GitHub : une case par jour sur les 12 derniers mois,
// plus elle est foncée, plus tu t'es approché·e (ou as dépassé) ton objectif.
// Rendu côté serveur, sans JavaScript : le défilement démarre à droite (aujourd'hui)
// grâce à l'astuce dir="rtl" sur le conteneur.
import { formatDuration } from "@/lib/domain/time";
import { heatLevel, heatmapWeeks } from "@/lib/domain/stats";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LEVEL_CLASSES = [
  "bg-muted",
  "bg-primary/25",
  "bg-primary/50",
  "bg-primary/80",
  "bg-primary",
] as const;

const WEEKDAYS = ["L", "", "M", "", "V", "", ""];

export function Heatmap({
  today,
  daily,
  goalSeconds,
  weeks = 53,
}: {
  today: string;
  daily: Map<string, number>;
  goalSeconds: number;
  weeks?: number;
}) {
  const columns = heatmapWeeks(today, weeks);
  const fmtDay = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  const fmtMonth = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "short" });
  const toDate = (key: string) => new Date(`${key}T00:00:00Z`);
  const activeDays = columns.flat().filter((k) => k && (daily.get(k) ?? 0) > 0).length;

  return (
    <div className="space-y-2">
      <div
        dir="rtl"
        className="overflow-x-auto rounded-md pb-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        tabIndex={0}
        role="region"
        aria-label="Calendrier de l'année (défilable)"
      >
        <div dir="ltr" className="inline-flex gap-1">
          {/* Initiales des jours */}
          <div className="grid grid-rows-[auto_repeat(7,0.75rem)] gap-[3px] pr-1 text-[9px] leading-3 text-muted-foreground">
            <span className="h-3" />
            {WEEKDAYS.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div
            className="grid auto-cols-[0.75rem] grid-flow-col grid-rows-[auto_repeat(7,0.75rem)] gap-[3px]"
            role="img"
            aria-label={t("stats.heatmapAria", { n: activeDays })}
          >
            {columns.map((week, w) => {
              // Nom du mois au-dessus de la première semaine qui le contient.
              const first = week[0];
              const showMonth = first && (w === 0 || first.slice(8) <= "07");
              return [
                <span key={`m${w}`} className="h-3 w-3 overflow-visible text-[9px] leading-3 whitespace-nowrap text-muted-foreground">
                  {showMonth && w < columns.length - 1 ? fmtMonth.format(toDate(first)) : ""}
                </span>,
                ...week.map((key, d) => {
                  if (!key) return <span key={`${w}-${d}`} className="size-3" />;
                  const sec = daily.get(key) ?? 0;
                  return (
                    <span
                      key={key}
                      title={`${fmtDay.format(toDate(key))} : ${sec > 0 ? formatDuration(sec) : "—"}`}
                      className={cn(
                        "size-3 rounded-[3px]",
                        LEVEL_CLASSES[heatLevel(sec, goalSeconds)],
                        key === today && "ring-1 ring-foreground/60",
                      )}
                    />
                  );
                }),
              ];
            })}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
        <span>{t("stats.less")}</span>
        {LEVEL_CLASSES.map((c) => (
          <span key={c} className={cn("size-3 rounded-[3px]", c)} />
        ))}
        <span>{t("stats.more")}</span>
      </div>
    </div>
  );
}
