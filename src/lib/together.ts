/**
 * What players of the same game show each other while they play it at the same time, a few at the most.
 * It is there to be looked at: nothing of it changes the game of anybody else.
 */

import type { Look } from "@/lib/avatar";
import { WEAPONS, type Lane, type WeaponId } from "@/lib/lane-game";
import { KINDS, NEEDS } from "@/lib/pet-care";
import type { Worn } from "@/lib/skins";
import { fieldsOf, isCount } from "@/lib/values";

export type TogetherGame = "pets" | "snakes" | "creatures" | "cars";
export const TOGETHER_GAMES: readonly TogetherGame[] = ["pets", "snakes", "creatures", "cars"];

/** So many play side by side. More would be a crowd on the screen, and work for the phone. */
export const MOST_TOGETHER = 3;

export interface SnakeSight {
  /** The number of the meadow, which decides where its rocks stand. */
  course: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  points: number;
}

export interface CarSight {
  /** The number of the ride, which decides through which place it leads. */
  course: number;
  /** Metres from the slingshot. */
  at: number;
  x: number;
  speed: number;
  slide: number;
  /** How far the slingshot is stretched, from 0 to 1. */
  pull: number;
  state: "waiting" | "rolling" | "over";
  /** Steps of the car owned, because better cars look better. */
  car: number;
}

/** Enough to play the level of somebody else once more on this device, see `lane-echo.ts`. */
export interface LaneSight {
  level: number;
  weapon: WeaponId;
  seed: number;
  /** The squad the level began with, and what has become of it. */
  first: number;
  squad: number;
  power: number;
  time: number;
  lane: Lane;
  state: "resting" | "playing" | "won" | "lost";
}

export interface PetSight {
  /** The pet somebody looks after, or null while they choose one. */
  pet: number | null;
  /** The number of the tool that is touching the pet right now, or null. */
  tool: number | null;
}

export interface Sights {
  pets: PetSight;
  snakes: SnakeSight;
  creatures: LaneSight;
  cars: CarSight;
}
export type Sight = Sights[TogetherGame];

/** Somebody who plays the same game right now. Others learn the name of the village and nothing about the person. */
export interface Companion<S = Sight> {
  /** A number for this visit only. */
  who: number;
  /** From 0 to 2, different for everybody in the group. */
  place: number;
  village: number;
  name: string;
  look: Look;
  worn: Worn;
  /** Null until the first picture of the game has been drawn. */
  sight: S | null;
}

export type TogetherMessage<S = Sight> =
  | { type: "hello"; seat: string; you: Companion<S>; others: Companion<S>[] }
  | { type: "joined"; companion: Companion<S> }
  | { type: "sights"; sights: [who: number, sight: S][] }
  | { type: "left"; who: number };

export function isTogetherGame(value: unknown): value is TogetherGame {
  return TOGETHER_GAMES.includes(value as TogetherGame);
}

const rounded = (value: number) => Math.round(value * 100) / 100;

function isBetween(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && value >= low && value <= high;
}

/** Far above anything that can be reached by playing. */
const MOST = 100_000;
const MOST_COURSES = 2 ** 40;
const MOST_SEED = 2 ** 32;

const PARSERS: { [Game in TogetherGame]: (value: Record<string, unknown>) => Sights[Game] | null } = {
  snakes: ({ course, x, z, heading, speed, points }) =>
    isCount(course, 0, MOST_COURSES) &&
    isBetween(x, -40, 40) &&
    isBetween(z, -40, 40) &&
    isBetween(heading, -MOST, MOST) &&
    isBetween(speed, 0, 40) &&
    isCount(points, 1, MOST)
      ? { course, x: rounded(x), z: rounded(z), heading: rounded(heading), speed: rounded(speed), points }
      : null,
  cars: ({ course, at, x, speed, slide, pull, state, car }) =>
    isCount(course, 0, MOST_COURSES) &&
    isBetween(at, 0, MOST) &&
    isBetween(x, -20, 20) &&
    isBetween(speed, 0, 400) &&
    isBetween(slide, -40, 40) &&
    isBetween(pull, 0, 1) &&
    (state === "waiting" || state === "rolling" || state === "over") &&
    isCount(car, 0, MOST)
      ? {
          course,
          at: rounded(at),
          x: rounded(x),
          speed: rounded(speed),
          slide: rounded(slide),
          pull: rounded(pull),
          state,
          car,
        }
      : null,
  creatures: ({ level, weapon, seed, first, squad, power, time, lane, state }) =>
    isCount(level, 1, MOST) &&
    typeof weapon === "string" &&
    Object.hasOwn(WEAPONS, weapon) &&
    isCount(seed, 0, MOST_SEED) &&
    isCount(first, 1, MOST) &&
    isCount(squad, 0, MOST) &&
    isCount(power, 0, MOST) &&
    isBetween(time, 0, 3_600) &&
    isCount(lane, 0, 2) &&
    (state === "resting" || state === "playing" || state === "won" || state === "lost")
      ? {
          level,
          weapon: weapon as WeaponId,
          seed,
          first,
          squad,
          power,
          time: rounded(time),
          lane: lane as Lane,
          state,
        }
      : null,
  pets: ({ pet, tool }) =>
    (pet === null || isCount(pet, 0, KINDS.length - 1)) && (tool === null || isCount(tool, 0, NEEDS.length - 1))
      ? { pet, tool }
      : null,
};

/** What somebody shows of a game, or null when it makes no sense. */
export function parseSight(game: TogetherGame, value: unknown): Sight | null {
  return PARSERS[game](fieldsOf(value));
}

/** The number others see beside the face of a player: how well it is going right now. */
export function scoreOf(game: TogetherGame, sight: Sight | null): number | null {
  if (!sight || game === "pets") return null;
  if (game === "snakes") return (sight as SnakeSight).points;
  return game === "cars" ? Math.floor((sight as CarSight).at) : (sight as LaneSight).squad;
}

/**
 * The number of the next meadow or road. Whoever is behind goes to where the others are already, and
 * otherwise it is the next one, so that a group stays together and still sees something new.
 */
export function nextCourse(mine: number, others: readonly number[]): number {
  const furthest = Math.max(-1, ...others);
  return furthest > mine ? furthest : mine + 1;
}
