"use client";

// Dernier recours : erreur dans la mise en page racine elle-même.
// Ce fichier REMPLACE toute la page (ni styles globaux, ni polices) : styles écrits ici.
import { t } from "@/lib/i18n";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#0c0a14",
          color: "#f5f5f5",
        }}
      >
        <title>{t("errors.title")}</title>
        <div style={{ fontSize: 48 }} aria-hidden>
          😵‍💫
        </div>
        <h1 style={{ fontSize: 24, margin: 0 }}>{t("errors.title")}</h1>
        <p style={{ maxWidth: 320, color: "#b4b4b4", fontSize: 14, margin: 0 }}>{t("errors.text")}</p>
        <button
          onClick={() => retry()}
          style={{
            marginTop: 8,
            padding: "10px 18px",
            borderRadius: 10,
            border: "none",
            background: "#7c3aed",
            color: "white",
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          {t("errors.retry")}
        </button>
      </body>
    </html>
  );
}
