import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusView } from "./status-view";
import { t } from "@/lib/i18n";

/** Page introuvable (lien cassé, profil privé, défi supprimé…). */
export function NotFoundView() {
  return (
    <StatusView emoji="🧭" title={t("errors.notFoundTitle")} text={t("errors.notFoundText")}>
      <Button asChild>
        <Link href="/">{t("errors.home")}</Link>
      </Button>
    </StatusView>
  );
}
