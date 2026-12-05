// En-tête de page simple : titre, sous-titre facultatif, lien retour et action à droite.
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { t } from "@/lib/i18n";

export function PageHeader({
  title,
  subtitle,
  backHref,
  action,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-6 space-y-1">
      {backHref && (
        <Link
          href={backHref}
          className="-ml-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" /> {t("common.back")}
        </Link>
      )}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {action}
      </div>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  );
}
