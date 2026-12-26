import { useEffect } from "react";
import { useBodyScrollLock } from "@/components/shared/use-body-scroll-lock";

/**
 * Makes the page behave like a game and not like a document while a game is open: it does not scroll, and
 * holding or pinching with the fingers neither selects text, nor opens a menu, nor zooms the page.
 */
export function useGameSurface(): void {
  useBodyScrollLock();
  useEffect(() => {
    const root = document.documentElement;
    const refuse = (event: Event) => event.preventDefault();
    // Safari starts its text selection from a long touch even where nothing can be selected. Buttons and
    // links are left alone, because without this touch they would not be pressed.
    const refuseOnPicture = (event: Event) => {
      if (event.target instanceof HTMLCanvasElement && event.cancelable) event.preventDefault();
    };
    root.classList.add("game-surface");
    const kinds = ["selectstart", "contextmenu", "dragstart", "gesturestart", "gesturechange"];
    for (const kind of kinds) document.addEventListener(kind, refuse, { passive: false });
    document.addEventListener("touchstart", refuseOnPicture, { passive: false });
    return () => {
      root.classList.remove("game-surface");
      for (const kind of kinds) document.removeEventListener(kind, refuse);
      document.removeEventListener("touchstart", refuseOnPicture);
    };
  }, []);
}
