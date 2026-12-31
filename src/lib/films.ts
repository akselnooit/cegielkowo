/**
 * The little films of the game: what is worth one, how long it takes and when it is shown. A film only shows
 * what has just happened in a nicer way. It pays nothing, and whoever does the same thing again soon does not
 * have to watch it again.
 */

import { fieldsOf } from "@/lib/values";
import { HIGHEST_FLOOR, type BuildingId } from "@/lib/village";

/** The first wagon to a village, a castle, a rocket, any other big building, both realms, the ball, and a fight once more. */
export type RareFilm = "trade" | "castle" | "rocket" | "built" | "arena" | "palace" | "ball" | "replay";
/** Besides those there is the story for somebody new, see `welcome.ts`. */
export type FilmId = RareFilm | "welcome";

/** Seconds from the beginning to the end. A replay is as long as what it shows. */
export const FILM_SECONDS: Record<Exclude<RareFilm, "replay">, number> = {
  trade: 7.4,
  castle: 6.6,
  rocket: 8.2,
  built: 4.6,
  arena: 6.8,
  palace: 6.8,
  ball: 4.2,
};

/** Whoever holds the button wants to go on, so everything goes that much faster. */
export const FILM_HURRY = 4;

const HOUR = 3_600_000;
/** Milliseconds until the same film about the same thing is shown again. */
const REST: Record<RareFilm, number> = {
  trade: HOUR,
  castle: HOUR,
  rocket: HOUR,
  built: HOUR,
  arena: HOUR,
  palace: HOUR,
  ball: HOUR,
  replay: 30_000,
};
/** A device remembers only the latest ones. */
const MOST_KEPT = 40;

/** When this device has shown which film for the last time. */
export type FilmLog = Readonly<Record<string, number>>;

/** `about` tells one thing from another: every village one trades with, and every step of a castle, has a film of its own. */
const keyOf = (id: RareFilm, about: string | number) => `${id}/${about}`;

export function parseFilmLog(value: unknown): FilmLog {
  return Object.fromEntries(Object.entries(fieldsOf(value)).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
}

export function isWorthWatching(log: FilmLog, id: RareFilm, about: string | number, now: number): boolean {
  const at = log[keyOf(id, about)];
  // A clock that was put back must not hide a film for years.
  return at === undefined || now < at || now - at >= REST[id];
}

/** The log after a film was shown. */
export function withFilm(log: FilmLog, id: RareFilm, about: string | number, now: number): FilmLog {
  const kept = Object.entries({ ...log, [keyOf(id, about)]: now })
    .sort(([, a], [, b]) => b - a)
    .slice(0, MOST_KEPT);
  return Object.fromEntries(kept);
}

/** Buildings whose first step already opens something new. */
const OPENERS: readonly BuildingId[] = ["market", "mine", "palace", "barracks"];

/** The film for a building that has just reached a step, or null when it is one of the many small ones. */
export function filmOfBuilding(building: BuildingId, floor: number): "castle" | "rocket" | "built" | null {
  if (floor < 1) return null;
  if (building === "castle") return "castle";
  if (building === "rocket" && floor === HIGHEST_FLOOR) return "rocket";
  return floor === HIGHEST_FLOOR || (floor === 1 && OPENERS.includes(building)) ? "built" : null;
}
