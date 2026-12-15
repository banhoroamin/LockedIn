// Haut de l'accueil : un soleil qui avance de l'horizon gauche (rien fait) à l'horizon droit
// (objectif du jour atteint). Coucher de soleil en clair, crépuscule en sombre.
import { SUN_PATH, sunPosition } from "@/lib/domain/dial";

export function SunHeader({
  ratio,
  label,
  time,
  goal,
  children,
}: {
  ratio: number; // 0 → 1
  label: string;
  time: string;
  goal: string;
  children: React.ReactNode; // salutation + série / pièces / rang
}) {
  const { cx, cy, rx, ry } = SUN_PATH;
  const sun = sunPosition(ratio);
  const from = `M${cx - rx} ${cy}A${rx} ${ry} 0 0 1 `;
  return (
    // Marges négatives : le ciel va jusqu'aux bords de l'écran et sous l'encoche.
    <section className="relative -mx-4 mt-[calc(-1rem-env(safe-area-inset-top))] overflow-hidden bg-linear-to-b from-(--sky-top) to-(--sky-low) to-80% pt-[env(safe-area-inset-top)] text-sky-ink">
      <div className="relative">
        <svg viewBox="0 0 375 236" className="block w-full" aria-hidden>
          <defs>
            <radialGradient id="sun-glow">
              <stop stopColor="var(--sun)" stopOpacity={0.75} />
              <stop offset="1" stopColor="var(--sun)" stopOpacity={0} />
            </radialGradient>
          </defs>
          <path
            d={`${from}${cx + rx} ${cy}`}
            fill="none"
            stroke="var(--sky-ink)"
            strokeOpacity={0.35}
            strokeWidth={2}
            strokeDasharray="1 7"
            strokeLinecap="round"
          />
          {ratio > 0 && (
            <path d={`${from}${sun.x} ${sun.y}`} fill="none" stroke="var(--sun)" strokeWidth={3} strokeLinecap="round" />
          )}
          <circle cx={sun.x} cy={sun.y} r={46} fill="url(#sun-glow)" />
          <circle cx={sun.x} cy={sun.y} r={15} fill="var(--sun)" />
          <path d="M0 200C70 162 130 178 190 198S310 176 375 190V236H0Z" fill="var(--hill-1)" />
          <path d="M0 212C80 204 120 182 200 204S320 210 375 198V236H0Z" fill="var(--hill-2)" />
          <path d="M0 222C90 206 170 228 240 216S330 208 375 218V236H0Z" fill="var(--hill-3)" />
        </svg>
        <div className="absolute inset-x-5 top-4">{children}</div>
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={Math.round(ratio * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={`${time} ${goal}`}
          className="absolute inset-x-0 top-[51%] text-center"
        >
          <p className="font-serif text-[2.6rem] leading-none font-light tracking-tight tabular-nums">{time}</p>
          <p className="mt-1 text-[13px] font-medium">{goal}</p>
        </div>
      </div>
    </section>
  );
}
