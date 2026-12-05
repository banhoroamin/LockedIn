import { PageHeader } from "@/components/layout/page-header";
import { ComingSoon } from "@/components/layout/coming-soon";
import { t } from "@/lib/i18n";

export default function StatsPage() {
  return (
    <>
      <PageHeader title={t("nav.stats")} />
      <ComingSoon step="étape 3" />
    </>
  );
}
