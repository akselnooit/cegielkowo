/** How the figure of a player looks. Only numbers of choices, so there is nothing personal in it. */

import { createRandom } from "@/lib/random";
import { fieldsOf, isCount } from "@/lib/values";

export interface Look {
  hat: number;
  hair: number;
  hairColor: number;
  skin: number;
  outfit: number;
}

export type LookPart = keyof Look;

/** How many choices everybody has for every part. The pictures are in `avatar-model.ts`. */
export const LOOK_CHOICES: Record<LookPart, number> = { hat: 8, hair: 5, hairColor: 6, skin: 6, outfit: 8 };
/** Hats that cost gold, see `skins.ts`. They come after those for everybody. */
export const BOUGHT_HATS = ["cook", "pirate", "flowers", "astronaut", "unicorn"] as const;
export const HAT_CHOICES = LOOK_CHOICES.hat + BOUGHT_HATS.length;
/** Every choice there is, also those that have to be bought first. */
export const ALL_CHOICES: Record<LookPart, number> = { ...LOOK_CHOICES, hat: HAT_CHOICES };
export const LOOK_PARTS = Object.keys(LOOK_CHOICES) as LookPart[];

/** A look put together by chance from what is free; the same number always gives the same one. */
export function randomLook(seed: number): Look {
  const random = createRandom(seed);
  // The first numbers of close seeds are close as well.
  for (let i = 0; i < 5; i++) random();
  return Object.fromEntries(LOOK_PARTS.map((part) => [part, Math.floor(random() * LOOK_CHOICES[part])])) as unknown as Look;
}

/** A look from a request or the database, or null when a part is missing or unknown. */
export function parseLook(value: unknown): Look | null {
  const data = fieldsOf(value);
  const complete = LOOK_PARTS.every((part) => isCount(data[part], 0, ALL_CHOICES[part] - 1));
  return complete ? (Object.fromEntries(LOOK_PARTS.map((part) => [part, data[part]])) as unknown as Look) : null;
}

/** The next choice for a part, round and round in both directions. */
export function changedLook(look: Look, part: LookPart, by: 1 | -1): Look {
  const choices = ALL_CHOICES[part];
  return { ...look, [part]: (look[part] + by + choices) % choices };
}
