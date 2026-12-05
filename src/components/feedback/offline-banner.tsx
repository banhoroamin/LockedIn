"use client";

// Bandeau « Hors connexion » : apparaît dès que le téléphone perd internet,
// disparaît tout seul au retour de la connexion.
import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { t } from "@/lib/i18n";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Vrai si le navigateur a internet (se met à jour tout seul). */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true, // côté serveur : on suppose en ligne
  );
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-soft px-4 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 text-sm font-medium text-soft-foreground"
    >
      <WifiOff className="size-4" aria-hidden /> {t("errors.offlineBanner")}
    </div>
  );
}
