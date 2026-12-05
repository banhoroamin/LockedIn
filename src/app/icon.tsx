// Favicon (onglet du navigateur), générée au moment du build.
import { renderBrandIcon } from "@/lib/brand-icon";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return renderBrandIcon(64);
}
