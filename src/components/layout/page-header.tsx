// En-tête de page simple : titre, sous-titre facultatif, lien retour et action à droite.
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { t } from "@/lib/i18n";

export function PageHeader({
  title,
  subtitle,
  backHref,
  action,
  icon,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode; // jeton devant le titre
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
      <div className={`flex items-center justify-between gap-3 ${icon ? "pt-2" : ""}`}>
        <div className="flex min-w-0 items-center gap-3">
          {icon}
          <h1 className="title-serif min-w-0 break-words">{title}</h1>
        </div>
        {action}
      </div>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  );
}
