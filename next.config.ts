import type { NextConfig } from "next";

// Configuration Next.js.
// On n'active pas `cacheComponents` : toutes les pages de LockedIn dépendent de
// l'utilisateur connecté, donc le rendu dynamique classique est plus simple à comprendre.
const nextConfig: NextConfig = {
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
