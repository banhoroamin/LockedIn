"use client";

// Bandeau « Installe l'app » :
//  • Android / Chrome : bouton qui déclenche l'installation native (événement beforeinstallprompt).
//  • iPhone : Safari ne propose pas d'API, on affiche les instructions (Partager → Sur l'écran d'accueil).
// Masqué si l'app est déjà installée ou si l'utilisateur a cliqué « Plus tard ».
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "lockedin:install-dismissed";

export function InstallPrompt() {
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // propriété spécifique à Safari iOS
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      // stockage indisponible (navigation privée) : on ignore
    }
    if (standalone || dismissed) return;

    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    // Mise à jour d'état après lecture d'API navigateur : uniquement côté client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsIos(ios);
    if (ios) setVisible(true);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignoré */
    }
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={t("pwa.installTitle")}
      className="mx-4 mb-3 rounded-sm border bg-card p-3 text-sm shadow-lg"
    >
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <p className="font-medium">{t("pwa.installTitle")}</p>
          <p className="mt-1 text-muted-foreground">
            {isIos ? (
              <>
                <Share className="mr-1 inline size-4 align-text-bottom" />
                {t("pwa.installIos")}
              </>
            ) : (
              t("pwa.installAndroid")
            )}
          </p>
          {!isIos && deferred && (
            <Button size="sm" className="mt-2" onClick={install}>
              <Download /> {t("pwa.installButton")}
            </Button>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("pwa.dismiss")}
          className="rounded p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
