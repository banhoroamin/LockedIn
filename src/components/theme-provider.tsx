"use client";

// Gère le thème sombre / clair (sombre par défaut), mémorisé dans le navigateur.
import { ThemeProvider as NextThemesProvider } from "next-themes";

export function ThemeProvider(
  props: React.ComponentProps<typeof NextThemesProvider>,
) {
  return <NextThemesProvider {...props} />;
}
