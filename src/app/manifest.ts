import type { MetadataRoute } from "next";
import { pl } from "@/i18n/pl";

/** Lets the game be put on the home screen of a phone and start like any other app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: pl.title,
    short_name: pl.title,
    description: pl.description,
    lang: "pl",
    start_url: "/",
    display: "standalone",
    background_color: "#A9C88B",
    theme_color: "#A9C88B",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
