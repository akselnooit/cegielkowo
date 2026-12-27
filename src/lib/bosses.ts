/**
 * The big creature at the end of a level. Nobody draws them one by one: every level picks a body, something
 * on the head, arms and so on from short lists, and its own colours and size, so there is always a new one,
 * whatever the level. The numbers of choices have no common divisor, which is why the lists only come
 * together in the same way again after 5 × 7 × 4 × 3 levels, and even then in other colours.
 */

export const BOSS_BODIES = ["pumpkin", "tall", "cube", "snowman", "bell"] as const;
export const BOSS_TOPS = ["horns", "antennae", "ears", "mohawk", "flowers", "unicorn", "curls"] as const;
export const BOSS_ARMS = ["hands", "claws", "manyHands", "fins"] as const;
export const BOSS_BACKS = ["spikes", "wings", "petals"] as const;
export const BOSS_MARKS = ["spots", "belly", "stripes"] as const;
export const BOSS_GAITS = ["sway", "hop", "float", "twist"] as const;
/** Two eyes are the most common, but not always. */
const EYES = [2, 3, 1, 2, 5, 2, 1, 4, 2, 3, 2] as const;

/** Degrees between the colours of two bosses in a row: the golden angle never comes back to the same place. */
const COLOUR_STEP = 137.508;

const SMALLEST = 2.7;
/** With a bigger one nobody could tell any more in which lane it stands. */
const BIGGEST = 4.4;
const MOST_POINTS = 15;

export interface BossLook {
  body: (typeof BOSS_BODIES)[number];
  top: (typeof BOSS_TOPS)[number];
  arms: (typeof BOSS_ARMS)[number];
  back: (typeof BOSS_BACKS)[number];
  marks: (typeof BOSS_MARKS)[number];
  /** How it moves. This is only to be looked at, the rules are the same for all. */
  gait: (typeof BOSS_GAITS)[number];
  eyes: number;
  /** Spikes, petals and so on: a boss of a high level has more of everything. */
  points: number;
  /** How many times bigger than a creature of size 1. */
  size: number;
  /** Colours of the body and of what is on it, from 0 to 360. */
  hue: number;
  secondHue: number;
}

const pick = <T>(items: readonly T[], n: number): T => items[n % items.length];

/** Bigger with every level, but by less and less. */
export function bossSize(level: number): number {
  return SMALLEST + ((BIGGEST - SMALLEST) * (level - 1)) / (level + 6);
}

export function bossOf(level: number): BossLook {
  const n = level - 1;
  const hue = (280 + n * COLOUR_STEP) % 360;
  return {
    body: pick(BOSS_BODIES, n),
    top: pick(BOSS_TOPS, n),
    arms: pick(BOSS_ARMS, n),
    back: pick(BOSS_BACKS, n),
    marks: pick(BOSS_MARKS, Math.floor(n / 3)),
    gait: pick(BOSS_GAITS, n + Math.floor(n / 4)),
    eyes: pick(EYES, n),
    points: Math.min(MOST_POINTS, 5 + Math.floor(n / 2)),
    size: bossSize(level),
    hue,
    // Somewhere on the other side of the circle, and not always at the same distance.
    secondHue: (hue + 120 + (n % 5) * 30) % 360,
  };
}
