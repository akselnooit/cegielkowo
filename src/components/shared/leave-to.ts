/** Loads a page from scratch. Used around signing in and out, so that nothing of the time before is left. */
export function leaveTo(path: "/" | "/login" | "/start" | "/move-in"): void {
  window.location.replace(path);
}
