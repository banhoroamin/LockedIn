"use client"; // les écrans d'erreur sont forcément des composants client

// Erreur inattendue dans une page membre (bug, serveur injoignable…).
// La barre du bas reste affichée ; « Réessayer » recharge les données de la page.
import { useEffect } from "react";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusView } from "@/components/feedback/status-view";
import { useOnline } from "@/components/feedback/offline-banner";
import { t } from "@/lib/i18n";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const offline = !useOnline();
  useEffect(() => {
    console.error(error);
  }, [error]);
  // Identifiant de l'erreur côté serveur (pour retrouver le détail dans les journaux).
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <StatusView
      emoji={offline ? "📡" : "😵‍💫"}
      title={offline ? t("errors.offlineTitle") : t("errors.title")}
      text={offline ? t("errors.offlineText") : t("errors.text")}
    >
      <Button onClick={() => retry()}>
        <RotateCw /> {t("errors.retry")}
      </Button>
      <Button variant="outline" asChild>
        <Link href="/">{t("errors.home")}</Link>
      </Button>
      {digest && <p className="w-full pt-2 font-mono text-[11px] text-muted-foreground">réf. {digest}</p>}
    </StatusView>
  );
}
