// Médaille dessinée d'un badge (style « Papier ») :
//  • bord dentelé couleur du palier (bronze / argent / or ; encre pour un badge unique),
//  • disque papier avec un filet intérieur et l'icône à l'encre,
//  • 1 à 3 points en bas = le palier (bronze 1, argent 2, or 3).
// Pas encore obtenu : simple cercle en pointillés, icône grise.
import {
  Flame,
  Hourglass,
  Moon,
  Mountain,
  Sprout,
  Sunrise,
  Target,
  Timer,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { BadgeIcon, BadgeTier } from "@/lib/domain/progression";
import { cn } from "@/lib/utils";

const ICONS: Record<BadgeIcon, LucideIcon> = {
  sprout: Sprout,
  target: Target,
  mountain: Mountain,
  sunrise: Sunrise,
  moon: Moon,
  tomato: Timer,
  flame: Flame,
  trophy: Trophy,
  hourglass: Hourglass,
};

const TIER_COLOR: Record<BadgeTier, string> = {
  unique: "var(--foreground)",
  bronze: "var(--bronze)",
  silver: "var(--silver)",
  gold: "var(--gold)",
};

const TIER_DOTS: Record<BadgeTier, number> = { unique: 0, bronze: 1, silver: 2, gold: 3 };

// Bord dentelé : 24 pointes arrondies entre les rayons 31 et 28 (calculé une seule fois).
const EDGE = (() => {
  const points: string[] = [];
  const n = 48;
  for (let i = 0; i < n; i++) {
    const r = i % 2 === 0 ? 31 : 28.2;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    points.push(`${(32 + r * Math.cos(a)).toFixed(2)},${(32 + r * Math.sin(a)).toFixed(2)}`);
  }
  return points.join(" ");
})();

export function BadgeMedal({
  icon,
  tier,
  earned,
  size = 56,
  className,
  style,
}: {
  icon: BadgeIcon;
  tier: BadgeTier;
  earned: boolean;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICONS[icon];
  const color = TIER_COLOR[tier];
  const dots = TIER_DOTS[tier];
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size, ...style }}
      aria-hidden
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full">
        {earned ? (
          <>
            <polygon points={EDGE} fill={color} strokeLinejoin="round" stroke={color} strokeWidth={1.5} />
            <circle cx={32} cy={32} r={25} fill="var(--card)" />
            <circle cx={32} cy={32} r={21.5} fill="none" stroke={color} strokeWidth={1} />
            {Array.from({ length: dots }, (_, i) => (
              <circle key={i} cx={32 + (i - (dots - 1) / 2) * 4.5} cy={49} r={1.4} fill={color} />
            ))}
          </>
        ) : (
          <circle
            cx={32}
            cy={32}
            r={27}
            fill="var(--muted)"
            stroke="var(--muted-foreground)"
            strokeWidth={1.2}
            strokeDasharray="3 3"
          />
        )}
      </svg>
      <Icon
        className={cn("relative", earned ? "text-foreground" : "text-muted-foreground")}
        style={{ width: size * 0.36, height: size * 0.36, marginTop: earned && dots > 0 ? -size * 0.04 : 0 }}
        strokeWidth={1.75}
      />
    </span>
  );
}
