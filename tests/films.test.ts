import { describe, expect, it } from "vitest";
import { FILM_SCORES } from "@/lib/film-tunes";
import { FILM_SECONDS, filmOfBuilding, isWorthWatching, parseFilmLog, withFilm } from "@/lib/films";
import { BUILDING_IDS, HIGHEST_FLOOR } from "@/lib/village";

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

describe("when a film is shown", () => {
  it("shows it the first time, and then not again for a while", () => {
    expect(isWorthWatching({}, "trade", 7, NOW)).toBe(true);
    const log = withFilm({}, "trade", 7, NOW);
    expect(isWorthWatching(log, "trade", 7, NOW + MINUTE)).toBe(false);
    expect(isWorthWatching(log, "trade", 7, NOW + 61 * MINUTE)).toBe(true);
  });

  it("tells one village, and one step of a castle, from another", () => {
    const log = withFilm(withFilm({}, "trade", 7, NOW), "castle", "castle1", NOW);
    expect(isWorthWatching(log, "trade", 8, NOW)).toBe(true);
    expect(isWorthWatching(log, "castle", "castle2", NOW)).toBe(true);
    expect(isWorthWatching(log, "arena", "", NOW)).toBe(true);
  });

  it("shows a fight again sooner, but not after every single one", () => {
    const log = withFilm({}, "replay", "", NOW);
    expect(isWorthWatching(log, "replay", "", NOW + 10_000)).toBe(false);
    expect(isWorthWatching(log, "replay", "", NOW + MINUTE)).toBe(true);
  });

  it("is not confused by a clock that was put back, nor by a memory that makes no sense", () => {
    expect(isWorthWatching(withFilm({}, "trade", 7, NOW), "trade", 7, NOW - MINUTE)).toBe(true);
    for (const broken of [null, 5, "x", [], { "trade/7": "soon" }]) expect(parseFilmLog(broken)).toEqual({});
    expect(parseFilmLog({ "trade/7": NOW })).toEqual({ "trade/7": NOW });
  });

  it("does not remember more and more", () => {
    let log = {};
    for (let village = 0; village < 500; village++) log = withFilm(log, "trade", village, NOW + village);
    expect(Object.keys(log).length).toBeLessThanOrEqual(40);
    expect(isWorthWatching(log, "trade", 499, NOW + 500)).toBe(false);
  });
});

describe("what is worth a film", () => {
  it("is every step of a castle, the last one of everything else, and the first one that opens something", () => {
    for (let floor = 1; floor <= HIGHEST_FLOOR; floor++) expect(filmOfBuilding("castle", floor)).toBe("castle");
    for (const building of BUILDING_IDS) {
      expect(filmOfBuilding(building, 0)).toBeNull();
      expect(filmOfBuilding(building, HIGHEST_FLOOR), building).not.toBeNull();
    }
    expect(filmOfBuilding("rocket", HIGHEST_FLOOR)).toBe("rocket");
    for (const opener of ["market", "mine", "palace", "barracks", "range"] as const) expect(filmOfBuilding(opener, 1)).toBe("built");
    for (const small of ["garden", "trees", "school", "rocket"] as const) expect(filmOfBuilding(small, 1)).toBeNull();
    expect(filmOfBuilding("market", 2)).toBeNull();
  });

  it("is short, so that nobody has to wait long for the game", () => {
    for (const seconds of Object.values(FILM_SECONDS)) {
      expect(seconds).toBeGreaterThan(3);
      expect(seconds).toBeLessThan(9);
    }
  });
});

describe("the music of the films", () => {
  it("is in the order it is written, and lasts until the film is over", () => {
    for (const [id, score] of Object.entries(FILM_SCORES)) {
      const { sounds, beats, beatSeconds } = score;
      expect(sounds.every(({ at }, i) => i === 0 || at >= sounds[i - 1].at)).toBe(true);
      expect(sounds.at(-1)!.at).toBeLessThan(beats);
      // It would begin anew otherwise.
      expect(beats * beatSeconds, id).toBeGreaterThan(FILM_SECONDS[id as keyof typeof FILM_SECONDS]);
    }
  });
});
