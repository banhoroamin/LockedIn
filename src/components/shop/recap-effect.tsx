"use client";

// Effet acheté en boutique, joué une fois à l'ouverture de l'écran de fin de session
// (et en aperçu dans la boutique). Purement décoratif : invisible pour les lecteurs d'écran,
// ne bloque aucun clic, coupé si « Réduire les animations » est activé.
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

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
  // Vrai seulement dans le navigateur, après l'hydratation (pas de portail côté serveur).
  const inBrowser = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  useEffect(() => {
    setDone(false); // eslint-disable-line react-hooks/set-state-in-effect -- rejouer l'aperçu
    const timer = setTimeout(() => setDone(true), effect === "effect_stamp" ? 3400 : 2600);
    return () => clearTimeout(timer);
  }, [playKey, effect]);
  if (!effect || done || !inBrowser) return null;

  // Rendu directement dans <body> (portail) : l'animation d'apparition des pages
  // (template.tsx) transforme leur conteneur, ce qui ferait « fixed » se caler sur la page
  // entière au lieu de l'écran (l'effet partait hors de la vue après un défilement).
  return createPortal(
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
      {effect === "effect_stamp" && <Stamp />}
    </div>,
    document.body,
  );
}

// Tampon en 3D (voir les classes lockedin-stamp-* dans globals.css).
// Ordre d'empilement : ombre, puis empreinte, puis le tampon par-dessus.
function Stamp() {
  return (
    <div className="lockedin-stamp-scene absolute top-[40%] left-1/2">
      <span className="lockedin-stamp-shadow absolute inset-x-2 -bottom-3 block h-6 rounded-[50%] bg-foreground" />
      <span className="lockedin-stamp-print block rounded-[0.15rem] border-[5px] border-primary px-5 py-1.5 font-serif text-4xl whitespace-nowrap text-primary italic">
        Locked in.
      </span>
      <StampTool className="lockedin-stamp-tool absolute bottom-0 left-1/2 w-[118%]" />
    </div>
  );
}

// Dessin du tampon vu de 3/4 : poignée vernie (couleur d'accent), manche, bloc en bois
// sombre (couleur d'encre) et semelle en caoutchouc imbibée d'encre en bas.
// Les dégradés donnent le relief (clair à gauche, sombre à droite).
function StampTool({ className }: { className?: string }) {
  const lit = "color-mix(in oklab, var(--primary), white 45%)";
  const shade = "color-mix(in oklab, var(--primary), black 45%)";
  const wood = "color-mix(in oklab, var(--foreground), var(--coin) 35%)";
  return (
    <svg viewBox="0 0 240 200" className={className}>
      <defs>
        <radialGradient id="stamp-knob" cx="38%" cy="32%" r="70%">
          <stop offset="0" style={{ stopColor: lit }} />
          <stop offset="0.55" style={{ stopColor: "var(--primary)" }} />
          <stop offset="1" style={{ stopColor: shade }} />
        </radialGradient>
        <linearGradient id="stamp-neck" x1="0" x2="1">
          <stop offset="0" style={{ stopColor: shade }} />
          <stop offset="0.3" style={{ stopColor: lit }} />
          <stop offset="0.6" style={{ stopColor: "var(--primary)" }} />
          <stop offset="1" style={{ stopColor: shade }} />
        </linearGradient>
        <linearGradient id="stamp-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: `color-mix(in oklab, ${wood}, white 30%)` }} />
          <stop offset="1" style={{ stopColor: wood }} />
        </linearGradient>
        <linearGradient id="stamp-front" x1="0" x2="1">
          <stop offset="0" style={{ stopColor: `color-mix(in oklab, ${wood}, white 12%)` }} />
          <stop offset="1" style={{ stopColor: `color-mix(in oklab, ${wood}, black 40%)` }} />
        </linearGradient>
      </defs>
      {/* manche */}
      <path d="M102 52 L138 52 L148 120 L92 120 Z" fill="url(#stamp-neck)" />
      {/* bague sous le manche */}
      <ellipse cx="120" cy="120" rx="34" ry="8" fill={shade} />
      {/* bloc : dessus puis face avant */}
      <path d="M38 124 L202 124 L226 146 L14 146 Z" fill="url(#stamp-top)" />
      <rect x="14" y="146" width="212" height="32" fill="url(#stamp-front)" />
      {/* semelle en caoutchouc encrée */}
      <rect x="18" y="178" width="204" height="14" rx="2" fill="var(--primary)" />
      <rect x="18" y="178" width="204" height="3" fill={shade} />
      {/* poignée (boule) + reflet */}
      <ellipse cx="120" cy="36" rx="42" ry="28" fill="url(#stamp-knob)" />
      <ellipse cx="104" cy="24" rx="14" ry="6" fill="white" opacity="0.35" />
    </svg>
  );
}
