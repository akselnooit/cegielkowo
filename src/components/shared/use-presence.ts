import { useEffect, useRef } from "react";
import { ask } from "@/components/shared/ask";
import type { Home } from "@/lib/world-view";

/** Often enough for the wagons to stay fast, see `PRESENCE_SECONDS`. */
const BEAT = 30_000;
/** A device nobody has touched for this long lies around somewhere. */
const PATIENCE = 180_000;

/**
 * Tells the server that somebody is playing, so that the wagons of the village hurry. With `onHome` it
 * also brings the latest state of the village, and goes on looking at it while the device lies around.
 */
export function usePresence(onHome?: (home: Home | null) => void): void {
  const live = useRef(onHome);
  useEffect(() => {
    live.current = onHome;
  }, [onHome]);

  useEffect(() => {
    let touched = Date.now();
    const touch = () => {
      touched = Date.now();
    };
    const beat = async () => {
      if (document.visibilityState !== "visible") return;
      const playing = Date.now() - touched < PATIENCE;
      if (!playing && !live.current) return;
      const answer = await ask("/api/village", playing ? { action: "playing" } : undefined);
      live.current?.(answer.ok ? (answer.data.home as Home) : null);
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      touch();
      void beat();
    };
    const first = window.setTimeout(beat, 0);
    const timer = window.setInterval(beat, BEAT);
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);
}
