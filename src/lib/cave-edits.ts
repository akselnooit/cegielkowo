/** Digging and building: what is allowed where, and what is left behind. */

import { AIR, WATER, isSolid, materialOf } from "@/lib/cave-blocks";
import { isKeptFree, isProtected } from "@/lib/cave-buildings";
import { CAVE_HEIGHT, PLACE_COUNT, isInCave, placeAt, type Spot } from "@/lib/cave-grid";
import { WATER_TOP } from "@/lib/cave-hills";
import type { BlockAt } from "@/lib/cave-walking";
import { isCount } from "@/lib/values";

/** One change of the cave. Air takes away what is there, every other block is put there. */
export interface Edit {
  place: number;
  block: number;
}

/** What the server says about a place: what is there now, and whether the player has built it. */
export type PlaceNow = [place: number, block: number, isOwn: boolean];

/**
 * Everything that was changed in a chunk: numbers of blocks as in `indexIn`, each followed by what is there
 * now. What the player has built is listed apart from what others have built or dug out.
 */
export interface ChunkChanges {
  chunk: number;
  own: number[];
  others: number[];
}

/** The cave as it is now. */
export interface CaveNow {
  blockAt: BlockAt;
  /** Whether players have changed what is at a place. */
  isBuilt: (place: number) => boolean;
}

/** Everything can be dug out but the rock around the cave and what belongs to everybody. */
export function canDig({ blockAt, isBuilt }: CaveNow, spot: Spot): boolean {
  const { x, y, z } = spot;
  if (!isInCave(spot) || materialOf(blockAt(x, y, z)) === null) return false;
  return isBuilt(placeAt(x, y, z)) || !isProtected(spot);
}

/** A block can be put wherever nothing is, but not in the way of those who arrive, and not under the ceiling. */
export function canBuild({ blockAt }: Pick<CaveNow, "blockAt">, spot: Spot): boolean {
  const { x, y, z } = spot;
  return isInCave(spot) && y < CAVE_HEIGHT - 1 && !isKeptFree(spot) && !isSolid(blockAt(x, y, z));
}

const BESIDE = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];

/** What is left of a block that was dug out. Water from beside or above runs in, but it does not run on. */
export function leftBehind(blockAt: BlockAt, { x, y, z }: Spot): number {
  const isWet = y < WATER_TOP && BESIDE.some(([dx, dy, dz]) => blockAt(x + dx, y + dy, z + dz) === WATER);
  return isWet ? WATER : AIR;
}

/** Places whose blocks decide about an edit: the one itself and those beside and above it. */
export function placesAround({ x, y, z }: Spot): number[] {
  return [[0, 0, 0], ...BESIDE]
    .map(([dx, dy, dz]) => ({ x: x + dx, y: y + dy, z: z + dz }))
    .filter(isInCave)
    .map((spot) => placeAt(spot.x, spot.y, spot.z));
}

/** The most changes in one request. A device sends them several times a second. */
export const MOST_EDITS = 40;

/** Changes from a request as pairs of place and block, or null when they make no sense. */
export function parseEdits(value: unknown): Edit[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MOST_EDITS) return null;
  const edits = value.flatMap((item): Edit[] => {
    if (!Array.isArray(item) || !isCount(item[0], 0, PLACE_COUNT - 1)) return [];
    const [place, block] = item as [number, unknown];
    return typeof block === "number" && (block === AIR || materialOf(block) !== null) ? [{ place, block }] : [];
  });
  return edits.length === value.length ? edits : null;
}
