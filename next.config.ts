import type { NextConfig } from "next";

// Configuration Next.js.
// On n'active pas `cacheComponents` : toutes les pages de LockedIn dépendent de
// l'utilisateur connecté, donc le rendu dynamique classique est plus simple à comprendre.
const nextConfig: NextConfig = {
  // En dev, autorise un téléphone du même Wi-Fi (http://192.168.x.x:3000) à charger l'app.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
