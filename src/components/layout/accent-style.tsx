// Couleur d'accent achetée dans la boutique : on remplace les variables CSS de l'orange.
// Rendu côté serveur dans la mise en page : aucun « flash » orange au chargement.
// (Cette balise <style> arrive après globals.css : à sélecteur égal, la dernière règle gagne.)
import { DEFAULT_ACCENT, accentById, type AccentColors } from "@/lib/domain/shop";

function vars(c: AccentColors) {
  return [
    `--primary:${c.primary}`,
    `--primary-foreground:${c.primaryForeground}`,
    `--ring:${c.primary}`,
    `--chart-1:${c.primary}`,
    `--sidebar-primary:${c.primary}`,
    `--sidebar-primary-foreground:${c.primaryForeground}`,
    `--sidebar-ring:${c.primary}`,
    `--soft:${c.soft}`,
  ].join(";");
}

export function AccentStyle({ accent }: { accent: string }) {
  const a = accentById(accent);
  if (a.id === DEFAULT_ACCENT) return null;
  return <style>{`:root{${vars(a.light)}}.dark{${vars(a.dark)}}`}</style>;
}
