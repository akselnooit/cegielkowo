/** Loads a page from scratch. Used when somebody else begins to play, so that nothing of the time before is left. */
export function leaveTo(path: "/" | "/login" | "/profiles"): void {
  window.location.replace(path);
}
