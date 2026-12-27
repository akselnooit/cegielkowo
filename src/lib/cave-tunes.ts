/** The music of the cave: a gallop for the ride in the lift, and a few quiet notes now and then below. */

import { played, type Chord, type Score } from "@/lib/ball-tune";

/** Written like the tune of the ball, see `ball-tune.ts`. */
const RIDE = [
  "A4 - C5 A4 E5 - C5 -",
  "A4 - C5 E5 A5 - E5 -",
  "F5 - E5 D5 C5 - D5 -",
  "E5 - D5 B4 G4 - B4 -",
  "A4 A4 C5 A4 E5 - C5 -",
  "D5 - F5 A5 G5 - F5 -",
  "E5 - G5 E5 C6 - G5 -",
  "B5 - A5 G5 E5 - B4 -",
];
const RIDE_CHORDS: Chord[] = ["Am", "Am", "F", "G", "Am", "Dm", "C", "G"];

/** Four bars of notes and four of silence, so that nobody gets tired of it while building. */
const BELOW = [
  "E5 - - - G5 - - -",
  "C5 - - - D5 - E5 -",
  "A4 - - - C5 - - -",
  "D5 - - - - - - .",
  ". . . . . . . .",
  ". . . . . . . .",
  "G5 - - - E5 - - -",
  "D5 - - - C5 - A4 -",
  "C5 - - - E5 - - -",
  "G4 - - - - - - .",
  ". . . . . . . .",
  ". . . . . . . .",
  ". . . . . . . .",
  ". . . . . . . .",
];
const BELOW_CHORDS: (Chord | null)[] = ["C", "Am", "F", "G", null, null, "Em", "F", "Am", "G", null, null, null, null];

export const RIDE_SCORE: Score = { sounds: played(RIDE, RIDE_CHORDS), beats: RIDE.length * 4, beatSeconds: 60 / 148 };
export const CAVE_SCORE: Score = { sounds: played(BELOW, BELOW_CHORDS, true), beats: BELOW.length * 4, beatSeconds: 60 / 72 };
