"use client";

// Filet de sécurité autour des Server Actions appelées depuis un bouton.
// Une action « attendue » qui échoue renvoie { ok: false, error } (géré par chaque écran).
// Mais si le RÉSEAU coupe (métro, mode avion…), l'appel lui-même lève une exception :
// sans ce filet, l'erreur remonterait jusqu'à l'écran d'erreur et la page serait perdue.
// Ici on affiche un message clair et on renvoie null : l'écran reste tel quel.
import { toast } from "sonner";
import { t } from "@/lib/i18n";

/** Message adapté : hors connexion, ou erreur inattendue. */
export function networkErrorMessage(): string {
  return typeof navigator !== "undefined" && !navigator.onLine ? t("common.offline") : t("common.error");
}

export async function safeAction<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch (e) {
    console.error(e);
    toast.error(networkErrorMessage());
    return null;
  }
}
