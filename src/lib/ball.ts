/** The ball of the princesses: whoever meets another one is taken there, and everybody dances for themselves. */

/** So close two of them have to come for the ball to begin. */
export const MEETING = 4.5;
/** Whoever has left a ball has to go this far away from the others first, so that nobody is taken back at once. */
export const PARTING = MEETING * 2;
export const MOST_DANCERS = 8;

export const BEATS_A_MINUTE = 112;
export const BEAT_SECONDS = 60 / BEATS_A_MINUTE;

export type DanceId = "twirl" | "sway" | "clap" | "kick" | "wiggle" | "bow";
export const DANCES: readonly DanceId[] = ["twirl", "sway", "clap", "kick", "wiggle", "bow"];
/** Every dance takes four beats. */
export const DANCE_SECONDS = 4 * BEAT_SECONDS;

export function isDance(value: unknown): value is DanceId {
  return DANCES.includes(value as DanceId);
}

/** Who dances on which spot. */
export type Dancers = [who: number, spot: number][];

/**
 * The spots on the floor, the best ones first. They are an arm apart, everybody looks to the front, and all
 * of them fit on a phone that is held upright.
 */
export function spotAt(spot: number): { x: number; z: number } {
  const [x, z] = [[-0.85, 0.6], [0.85, 0.6], [0, -0.9], [-1.75, -0.9], [1.75, -0.9], [-0.9, -2.3], [0.9, -2.3], [0, 2]][spot % MOST_DANCERS];
  return { x, z };
}

/** How exactly a moment is on a beat: 1 on it, 0 between two. */
export function onBeat(seconds: number): number {
  const away = Math.abs(seconds / BEAT_SECONDS - Math.round(seconds / BEAT_SECONDS));
  return 1 - away * 2;
}

/** From here on somebody has hit the beat. Small children are allowed to be a little late. */
export const GOOD_BEAT = 0.45;
