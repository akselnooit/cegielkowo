/** What players who are in the world at the same time tell each other. */

import { EMOTES, isAct, type ActId } from "@/lib/avatar-moves";
import type { Look } from "@/lib/avatar";
import type { TogetherGame } from "@/lib/together";
import { fieldsOf, isCount } from "@/lib/values";

/** Where somebody is, where they look and how fast they walk. */
export interface Step {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

/** Somebody on foot in the world. Others learn the name of the village and nothing about the person. */
export interface Person {
  /** A number for this visit only. */
  who: number;
  village: number;
  name: string;
  look: Look;
  step: Step;
}

/** Somebody who plays right now, wherever that is, for the list beside the map. */
export interface Present {
  village: number;
  name: string;
  look: Look;
  /** On foot in the world, looking at it from above, or in a game. */
  doing: "walking" | "looking" | TogetherGame;
  /** The number of the figure for those on foot. */
  who: number | null;
}

/** The list ends here; the number of players goes on. */
export const MOST_HERE = 30;

export type LiveMessage =
  | { type: "hello"; seat: string; you: number; people: Person[] }
  | { type: "joined"; person: Person }
  | { type: "steps"; steps: [who: number, step: Step][] }
  | { type: "act"; who: number; act: ActId }
  | { type: "emote"; who: number; emote: number }
  | { type: "left"; who: number }
  | { type: "here"; count: number; here: Present[] };

export type LiveWord = { step: Step } | { act: ActId } | { emote: number } | { leave: true };

/** Far beyond the last village that anybody will ever reach on foot. */
const EDGE_OF_THE_WORLD = 100_000;

const rounded = (value: number) => Math.round(value * 100) / 100;

/** What somebody says about themselves, or null when it makes no sense. */
export function parseWord(value: unknown): LiveWord | null {
  const { step, act, emote, leave } = fieldsOf(value);
  if (leave === true) return { leave };
  if (isAct(act)) return { act };
  if (isCount(emote, 0, EMOTES.length - 1)) return { emote };
  const { x, z, heading, speed } = fieldsOf(step);
  const numbers = [x, z, heading, speed];
  if (!numbers.every((number) => typeof number === "number" && Math.abs(number) < EDGE_OF_THE_WORLD)) return null;
  const [px, pz, turn, pace] = (numbers as number[]).map(rounded);
  return { step: { x: px, z: pz, heading: turn, speed: Math.min(10, Math.max(0, pace)) } };
}
