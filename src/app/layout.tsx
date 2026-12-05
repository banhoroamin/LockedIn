import type { Metadata, Viewport } from "next";
import { Fraunces, Geist_Mono, Instrument_Sans } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { ServiceWorkerRegister } from "@/components/pwa/sw-register";
import { t } from "@/lib/i18n";
import "./globals.css";

// Design « Papier » : Instrument Sans pour le texte, Fraunces (avec empattements) pour les titres.
const instrumentSans = Instrument_Sans({ variable: "--font-sans", subsets: ["latin"] });
const fraunces = Fraunces({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: t("app.name"), template: `%s · ${t("app.name")}` },
  description: t("app.tagline"),
  applicationName: t("app.name"),
  // Réglages pour l'app installée sur iPhone (« Sur l'écran d'accueil »).
  appleWebApp: {
    capable: true,
    title: t("app.name"),
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // l'app occupe tout l'écran, y compris sous l'encoche
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#15130f" },
    { media: "(prefers-color-scheme: light)", color: "#f3ede2" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning : next-themes ajoute la classe "dark" avant React.
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${instrumentSans.variable} ${fraunces.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
