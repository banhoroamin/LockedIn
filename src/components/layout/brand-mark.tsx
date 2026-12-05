// Logo + nom de l'app (en-têtes des pages de connexion) : « LockedIn » en Fraunces italique.
import { t } from "@/lib/i18n";

export function BrandMark({ tagline = false }: { tagline?: boolean }) {
  return (
    <div className="space-y-1">
      <p className="font-serif text-5xl font-light tracking-tight italic">{t("app.name")}</p>
      {tagline && <p className="font-serif text-xl text-primary italic">{t("app.tagline")}</p>}
    </div>
  );
}
