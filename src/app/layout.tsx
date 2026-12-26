import type { Metadata, Viewport } from "next";
import { pl } from "@/i18n/pl";
import { THEMES, THEME_KEY } from "@/lib/themes";
import "./globals.css";

/**
 * Puts the style of this device on the page before anything is painted. The server does not know it and
 * is not told.
 */
const DRESS = `try{var t=JSON.parse(localStorage.getItem(${JSON.stringify(THEME_KEY)}));${JSON.stringify(THEMES.slice(1))}.includes(t)&&(document.documentElement.dataset.theme=t)}catch(e){}`;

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: DRESS }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
