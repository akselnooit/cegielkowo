import type { Metadata, Viewport } from "next";
import { Controller } from "@/components/shared/controller";
import { pl } from "@/i18n/pl";
import { THEME_OF } from "@/lib/themes";
import { currentPlayer } from "@/server/auth/session";
import { realmOf } from "@/server/villages";
import "./globals.css";

export const metadata: Metadata = {
  title: pl.title,
  description: pl.description,
  applicationName: pl.title,
  appleWebApp: { capable: true, statusBarStyle: "default", title: pl.title },
  // The village of a child is not a page for a search engine.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#A9C88B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Every page comes in the style of the realm the player is in. */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const playerId = await currentPlayer();
  const theme = playerId === null ? "classic" : THEME_OF[await realmOf(playerId)];
  return (
    <html lang="pl" data-theme={theme === "classic" ? undefined : theme}>
      <body>
        {children}
        <Controller />
      </body>
    </html>
  );
}
