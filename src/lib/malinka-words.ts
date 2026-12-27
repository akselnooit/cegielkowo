/** What a device and the server tell each other during a match in Malinka. */

import type { Look } from "@/lib/avatar";
import type { Spot } from "@/lib/cave-grid";
import { ARM_IDS, HOLDABLE, THROW_IDS, isGood, type ArmId, type GoodId, type Held, type Loaded, type ThrowId } from "@/lib/malinka-arms";
import { FIELD } from "@/lib/malinka-ground";
import {
  FIGHTERS,
  SIGNALS,
  type Cannon,
  type Happening,
  type Phase,
  type Report,
  type Score,
  type SignalId,
  type Team,
  type Trial,
  type Triple,
} from "@/lib/malinka-match";
import type { HillRecord } from "@/lib/malinka-record";
import type { LauncherSkin } from "@/lib/skins";
import { fieldsOf, isCount } from "@/lib/values";
import type { Reward } from "@/lib/wallet";

/** Everything the others learn about a person in the match. A place without a person belongs to a robot. */
export interface HillPerson {
  village: number;
  name: string;
  look: Look;
  launcher: LauncherSkin;
  /** From 1 to 10, see `malinka-record.ts`. */
  rank: number;
}

/** What can be in the hands of a figure, as a number in every picture. */
export const HANDS: readonly (ArmId | ThrowId | "cannon")[] = [...ARM_IDS, ...THROW_IDS, "cannon"];

export const FLAG = { stands: 1, scoped: 2, reloads: 4, works: 8, blind: 16, seen: 32, quiet: 64 } as const;

/**
 * Where a figure is: its number, the place in centimetres, turn and tilt in thousandths, how far it is
 * crouched in hundredths, the flags and what is in its hands. Snowmen are not listed.
 */
export type Pose = [who: number, x: number, y: number, z: number, turn: number, tilt: number, crouch: number, flags: number, hands: number];

/** What only the player and nobody else has to know. */
export interface Own {
  /** The figure the player steers: their own, a robot, or null while they watch. */
  drives: number | null;
  warmth: number;
  jacket: number;
  helmet: boolean;
  wrench: boolean;
  money: number;
  long: Loaded | null;
  short: Loaded;
  throws: ThrowId[];
  held: Held;
  hasCannon: boolean;
  /** What the hands could do right here. */
  chance: "plant" | "disarm" | "swap" | null;
  canShop: boolean;
  /** The last shot the server has counted. */
  shot: number;
  epoch: number;
  /** The money of everybody in the team, in the order of their places. */
  purse: number[];
}

/** The whole match as it is right now, for somebody who has just come. */
export interface MatchPicture {
  seed: number;
  level: number;
  time: number;
  phase: Phase;
  until: number;
  round: number;
  game: number;
  wins: [number, number];
  attackers: Team;
  people: (HillPerson | null)[];
  /** Who steers which figure. */
  drivers: (number | null)[];
  scores: Score[];
  /** Those who are snowmen, and where. */
  snowmen: [who: number, at: Triple][];
  cannon: Cannon;
  drops: { id: number; arm: ArmId; at: Triple }[];
  clouds: { id: number; at: Triple; since: number }[];
}

export type HillMessage =
  | { type: "hello"; seat: string; you: number; picture: MatchPicture; record: HillRecord; best: HillBest | null }
  /** Somebody has come, gone or changed sides. `you` is the place of the player from now on. */
  | { type: "people"; you: number; people: (HillPerson | null)[]; level: number }
  | { type: "tick"; time: number; poses: Pose[]; happenings: Happening[]; own?: Own }
  | { type: "scores"; scores: Score[] }
  /** What a round has brought for the village. */
  | { type: "paid"; reward: Reward }
  /** The match is over: how far the player has got now. */
  | { type: "record"; won: boolean; before: HillRecord; record: HillRecord; best: HillBest | null }
  /** The place is given to a robot, because nobody has touched anything for a long time. */
  | { type: "asleep" };

/** The longest jump of all on this hill, with the name of a village as everywhere. */
export interface HillBest {
  name: string;
  /** In metres. */
  jump: number;
}

