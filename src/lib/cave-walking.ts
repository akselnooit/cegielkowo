/** Moving through blocks: walking, going up steps by oneself, jumping, falling and swimming. Falling never hurts. */

import { BLOCK, WATER, isSolid } from "@/lib/cave-blocks";
import { BODY } from "@/lib/walking";

/** Blocks a second. It is a big cave, so everybody is a little faster there than in the villages. */
export const CAVE_SPEED = 5.2;
/** A figure needs room for this much from its feet to the top of its head. */
export const TALL = 1.3;
const GRAVITY = 24;
/** Enough for one block and a little more. */
const JUMP = 8.4;
/** A trampoline throws everybody about four blocks high, and higher whoever jumps along. */
const BOUNCE = { always: 14.5, jumping: 19.5 };
const FASTEST_FALL = 26;
const SWIMMING = 0.62;
/** How deep the feet of a swimmer hang below the water. */
const AFLOAT = 0.8;
/** Far less than anybody can see, so that a figure that touches a block is not inside of it. */
const HAIR = 0.0001;

const { floor } = Math;

export type BlockAt = (x: number, y: number, z: number) => number;

export interface Body {
  /** The middle of the figure and its feet. */
  x: number;
  y: number;
  z: number;
  /** Blocks a second upwards. */
  rise: number;
  stands: boolean;
}

/** What has just happened, for sounds and pictures. */
export type Motion = "landed" | "bounced" | "splashed" | "jumped" | null;

/** Whether a figure has room at a place. */
export function hasRoom(blockAt: BlockAt, x: number, y: number, z: number): boolean {
  const [right, front, top] = [floor(x + BODY - HAIR), floor(z + BODY - HAIR), floor(y + TALL - HAIR)];
  for (let column = floor(x - BODY + HAIR); column <= right; column++) {
    for (let row = floor(z - BODY + HAIR); row <= front; row++) {
      for (let level = floor(y + HAIR); level <= top; level++) if (isSolid(blockAt(column, level, row))) return false;
    }
  }
  return true;
}

/** What a figure stands on: the block below its middle, or else one that carries its edge. */
function under(blockAt: BlockAt, x: number, y: number, z: number): number {
  const level = floor(y - 0.5);
  const middle = blockAt(floor(x), level, floor(z));
  if (isSolid(middle)) return middle;
  for (const dx of [-BODY, BODY]) {
    for (const dz of [-BODY, BODY]) {
      const block = blockAt(floor(x + dx * 0.99), level, floor(z + dz * 0.99));
      if (isSolid(block)) return block;
    }
  }
  return middle;
}

/** Whether somebody is so deep in the water that they swim. */
export function isSwimming(blockAt: BlockAt, { x, y, z }: Body): boolean {
  return blockAt(floor(x), floor(y + AFLOAT - 0.1), floor(z)) === WATER;
}

/** One small step in time. `dx` and `dz` are where the figure wants to go meanwhile. */
export function moved(
  body: Body,
  dx: number,
  dz: number,
  wantsUp: boolean,
  dt: number,
  blockAt: BlockAt
): { body: Body; motion: Motion } {
  let { x, y, z, rise, stands } = body;
  let motion: Motion = null;
  if (!hasRoom(blockAt, x, y, z)) {
    // Somebody has built where the figure stands: up onto it, if there is room.
    for (let up = 1; up <= 3; up++) if (hasRoom(blockAt, x, floor(y) + up, z)) return { body: { x, y: floor(y) + up, z, rise: 0, stands: true }, motion };
    return { body, motion };
  }
  const swims = isSwimming(blockAt, body);
  const pace = swims ? SWIMMING : 1;
  // Out of the water it can be two blocks up to the shore, because a swimmer hangs down into it.
  const highest = swims ? 2 : 1;
  for (const [stepX, stepZ] of [[dx * pace, 0], [0, dz * pace]]) {
    if (stepX === 0 && stepZ === 0) continue;
    if (hasRoom(blockAt, x + stepX, y, z + stepZ)) {
      x += stepX;
      z += stepZ;
      continue;
    }
    for (let up = 1; up <= highest && (stands || swims); up++) {
      const step = floor(y + 0.02) + up;
      if (!hasRoom(blockAt, x, step, z) || !hasRoom(blockAt, x + stepX, step, z + stepZ)) continue;
      x += stepX;
      z += stepZ;
      y = step;
      rise = 0;
      stands = true;
      break;
    }
  }

  if (swims) {
    // Up to the surface, and there the figure floats.
    const isDeep = blockAt(floor(x), floor(y + AFLOAT + 0.12), floor(z)) === WATER;
    rise += ((isDeep ? 2.6 : 0) - rise) * Math.min(1, dt * 7);
    if (wantsUp && !isDeep) {
      rise = JUMP * 0.8;
      motion = "jumped";
    }
  } else {
    rise = Math.max(-FASTEST_FALL, rise - GRAVITY * dt);
    if (wantsUp && stands) {
      rise = JUMP;
      motion = "jumped";
    }
  }
  const goal = y + rise * dt;
  if (hasRoom(blockAt, x, goal, z)) {
    stands = false;
    y = goal;
  } else if (rise <= 0) {
    // Down onto the block that was in the way.
    const ground = floor(goal + HAIR) + 1;
    const fell = rise;
    y = Math.min(y, ground);
    rise = 0;
    if (fell < -3 && under(blockAt, x, y, z) === BLOCK.trampoline) {
      rise = wantsUp ? BOUNCE.jumping : BOUNCE.always;
      motion = "bounced";
    } else {
      if (fell < -4) motion = "landed";
      stands = true;
    }
  } else {
    rise = 0;
  }
  const after = { x, y, z, rise, stands };
  if (!swims && isSwimming(blockAt, after) && rise < -3) motion = "splashed";
  return { body: after, motion };
}
