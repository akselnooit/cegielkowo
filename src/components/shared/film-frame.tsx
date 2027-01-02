"use client";

import { FastForward, Repeat } from "lucide-react";
import { pl } from "@/i18n/pl";
import type { FilmId } from "@/lib/films";

/**
 * Around a little film: two dark bars as in the cinema instead of all the buttons, and one button for whoever
 * wants to go on. As in the lift a finger anywhere on the picture makes everything faster.
 */
export function FilmFrame({ film, onHurry }: { film: FilmId; onHurry: (isHurried: boolean) => void }) {
  const text = pl.films;
  const bar = "absolute inset-x-0 h-[7%] bg-shade";
  return (
    <section
      data-menu
      aria-label={text[film]}
      className="absolute inset-0 z-30 touch-none"
      onPointerDown={() => onHurry(true)}
      onPointerUp={() => onHurry(false)}
      onPointerCancel={() => onHurry(false)}
      onPointerLeave={() => onHurry(false)}
    >
      <div aria-hidden="true" className={`${bar} top-0 film-bar-top`} />
      <div aria-hidden="true" className={`${bar} bottom-0 film-bar-bottom`} />
      <p role="status" className="sr-only">
        {text[film]}
      </p>
      {film === "replay" && (
        <span
          aria-hidden="true"
          className="absolute left-[calc(env(safe-area-inset-left)+0.75rem)] top-[calc(7%+0.75rem)] w-14 h-14 rounded-full bg-terracotta text-paper shadow-card inline-flex items-center justify-center"
        >
          <Repeat className="w-8 h-8 animate-pulse" />
        </span>
      )}
      <button
        type="button"
        aria-label={text.faster}
        onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && onHurry(true)}
        onKeyUp={() => onHurry(false)}
        className="absolute right-[calc(env(safe-area-inset-right)+0.75rem)] bottom-[calc(7%+0.75rem)] w-16 h-16 rounded-full bg-sage text-paper shadow-card inline-flex items-center justify-center active:scale-90 transition-transform"
      >
        <FastForward className="w-9 h-9 fill-current" />
      </button>
    </section>
  );
}
