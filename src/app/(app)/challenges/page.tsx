import { PageHeader } from "@/components/layout/page-header";
import { ComingSoon } from "@/components/layout/coming-soon";
import { t } from "@/lib/i18n";

export default function ChallengesPage() {
  return (
    <>
      <PageHeader title={t("nav.challenges")} />
      <ComingSoon step="étape 7" />
    </>
  );
}
