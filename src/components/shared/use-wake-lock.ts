import { useEffect } from "react";

/** Keeps the screen on for as long as it is wanted. Whoever only watches for a moment touches nothing, and a phone would go to sleep. */
export function useWakeLock(isWanted: boolean): void {
  useEffect(() => {
    if (!isWanted) return;
    let lock: WakeLockSentinel | null = null;
    let isOver = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        // The browser takes it back whenever the page is out of sight, so it is asked for again afterwards.
        const next = await navigator.wakeLock?.request("screen");
        if (isOver) void next?.release();
        else lock = next ?? null;
      } catch {
        // A phone with an almost empty battery says no, and that is fine.
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      isOver = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [isWanted]);
}
