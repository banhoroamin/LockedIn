// Statistiques personnelles : période (semaine / mois / année), graphique, score,
// répartition par activité, heures de focus, heatmap sur 12 mois et export CSV.
// Les chiffres sont calculés côté serveur (src/lib/stats/report.ts) ; l'affichage est
// partagé avec les stats d'un ami (src/components/stats/stats-report.tsx).
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { ShareButton } from "@/components/share/share-button";
import { PeriodNav, StatsReportView } from "@/components/stats/stats-report";
import { requireProfile } from "@/lib/auth";
import { buildStatsReport, parsePeriod } from "@/lib/stats/report";
import { currentDate, localDateKey } from "@/lib/domain/time";
import type { StatsPeriod } from "@/lib/domain/stats";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("stats.title") };

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  const profile = await requireProfile();
  const today = localDateKey(currentDate(), profile.timezone);
  const view = parsePeriod(await searchParams, today);
  const report = await buildStatsReport(profile, view, today);
  const href = (p: StatsPeriod, date: string) => `/stats?period=${p}&date=${date}`;

  return (
    <div className="space-y-5">
      <PageHeader title={t("stats.title")} action={<ShareButton />} />
      <PeriodNav view={view} href={href} />
      <StatsReportView report={report} view={view} today={today} mine />

      {/* Export CSV : un simple lien, le serveur renvoie un fichier à télécharger */}
      <div className="space-y-1 text-center">
        <Button asChild variant="outline">
          <a href="/stats/export" download>
            <Download /> {t("stats.export")}
          </a>
        </Button>
        <p className="text-xs text-muted-foreground">{t("stats.exportHelp")}</p>
      </div>
    </div>
  );
}
