// Logo de l'app dessiné en JSX, transformé en PNG par `ImageResponse` (next/og).
// Utilisé pour la favicon, l'icône iPhone et les icônes de la PWA : pas besoin de fichiers image.
import { ImageResponse } from "next/og";

export function renderBrandIcon(size: number, { maskable = false } = {}) {
  // Une icône « maskable » peut être rognée en cercle par Android : on garde une marge.
  const inner = maskable ? size * 0.6 : size * 0.78;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #7c3aed 0%, #2e1065 100%)",
          borderRadius: maskable ? 0 : size * 0.22,
        }}
      >
        {/* Cadenas stylisé = « locked in » */}
        <svg
          width={inner}
          height={inner}
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4" y="11" width="16" height="10" rx="2.5" fill="white" fillOpacity={0.15} />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          <circle cx="12" cy="16" r="1.4" fill="white" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
