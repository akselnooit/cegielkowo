"use client";

import { useEffect } from "react";

let locks = 0;
let overflowBefore = "";

/**
 * Stops the page from scrolling and returns the way to let it scroll again. Full-screen views can cover
 * each other (photos over the walk-through): the page scrolls again once the last of them is gone, in
 * whatever order they close.
 */
export function lockBodyScroll(): () => void {
  if (locks === 0) {
    overflowBefore = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  locks++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks--;
    if (locks === 0) document.body.style.overflow = overflowBefore;
  };
}

/** Keeps the page behind a full-screen view from scrolling for as long as the view is shown. */
export function useBodyScrollLock(): void {
  useEffect(() => lockBodyScroll(), []);
}
