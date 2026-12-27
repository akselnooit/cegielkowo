/**
 * What a player has in the cave: a bag with blocks, and a flag to come back to. Blocks never come from
 * nothing. They are dug out of the cave, or they come from above for bricks, and there is no way back.
 */

import { MATERIALS, PACK, firstOf, isMaterial, priceOf, type Material } from "@/lib/cave-blocks";
import { CAVE_HEIGHT, CAVE_SIDE, type Spot } from "@/lib/cave-grid";
import { countOr, fieldsOf } from "@/lib/values";
import type { Wallet } from "@/lib/wallet";

export type Bag = Partial<Record<Material, number>>;

export interface Kit {
  bag: Bag;
  /** Where the player wants to jump back to, or null. */
  flag: Spot | null;
}

/** Enough for a small house, so that everybody can begin at once. */
export const FIRST_KIT: Kit = {
  bag: Object.fromEntries(MATERIALS.filter((id) => firstOf(id) > 0).map((id) => [id, firstOf(id)])),
  flag: null,
};

export function countIn(bag: Bag, material: Material): number {
  return bag[material] ?? 0;
}

/** The bag after something was put in or taken out. */
export function changedBag(bag: Bag, material: Material, by: number): Bag {
  return { ...bag, [material]: countIn(bag, material) + by };
}

/** So many materials are at hand beside the pickaxe; everything else is in the bag. */
export const SLOTS = 4;
/** What a newcomer finds there: something for the walls, the roof, a window and the light. */
const FIRST_SLOTS: readonly Material[] = ["planks", "brick", "tiles", "lamp"];

/**
 * What is at hand. Something that was just chosen comes in, and so does what was dug out for the first time
 * when there is a place without anything left. Everything else stays where it is, because children remember
 * the places and not the names.
 */
export function chooseSlots(known: readonly Material[], bag: Bag, chosen: Material | null = null): Material[] {
  const slots = known.length === SLOTS ? [...known] : [...FIRST_SLOTS];
  if (chosen) {
    if (slots.includes(chosen)) return slots;
    const empty = slots.findIndex((id) => countIn(bag, id) === 0);
    slots[empty < 0 ? SLOTS - 1 : empty] = chosen;
    return slots;
  }
  for (const material of MATERIALS) {
    const empty = slots.findIndex((id) => countIn(bag, id) === 0);
    if (empty >= 0 && countIn(bag, material) > 0 && !slots.includes(material)) slots[empty] = material;
  }
  return slots;
}

function parseSpot(value: unknown): Spot | null {
  const { x, y, z } = fieldsOf(value);
  const isWithin = (number: unknown, most: number): number is number => typeof number === "number" && number >= 0 && number < most;
  if (!isWithin(x, CAVE_SIDE) || !isWithin(z, CAVE_SIDE) || !isWithin(y, CAVE_HEIGHT)) return null;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, z: Math.round(z * 100) / 100 };
}
/** A place for a flag from a request, or null when it is not in the cave. */
export const parseFlag = parseSpot;

/** What was stored. Whoever has never been in the cave has nothing stored and gets the bag of a newcomer. */
export function parseKit(value: unknown): Kit {
  if (value === null || value === undefined) return FIRST_KIT;
  const { bag, flag } = fieldsOf(value);
  const counts = Object.entries(fieldsOf(bag)).filter(([id]) => isMaterial(id));
  return {
    bag: Object.fromEntries(counts.map(([id, count]) => [id, countOr(count, 0, 0)]).filter(([, count]) => count !== 0)),
    flag: parseSpot(flag),
  };
}

/** Buys a pack of blocks for bricks or gold from above, or returns null when that is not possible. */
export function buyPack(kit: Kit, wallet: Wallet, material: Material): { kit: Kit; wallet: Wallet } | null {
  const price = priceOf(material);
  if (!price) return null;
  const left = { gold: wallet.gold - (price.gold ?? 0), bricks: wallet.bricks - (price.bricks ?? 0) };
  if (left.gold < 0 || left.bricks < 0) return null;
  return { kit: { ...kit, bag: changedBag(kit.bag, material, PACK) }, wallet: left };
}
