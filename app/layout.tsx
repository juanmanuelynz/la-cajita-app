import type React from "react";
import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Inter, Oswald } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { INSTALL_MARK_SCRIPT } from "@/lib/install-mark";

const inter = Inter({ subsets: ["latin"] });
// Tipografía condensada para el valor de las cartas de Entrenar.
const oswald = Oswald({ subsets: ["latin"], weight: ["600"], variable: "--font-card" });
// Letra del logo "LA CAJITA" (components/logo-type.tsx).
const bebas = Bebas_Neue({ subsets: ["latin"], weight: ["400"], variable: "--font-logo" });

export const metadata: Metadata = {
  title: "La Cajita Poker",
  description: "Aplicación para gestionar partidas de poker y torneos",
  // En metadata (no como <meta> a mano) para que /truco lo pueda reemplazar.
  applicationName: "La Cajita Poker",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "La Cajita Poker",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.png", sizes: "32x32", type: "image/png" },
    ],
    shortcut: "/favicon.png",
    apple: [{ url: "/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "La Cajita Poker",
    title: "La Cajita Poker",
    description: "Aplicación para gestionar partidas de poker y torneos",
  },
  twitter: {
    card: "summary",
    title: "La Cajita Poker",
    description: "Aplicación para gestionar partidas de poker y torneos",
  },
  generator: "v0.dev",
};

export const viewport: Viewport = {
  themeColor: "#1b1718",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* Marca de la app instalada, antes que nada de la app (ver lib/install-mark.ts). */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_MARK_SCRIPT }} />
        {/* PWA Meta Tags */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="La Cajita" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <meta name="msapplication-TileColor" content="#1b1718" />
        <meta name="msapplication-tap-highlight" content="no" />

        {/* Apple Splash Screen */}
        <link rel="apple-touch-startup-image" href="/icon-512.png" />
      </head>
      <body className={`${inter.className} ${oswald.variable} ${bebas.variable}`}>
        {/* Solo modo oscuro: el claro no está trabajado y se sacó el botón
            (1/1/2027). La clave nueva olvida a quien lo tenía en claro. */}
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          forcedTheme="dark"
          storageKey="la-cajita:tema"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
