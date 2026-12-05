"use client";

// Enregistre le service worker (public/sw.js) : nécessaire pour l'installation
// de la PWA et, à l'étape 8, pour recevoir les notifications push.
import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // En développement on évite le cache du service worker, source de confusion.
    if (process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((err) => console.error("Service worker :", err));
  }, []);
  return null;
}
