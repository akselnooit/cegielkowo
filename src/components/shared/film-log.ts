import { isWorthWatching, parseFilmLog, withFilm, type RareFilm } from "@/lib/films";
import { readStored, store } from "@/lib/storage";

const SEEN = "cegielkowo_films";

/**
 * Whether a film shall be shown now, and if so it counts as seen. Never for somebody who has told their device
 * that moving pictures do them no good.
 */
export function takeFilm(id: RareFilm, about: string | number = ""): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const [log, now] = [parseFilmLog(readStored(SEEN)), Date.now()];
  if (!isWorthWatching(log, id, about, now)) return false;
  store(SEEN, withFilm(log, id, about, now));
  return true;
}
