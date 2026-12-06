// Cercle de progression autour du chrono (SVG), style « Papier » :
// une piste fine couleur filet, l'arc coloré et un petit point au bout de l'arc.
// L'arc avance en douceur grâce à une transition CSS (une mise à jour par seconde).
export function ProgressRing({
  progress,
  size = 260,
  stroke = 4,
  color = "var(--primary)",
  children,
}: {
  progress: number | null; // 0 → 1, null = pas d'arc de progression
  size?: number;
  stroke?: number;
  color?: string;
  children: React.ReactNode;
}) {
  const dot = stroke * 3; // diamètre du point
  const r = (size - dot) / 2;
  const c = 2 * Math.PI * r;
  const p = progress === null ? 0 : Math.min(1, Math.max(0, progress));
  return (
    <div className="relative mx-auto" style={{ width: size, height: size, maxWidth: "100%" }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        {progress !== null && (
          <>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - p)}
              style={{ transition: "stroke-dashoffset 1s linear" }}
            />
            {/* Le point tourne avec l'arc : on fait pivoter un groupe autour du centre (caché à 0) */}
            <g
              opacity={p > 0 ? 1 : 0}
              style={{
                transform: `rotate(${p * 360}deg)`,
                transformOrigin: "50% 50%",
                transition: "transform 1s linear",
              }}
            >
              <circle cx={size / 2 + r} cy={size / 2} r={dot / 2} fill={color} />
            </g>
          </>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
