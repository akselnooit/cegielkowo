/** The music for the ride up to the ski jump, in the scale the people of the mountains sing in. */

import { played, type Chord, type Score } from "@/lib/ball-tune";

/** Written like the tune of the ball, see `ball-tune.ts`. It was made for this game. */
const RIDE = [
  "F5 A5 C6 - B5 A5 G5 -",
  "A5 - F5 - C5 - - .",
  "F5 A5 C6 - D6 C6 B5 A5",
  "G5 - A5 - F5 - - .",
  "A5 C6 D6 - C6 B5 A5 G5",
  "B5 - G5 - D5 - - .",
  "C6 B5 A5 G5 A5 F5 G5 E5",
  "F5 - F5 F5 F5 - - .",
  "C5 F5 F5 G5 A5 - F5 -",
  "B4 D5 G5 - B5 - G5 -",
  "C5 F5 F5 G5 A5 B5 C6 -",
  "D6 - B5 - G5 - - .",
  "F5 F5 A5 C6 B5 G5 B5 D6",
  "C6 A5 B5 G5 A5 F5 G5 E5",
  "F5 A5 G5 B5 A5 F5 E5 G5",
  "F5 - F5 F5 F5 - - .",
];
const CHORDS: Chord[] = ["F", "F", "F", "F", "F", "G", "C", "F", "F", "G", "F", "G", "F", "Am", "F", "F"];

export const HILL_SCORE: Score = { sounds: played(RIDE, CHORDS), beats: RIDE.length * 4, beatSeconds: 60 / 134 };
