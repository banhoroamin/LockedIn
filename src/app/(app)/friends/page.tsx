import { PageHeader } from "@/components/layout/page-header";
import { ComingSoon } from "@/components/layout/coming-soon";
import { t } from "@/lib/i18n";

export default function FriendsPage() {
  return (
    <>
      <PageHeader title={t("nav.friends")} />
      <ComingSoon step="étape 4" />
    </>
  );
}
