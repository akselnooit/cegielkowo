/** The music of the ball, written down as notes. It was made for this game and goes round and round. */

/** Eight eighths in every bar: a note begins, "-" lets it sound on, "." is silence. */
const MELODY = [
  "E5 - G5 E5 C5 - E5 -",
  "D5 - G5 D5 B4 - D5 -",
  "C5 - E5 C5 A4 - C5 E5",
  "F5 - E5 D5 C5 - - .",
  "E5 - G5 E5 C6 - G5 -",
  "B5 - A5 G5 D5 - G5 -",
  "A5 - G5 F5 E5 - D5 -",
  "C5 - E5 G5 C6 - - .",
  "A5 A5 - F5 A5 - C6 -",
  "B5 B5 - G5 B5 - D6 -",
  "G5 G5 - E5 G5 - B5 -",
  "A5 - C6 B5 A5 - E5 -",
  "F5 F5 - A5 C6 - A5 -",
  "G5 G5 - B5 D6 - B5 -",
  "C6 - B5 C6 D6 - C6 -",
  "B5 - A5 B5 G5 - - .",
];
const CHORDS = ["C", "G", "Am", "F", "C", "G", "F", "C", "F", "G", "Em", "Am", "F", "G", "C", "G"] as const;

/** Each chord from its bass upwards. */
const CHORD_NOTES: Record<(typeof CHORDS)[number], [string, string, string]> = {
  C: ["C3", "E4", "G4"],
  G: ["G2", "D4", "B4"],
  Am: ["A2", "E4", "C5"],
  F: ["F2", "C4", "A4"],
  Em: ["E2", "G4", "B4"],
};

const STEPS: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

/** The pitch of a note such as "A4", which is 440. */
export function pitchOf(note: string): number {
  const match = /^([A-G])(\d)$/.exec(note);
  if (!match) throw new Error(`no note: ${note}`);
  return 440 * 2 ** ((STEPS[match[1]] + (Number(match[2]) - 4) * 12) / 12);
}

export type Voice = "melody" | "bass" | "chord" | "kick" | "clap" | "hat";

export interface Sound {
  voice: Voice;
  /** When it begins and how long it lasts, in beats. */
  at: number;
  length: number;
  pitch: number;
}

export const TUNE_BEATS = MELODY.length * 4;

/** Everything that sounds in one round of the tune, in the order it begins. */
export function tune(): Sound[] {
  const sounds: Sound[] = [];
  MELODY.forEach((bar, number) => {
    const start = number * 4;
    const notes = bar.split(" ");
    notes.forEach((note, i) => {
      if (note === "-" || note === ".") return;
      let length = 1;
      while (notes[i + length] === "-") length++;
      sounds.push({ voice: "melody", at: start + i / 2, length: length / 2, pitch: pitchOf(note) });
    });
    const [bass, ...chord] = CHORD_NOTES[CHORDS[number]].map(pitchOf);
    for (const beat of [0, 1.5, 2, 3.5]) sounds.push({ voice: "bass", at: start + beat, length: 0.5, pitch: bass * (beat % 1 ? 2 : 1) });
    for (let beat = 0; beat < 4; beat++) {
      for (const pitch of chord) sounds.push({ voice: "chord", at: start + beat + 0.5, length: 0.35, pitch });
      sounds.push({ voice: "kick", at: start + beat, length: 0.3, pitch: 110 });
      sounds.push({ voice: "hat", at: start + beat + 0.5, length: 0.08, pitch: 7000 });
      if (beat % 2 === 1) sounds.push({ voice: "clap", at: start + beat, length: 0.16, pitch: 1800 });
    }
  });
  return sounds.sort((a, b) => a.at - b.at);
}
