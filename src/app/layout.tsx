import type { Metadata, Viewport } from "next";
import { pl } from "@/i18n/pl";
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
