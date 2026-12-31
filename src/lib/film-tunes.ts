/** The music of the little films. Each is a few bars long and ends with its film. */

import { played, type Score } from "@/lib/ball-tune";
import type { FilmId } from "@/lib/films";

/** Written like the tune of the ball, see `ball-tune.ts`. */
const ON_THE_ROAD = ["G5 - E5 G5 C6 - G5 -", "A5 - F5 A5 C6 - A5 -", "B5 G5 B5 D6 B5 - G5 -", "C6 - G5 E5 C6 - - ."];
const FANFARE = ["C5 C5 C5 E5 G5 - E5 -", "F5 F5 F5 A5 C6 - A5 -", "G5 G5 B5 D6 - B5 D6 -", "C6 - - - C6 - - ."];
const SHORT_FANFARE = ["C5 C5 E5 G5 C6 - G5 -", "A5 - B5 - C6 - - .", ". . . . . . . ."];
const DUEL = ["A4 - A4 A4 C5 - A4 -", "D5 - C5 - E5 - - -", "A4 - A4 A4 E5 - C5 -", "E5 - G5 - A5 - - ."];
const MUSIC_BOX = ["E5 G5 C6 - B5 G5 E5 -", "F5 A5 C6 - D6 C6 A5 -", "G5 B5 D6 - B5 - G5 -", "C6 - E5 G5 C6 - - ."];

/** Goes round and round while the creatures tell their story. */
const STORY = [
  "E5 - G5 - C6 - G5 -", "A5 - F5 - A5 - . .", "G5 - E5 - G5 - C6 -", "D5 - E5 - D5 - . .",
  "E5 - G5 - C6 - E6 -", "D6 - C6 - A5 - . .", "G5 - A5 - G5 - E5 -", "D5 - B4 - C5 - . .",
];

const scoreOf = (bars: readonly string[], chords: Parameters<typeof played>[1], beatsAMinute: number, isQuiet = false): Score => ({
  sounds: played(bars, chords, isQuiet),
  beats: bars.length * 4,
  beatSeconds: 60 / beatsAMinute,
});

export const WELCOME_SCORE = scoreOf(STORY, ["C", "F", "C", "G", "C", "F", "G", "C"], 116);

/** In a replay one hears what has happened, and the ball has music of its own. */
export const FILM_SCORES: Partial<Record<FilmId, Score>> = {
  trade: scoreOf(ON_THE_ROAD, ["C", "F", "G", "C"], 127),
  castle: scoreOf(FANFARE, ["C", "F", "G", "C"], 138),
  rocket: scoreOf(FANFARE, ["C", "F", "G", "C"], 112),
  built: scoreOf(SHORT_FANFARE, ["C", "F", null], 138),
  arena: scoreOf(DUEL, ["Am", "F", "Am", "Em"], 132),
  palace: scoreOf(MUSIC_BOX, ["C", "F", "G", "C"], 132, true),
};
