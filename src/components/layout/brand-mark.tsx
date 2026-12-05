// Logo + nom de l'app (en-têtes des pages de connexion).
import { LockKeyhole } from "lucide-react";
import { t } from "@/lib/i18n";

export function BrandMark() {
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-violet-950 text-white shadow-md">
        <LockKeyhole className="size-5" />
      </span>
      <span className="text-xl font-bold tracking-tight">{t("app.name")}</span>
    </div>
  );
}
