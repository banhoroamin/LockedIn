"use client";

// Effet acheté en boutique, joué une fois à l'ouverture de l'écran de fin de session
// (et en aperçu dans la boutique). Purement décoratif : invisible pour les lecteurs d'écran,
// ne bloque aucun clic, coupé si « Réduire les animations » est activé.
import { useEffect, useState } from "react";

// Confettis : positions et couleurs calculées à partir de l'index (pas de hasard au rendu,
// pour que le serveur et le navigateur dessinent la même chose).
const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 9) * 0.06,
  drift: ((i * 53) % 120) - 60,
  spin: ((i * 71) % 540) + 180,
  color: ["var(--primary)", "var(--coin)", "var(--foreground)", "var(--soft)"][i % 4],
  wide: i % 3 === 0,
}));

export function RecapEffect({ effect, playKey = 0 }: { effect: string | null | undefined; playKey?: number }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    setDone(false); // eslint-disable-line react-hooks/set-state-in-effect -- rejouer l'aperçu
    const timer = setTimeout(() => setDone(true), 2600);
    return () => clearTimeout(timer);
  }, [playKey, effect]);
  if (!effect || done) return null;

  return (
    <div
      key={playKey}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden"
      data-testid="recap-effect"
      data-effect={effect}
    >
      {effect === "effect_confetti" &&
        CONFETTI.map((c, i) => (
          <span
            key={i}
            className="lockedin-confetti absolute top-0 block"
            style={
              {
                left: `${c.left}%`,
                width: c.wide ? 10 : 6,
                height: c.wide ? 6 : 12,
                background: c.color,
                animationDelay: `${c.delay}s`,
                "--drift": `${c.drift}px`,
                "--spin": `${c.spin}deg`,
              } as React.CSSProperties
            }
          />
        ))}
      {effect === "effect_ink" && <span className="lockedin-ink absolute top-1/3 left-1/2 block size-24 rounded-full bg-foreground" />}
      {effect === "effect_stamp" && (
        <span className="lockedin-stamp absolute top-1/3 left-1/2 block rounded-sm border-4 border-primary px-5 py-2 font-serif text-4xl text-primary italic">
          Locked in.
        </span>
      )}
    </div>
  );
}
