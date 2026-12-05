// Icône utilisée par l'iPhone quand on ajoute l'app à l'écran d'accueil.
import { renderBrandIcon } from "@/lib/brand-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  // iOS arrondit lui-même les coins : on fournit un carré plein.
  return renderBrandIcon(180, { maskable: true });
}
