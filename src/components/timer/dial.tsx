// Corps du cadran (style minuteur de bureau) : disque en relief, graduations, rainure et moyeu.
// Partagé par le réglage de la durée (DurationDial) et par le chrono en cours (SessionDial).
import { cn } from "@/lib/utils";

const C = 150; // centre du dessin (viewBox 300 × 300)
const R = 108; // rayon de la rainure

/** Arc coloré dans la rainure ; début et longueur en % du tour, à partir de midi. */
export function DialArcPath({
  start = 0,
  length,
  color,
  animated = false,
}: {
  start?: number;
  length: number;
  color: string;
  animated?: boolean;
}) {
  return (
    <circle
      cx={C}
      cy={C}
      r={R}
      fill="none"
      stroke={color}
      strokeWidth={15}
      pathLength={100}
      strokeDasharray={`${Math.max(0, length)} 100`}
      strokeDashoffset={-start}
      transform={`rotate(-90 ${C} ${C})`}
      style={animated ? { transition: "stroke-dasharray 1s linear, stroke 0.3s" } : undefined}
    />
  );
}

/** Bouton rond posé sur la rainure. */
export function DialKnob({ degrees, color, animated = false }: { degrees: number; color: string; animated?: boolean }) {
  return (
    <g
      style={{
        transform: `rotate(${degrees}deg)`,
        transformOrigin: `${C}px ${C}px`,
        transition: animated ? "transform 1s linear" : undefined,
      }}
    >
      <circle cx={C} cy={C - R} r={15} fill="var(--raised)" style={{ filter: "drop-shadow(0 2px 4px rgb(0 0 0 / 45%))" }} />
      <circle cx={C} cy={C - R} r={5} fill={color} />
    </g>
  );
}

export function DialBody({ ring, children, className }: { ring: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div
      // La taille suit la hauteur de l'écran : « Démarrer » reste visible sur un petit téléphone.
      className={cn("@container relative mx-auto size-[clamp(12rem,26dvh,17rem)] rounded-full bg-raised raised", className)}
    >
      <svg viewBox="0 0 300 300" className="absolute inset-0 size-full" aria-hidden>
        {/* 36 graduations de 5 min ; les longues marquent les demi-heures */}
        {Array.from({ length: 36 }, (_, i) => (
          <line
            key={i}
            x1={C}
            x2={C}
            y1={i % 6 === 0 ? 11 : 15}
            y2={23}
            stroke="var(--muted-foreground)"
            strokeWidth={i % 6 === 0 ? 2 : 1}
            opacity={i % 6 === 0 ? 0.9 : 0.5}
            transform={`rotate(${i * 10} ${C} ${C})`}
          />
        ))}
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--sunk)" strokeWidth={15} />
        {ring}
      </svg>
      <div className="sunk absolute inset-[19%] flex flex-col items-center justify-center rounded-full bg-background text-center">
        {children}
      </div>
    </div>
  );
}