export type Act =
  | ({ do: "shoot" } & Trial)
  | { do: "take"; held: Held }
  | { do: "reload" }
  | { do: "toss"; turn: number; tilt: number; strength: number }
  | { do: "use" }
  | { do: "rest" }
  | { do: "lay" }
  | { do: "buy"; good: GoodId }
  | { do: "signal"; what: SignalId; at: Triple }
  | { do: "steer"; who: number }
  | { do: "swap" }
  /** The launcher has got another paint, which the server knows already. */
  | { do: "paint" };

/** Everything a device has to tell since the last time, in the order it has happened. */
export interface HillWord {
  steps: Report[];
  acts: Act[];
}

/** One step as a device writes it down: seconds, place, turn, tilt, crouch and two flags. */
export type StepLine = [at: number, x: number, y: number, z: number, turn: number, tilt: number, crouch: number, flags: number];

const MOST_STEPS = 24;
const MOST_ACTS = 40;

const isNumber = (value: unknown, most: number): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= most;
const TURNS = 1_000;
const LONGEST_MATCH = 1e7;

function isPlace(x: unknown, y: unknown, z: unknown): boolean {
  return isNumber(x, 200) && isNumber(y, 200) && isNumber(z, 200) && x >= FIELD.left && x <= FIELD.right && z >= FIELD.back && z <= FIELD.front;
}

function parseStep(value: unknown, epoch: number): Report | null {
  if (!Array.isArray(value) || value.length !== 8) return null;
  const [at, x, y, z, turn, tilt, crouch, flags] = value as unknown[];
  if (!isNumber(at, LONGEST_MATCH) || !isPlace(x, y, z) || !isNumber(turn, TURNS) || !isNumber(tilt, 2) || !isNumber(crouch, 1) || !isCount(flags, 0, 255)) return null;
  return { at, x: x as number, y: y as number, z: z as number, turn, tilt, crouch: Math.max(0, crouch), scoped: (flags & FLAG.scoped) > 0, quiet: (flags & FLAG.quiet) > 0, epoch };
}

function parseAct(value: unknown): Act | null {
  const data = fieldsOf(value);
  const { turn, tilt } = data;
  const isAimed = isNumber(turn, TURNS) && isNumber(tilt, 2);
  switch (data.do) {
    case "shoot":
      return isAimed && isNumber(data.at, LONGEST_MATCH) && isCount(data.number, 1, 1e9) ? { do: "shoot", at: data.at, turn, tilt, number: data.number } : null;
    case "toss":
      return isAimed && isNumber(data.strength, 1) ? { do: "toss", turn, tilt, strength: Math.max(0, data.strength) } : null;
    case "take":
      return HOLDABLE.includes(data.held as Held) ? { do: "take", held: data.held as Held } : null;
    case "buy":
      return isGood(data.good) ? { do: "buy", good: data.good } : null;
    case "signal": {
      const at = data.at;
      if (!SIGNALS.includes(data.what as SignalId) || !Array.isArray(at) || !isPlace(at[0], at[1], at[2])) return null;
      return { do: "signal", what: data.what as SignalId, at: [at[0], at[1], at[2]] };
    }
    case "steer":
      return isCount(data.who, 0, FIGHTERS - 1) ? { do: "steer", who: data.who } : null;
    case "reload":
    case "use":
    case "rest":
    case "lay":
    case "swap":
    case "paint":
      return { do: data.do };
    default:
      return null;
  }
}

/** What a device says, or null when any of it makes no sense. */
export function parseHillWord(value: unknown): HillWord | null {
  const { steps = [], acts = [], epoch = 0 } = fieldsOf(value);
  if (!Array.isArray(steps) || !Array.isArray(acts) || steps.length > MOST_STEPS || acts.length > MOST_ACTS || !isCount(epoch, 0, 1e9)) return null;
  const word = { steps: steps.map((step) => parseStep(step, epoch)), acts: acts.map(parseAct) };
  if (word.steps.includes(null) || word.acts.includes(null)) return null;
  return word as HillWord;
}

/** The place of a pose in metres. */
export function spotOfPose([, x, y, z]: Pose): Spot {
  return { x: x / 100, y: y / 100, z: z / 100 };
}
