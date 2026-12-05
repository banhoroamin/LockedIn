// Icônes de la PWA référencées par le manifest : /pwa-icon/192, /pwa-icon/512, /pwa-icon/512-maskable
// Générées une seule fois au build grâce à generateStaticParams.
import { renderBrandIcon } from "@/lib/brand-icon";

const VARIANTS = {
  "192": { size: 192, maskable: false },
  "512": { size: 512, maskable: false },
  "512-maskable": { size: 512, maskable: true },
} as const;

export function generateStaticParams() {
  return Object.keys(VARIANTS).map((variant) => ({ variant }));
}

export const dynamicParams = false;

export async function GET(
  _request: Request,
  { params }: RouteContext<"/pwa-icon/[variant]">,
) {
  const { variant } = await params;
  const config = VARIANTS[variant as keyof typeof VARIANTS];
  return renderBrandIcon(config.size, { maskable: config.maskable });
}
