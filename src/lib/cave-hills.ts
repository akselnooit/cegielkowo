/**
 * The shape of the ground in the cave, before anything grows or stands on it. Every device and the server
 * work it out by themselves, and all of them have to get the same. That is why there is nothing here but
 * whole numbers and the four basic kinds of arithmetic: a sine is not the same everywhere.
 */

import { CAVE_HEIGHT, CAVE_SIDE } from "@/lib/cave-grid";

/** Water fills everything that is lower than this. */
export const WATER_TOP = 14;
/** The ground around the lift and under everything that stands near it. */
export const PLAIN = 15;
/** From this height on the hills are bare stone. */
export const BARE = 25;

/** A lake with an island, in sight of the lift. */
const LAKE = { x: 452, z: 474, radius: 21 };

const { floor, imul, min, max, abs } = Math;

/** A number from 0 to 1 that belongs to a place and never changes. */
export function chance(x: number, z: number, salt: number): number {
  let mixed = imul(x + 1, 0x27d4eb2d) ^ imul(z + 1, 0x165667b1) ^ imul(salt + 1, 0x1b873593);
  mixed = imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d);
  mixed = imul(mixed ^ (mixed >>> 12), 0x297a2d39);
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296;
}

/** The same, but it goes up and down softly, with about `size` blocks from one place to the next. */
export function waves(x: number, z: number, size: number, salt: number): number {
  const left = floor(x / size);
  const back = floor(z / size);
  const right = x / size - left;
  const front = z / size - back;
  const across = right * right * (3 - 2 * right);
  const along = front * front * (3 - 2 * front);
  const far = chance(left, back, salt) * (1 - across) + chance(left + 1, back, salt) * across;
  const near = chance(left, back + 1, salt) * (1 - across) + chance(left + 1, back + 1, salt) * across;
  return far * (1 - along) + near * along;
}

/** Blocks from the closest outer wall. The wall itself is rough, so here it is less than 0. */
function fromWall(x: number, z: number): number {
  return min(x, z, CAVE_SIDE - 1 - x, CAVE_SIDE - 1 - z) - 2 - waves(x, z, 11, 5) * 6;
}

/** Whether the outer wall is at a place, from the floor to the ceiling. */
export function isWall(x: number, z: number): boolean {
  return fromWall(x, z) < 0;
}

/** How high the ground is, not always in whole blocks: lakes, wide meadows and a few hills. */
export function hillAt(x: number, z: number): number {
  const shape = waves(x, z, 64, 1) * 0.74 + waves(x, z, 21, 2) * 0.26;
  let height: number;
  if (shape < 0.31) height = 8 + (shape / 0.31) * 6.4;
  else if (shape < 0.64) height = 14.4 + ((shape - 0.31) / 0.33) * 3.2;
  else height = 17.6 + ((shape - 0.64) / 0.36) * 21;

  const [awayX, awayZ] = [(x - LAKE.x) / LAKE.radius, (z - LAKE.z) / LAKE.radius];
  const away = awayX * awayX + awayZ * awayZ;
  if (away < 1.6) {
    // Deep all around, and up again in the middle.
    const bowl = away < 0.09 ? 16.4 - away * 20 : 9 + away * 6.2;
    height = away < 1 ? bowl : bowl + (height - bowl) * ((away - 1) / 0.6);
  }
  // Towards the outer wall the ground becomes a cliff.
  return min(CAVE_HEIGHT - 1, max(height, CAVE_HEIGHT - 1 - max(0, fromWall(x, z)) * 5.5));
}

/** A piece of level ground for something that stands on it. */
export interface Pad {
  x: number;
  z: number;
  /** Blocks from the middle to the edge. */
  halfX: number;
  halfZ: number;
  level: number;
}

/** So many blocks around a pad the ground goes over into the hills. */
export const SLOPE = 12;

/** The ground at a place in whole blocks, level where something stands. */
export function groundAt(x: number, z: number, pads: readonly Pad[]): number {
  let height = hillAt(x, z);
  for (const { x: midX, z: midZ, halfX, halfZ, level } of pads) {
    const away = max(0, abs(x - midX) - halfX, abs(z - midZ) - halfZ);
    if (away >= SLOPE) continue;
    const share = away / SLOPE;
    height = level + (height - level) * share * share * (3 - 2 * share);
  }
  return floor(height + 0.0001);
}
