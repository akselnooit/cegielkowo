/** What the cave is made of, and what one can build with down there. */

import type { Wallet } from "@/lib/wallet";

export const AIR = 0;
/** The outer walls and the floor of the cave. Nobody gets through them. */
export const ROCK = 1;
export const WATER = 2;

interface MaterialPlan {
  /** Written down with everything that is built, so a number never gets another meaning. */
  number: number;
  /** What a pack costs. Everything without a price has to be dug out of the cave. */
  price?: Partial<Wallet>;
  /** So many wait in the bag of somebody who comes for the first time. */
  first?: number;
  /** One can look through it. */
  isClear?: true;
  /** It shines, and its light reaches so many blocks far. */
  light?: number;
}

const PLANS = {
  moss: { number: 3 },
  soil: { number: 4 },
  stone: { number: 5 },
  sand: { number: 6 },
  wood: { number: 7 },
  leaves: { number: 8 },
  mushroom: { number: 9 },
  stem: { number: 10 },
  azure: { number: 11, light: 6 },
  rose: { number: 12, light: 6 },
  lime: { number: 13, light: 6 },

  planks: { number: 20, price: { bricks: 2 }, first: 40 },
  brick: { number: 21, price: { bricks: 2 }, first: 40 },
  masonry: { number: 22, price: { bricks: 2 } },
  tiles: { number: 23, price: { bricks: 2 }, first: 20 },
  glass: { number: 24, price: { bricks: 4 }, first: 10, isClear: true },
  lamp: { number: 25, price: { bricks: 4 }, first: 5, light: 10 },
  trampoline: { number: 26, price: { bricks: 10 }, first: 1 },
  gold: { number: 27, price: { gold: 60 } },

  white: { number: 30, price: { bricks: 2 } },
  red: { number: 31, price: { bricks: 2 } },
  orange: { number: 32, price: { bricks: 2 } },
  yellow: { number: 33, price: { bricks: 2 } },
  green: { number: 34, price: { bricks: 2 } },
  blue: { number: 35, price: { bricks: 2 } },
  violet: { number: 36, price: { bricks: 2 } },
  pink: { number: 37, price: { bricks: 2 } },
  black: { number: 38, price: { bricks: 2 } },
} as const satisfies Record<string, MaterialPlan>;

/** Everything that fits into a bag. */
export type Material = keyof typeof PLANS;
export const MATERIALS = Object.keys(PLANS) as Material[];
/** Blocks in a pack. */
export const PACK = 20;

/** The number of every material, to build with in the code: `BLOCK.moss`. */
export const BLOCK = Object.fromEntries(MATERIALS.map((id) => [id, PLANS[id].number])) as Record<Material, number>;

const planOf = (material: Material): MaterialPlan => PLANS[material];
/** One more than the highest number of a block. */
const COUNT = Math.max(...Object.values(BLOCK)) + 1;
const NAMES: (Material | null)[] = Array.from({ length: COUNT }, () => null);
/** How far the light of a block reaches; 0 for almost all of them. */
export const LIGHTS = new Uint8Array(COUNT);
for (const id of MATERIALS) {
  NAMES[BLOCK[id]] = id;
  LIGHTS[BLOCK[id]] = planOf(id).light ?? 0;
}

export function isMaterial(value: unknown): value is Material {
  return typeof value === "string" && Object.hasOwn(PLANS, value);
}

/** What a block is made of, or null for air, water, rock and numbers that mean nothing. */
export function materialOf(block: number): Material | null {
  return NAMES[block] ?? null;
}

export function priceOf(material: Material): Partial<Wallet> | null {
  return planOf(material).price ?? null;
}

/** How many of a material a newcomer gets. */
export function firstOf(material: Material): number {
  return planOf(material).first ?? 0;
}

/** Whether a block stops somebody who walks against it. */
export function isSolid(block: number): boolean {
  return block !== AIR && block !== WATER;
}

/** Whether nothing can be seen of what is behind a block. */
export function hides(block: number): boolean {
  return block !== AIR && block !== WATER && block !== BLOCK.glass;
}
