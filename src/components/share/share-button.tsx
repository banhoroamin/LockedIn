"use client";

// Bouton « Partager » : génère l'image (story 9:16 ou carrée), puis l'envoie via le menu
// de partage du téléphone (Web Share API). Sinon : téléchargement du fichier.
import { useState } from "react";
import { toast } from "sonner";
import { Download, Loader2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { t } from "@/lib/i18n";

type Format = "story" | "square";

export function ShareButton() {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<Format>("story");
  const [busy, setBusy] = useState(false);
  // ?v= : évite de ré-afficher une ancienne image gardée en mémoire par le navigateur
  const [version] = useState(() => Date.now());
  const src = `/share-image?format=${format}&v=${version}`;

  async function share() {
    setBusy(true);
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], `lockedin-${format}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "LockedIn" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      // AbortError = l'utilisateur a fermé le menu de partage : pas une erreur
      if ((e as Error).name !== "AbortError") toast.error(t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Share2 /> {t("share.button")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("share.title")}</DialogTitle>
          </DialogHeader>
          <div className="flex gap-6 border-b">
            {(["story", "square"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                aria-pressed={format === f}
                className={`-mb-px border-b-2 border-transparent pb-2 text-sm text-muted-foreground transition-colors hover:text-foreground ${format === f ? "border-primary font-semibold text-foreground" : ""}`}
              >
                {t(`share.${f}`)}
              </button>
            ))}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- image générée à la demande, pas d'optimisation utile */}
          <img
            src={src}
            alt={t("share.preview")}
            // taille fixe au bon format : la boîte ne « saute » pas pendant le chargement
            className={`mx-auto rounded-sm border bg-muted ${format === "story" ? "aspect-[9/16] h-96" : "aspect-square h-72"}`}
          />
          <Button onClick={share} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : typeof navigator !== "undefined" && "share" in navigator ? <Share2 /> : <Download />}
            {t("share.action")}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
