/** The film of the ride down into the cave: how deep the lift is at every moment, and how much it shakes. */

/** Seconds through the earth, and then from the ceiling of the cave down to its ground. */
export const EARTH_SECONDS = 7.2;
export const CAVE_SECONDS = 3.8;
/** The way up is not worth a long film. */
export const UP_SECONDS = 2.6;
/** Metres from the village down to the cave, for the sign in the lift. */
export const DEEPEST = 500;

/** The lift starts with a jolt after a moment and takes so long to get to its full speed. */
const START = 0.7;
const SPEEDING_UP = 2.2;
/** Something is in the way of the lift: when, and how hard it hits. */
export const JOLTS = [
  { at: START, force: 0.7 },
  { at: 3.3, force: 0.85 },
  { at: 5, force: 1 },
  { at: 6.2, force: 0.8 },
] as const;

/** How fast the lift is, from 0 to 1. */
export function paceAt(seconds: number): number {
  return Math.min(1, Math.max(0, (seconds - START) / SPEEDING_UP));
}

/** How much of the way through the earth is done, from 0 to 1. */
export function sunkAt(seconds: number): number {
  const whole = EARTH_SECONDS - START - SPEEDING_UP / 2;
  const faster = Math.min(SPEEDING_UP, Math.max(0, seconds - START));
  const steady = Math.max(0, seconds - START - SPEEDING_UP);
  return Math.min(1, ((faster * faster) / (2 * SPEEDING_UP) + steady) / whole);
}

/** How much the lift shakes, from 0 to 1: a little all the time, and hard after every jolt. */
export function shakeAt(seconds: number): number {
  const jolts = JOLTS.reduce((sum, { at, force }) => sum + (seconds < at ? 0 : force * Math.exp((at - seconds) * 5)), 0);
  return Math.min(1, paceAt(seconds) * 0.16 + jolts);
}

/** How high over the ground of the cave the lift is after some seconds, from 1 at the ceiling to 0. It lands softly. */
export function heightAt(seconds: number): number {
  const left = 1 - Math.min(1, Math.max(0, seconds / CAVE_SECONDS));
  return left * left * (1.6 - 0.6 * left);
}

/** The same on the way up: slowly at first and then faster. */
export function risenAt(seconds: number): number {
  const share = Math.min(1, Math.max(0, seconds / UP_SECONDS));
  return share * share;
}
