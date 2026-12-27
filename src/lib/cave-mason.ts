/** Puts blocks into a chunk of the cave, for everything that grows or stands there from the beginning. */

import { AIR } from "@/lib/cave-blocks";
import { CAVE_HEIGHT, CHUNK_SIDE, cornerOf, indexIn } from "@/lib/cave-grid";

export type Corner = readonly [x: number, y: number, z: number];

/**
 * Lays the blocks of one thing, counted from its middle and from the ground it stands on. A thing can be
 * bigger than a chunk: every chunk lays all of it once more and keeps only what is its own.
 */
export class Mason {
  private readonly left: number;
  private readonly back: number;

  constructor(
    private readonly blocks: Uint8Array,
    chunk: number,
    private readonly x: number,
    /** The height of the first layer above the ground. */
    private readonly level: number,
    private readonly z: number
  ) {
    const corner = cornerOf(chunk);
    this.left = corner.x - x;
    this.back = corner.z - z;
  }

  lay(x: number, y: number, z: number, block: number): void {
    this.fill([x, y, z], [x, y, z], block);
  }

  /** Lays a block only where nothing is yet. */
  grow(x: number, y: number, z: number, block: number): void {
    if (this.at(x, y, z) === AIR) this.lay(x, y, z, block);
  }

  /** What is there now, or nothing outside of the chunk. */
  private at(x: number, y: number, z: number): number {
    const high = y + this.level;
    const isOutside = x < this.left || x >= this.left + CHUNK_SIDE || z < this.back || z >= this.back + CHUNK_SIDE;
    if (isOutside || high < 0 || high >= CAVE_HEIGHT) return -1;
    return this.blocks[indexIn(x + this.x, high, z + this.z)];
  }

  /** Fills a box, both corners included. */
  fill([x0, y0, z0]: Corner, [x1, y1, z1]: Corner, block: number): void {
    const [low, high] = [Math.max(1, y0 + this.level), Math.min(CAVE_HEIGHT - 1, y1 + this.level)];
    const right = Math.min(x1, this.left + CHUNK_SIDE - 1);
    const front = Math.min(z1, this.back + CHUNK_SIDE - 1);
    if (low > high) return;
    for (let x = Math.max(x0, this.left); x <= right; x++) {
      for (let z = Math.max(z0, this.back); z <= front; z++) {
        const at = indexIn(x + this.x, 0, z + this.z);
        this.blocks.fill(block, at + low, at + high + 1);
      }
    }
  }

  /** The four sides of a box, without what is between them. */
  walls([x0, y0, z0]: Corner, [x1, y1, z1]: Corner, block: number): void {
    this.fill([x0, y0, z0], [x1, y1, z0], block);
    this.fill([x0, y0, z1], [x1, y1, z1], block);
    this.fill([x0, y0, z0], [x0, y1, z1], block);
    this.fill([x1, y0, z0], [x1, y1, z1], block);
  }

  /** The teeth on top of the wall of a castle: every second block along the sides of a box. */
  teeth([x0, y, z0]: Corner, [x1, , z1]: Corner, block: number): void {
    for (let x = x0; x <= x1; x += 2) for (const z of [z0, z1]) this.lay(x, y, z, block);
    for (let z = z0; z <= z1; z += 2) for (const x of [x0, x1]) this.lay(x, y, z, block);
  }

  /** A roof with four sides that gets smaller with every layer. `half` is how far its edge is from the middle. */
  roof(x: number, y: number, z: number, half: number, block: number): void {
    for (let i = 0; i <= half; i++) this.fill([x - half + i, y + i, z - half + i], [x + half - i, y + i, z + half - i], block);
  }

  /** Something round: all blocks closer to a place than `radius`, squeezed to `flat` of its height. */
  ball(x: number, y: number, z: number, radius: number, flat: number, block: number): void {
    const most = Math.ceil(radius);
    for (let dx = -most; dx <= most; dx++) {
      for (let dz = -most; dz <= most; dz++) {
        const rest = radius * radius - dx * dx - dz * dz;
        if (rest < 0) continue;
        const half = Math.floor(Math.sqrt(rest) * flat + 0.001);
        this.fill([x + dx, y - half, z + dz], [x + dx, y + half, z + dz], block);
      }
    }
  }

  /** Steps that wind up around a pillar to a floor, one block higher with every block. */
  spiral(x: number, z: number, floor: number, block: number): void {
    for (let y = 0; y <= floor; y++) {
      const [dx, dz] = windingAt(y);
      // Whoever comes up needs room for the head on the last steps before the floor.
      if (y >= floor - 3) this.lay(x + dx, floor, z + dz, AIR);
      this.lay(x + dx, y, z + dz, block);
    }
  }
}

/** The way around a pillar of three by three blocks, sixteen steps for one round. */
function windingAt(step: number): [x: number, z: number] {
  const [side, along] = [Math.floor(step / 4) % 4, step % 4];
  if (side === 0) return [-2 + along, -2];
  if (side === 1) return [2, -2 + along];
  return side === 2 ? [2 - along, 2] : [-2, 2 - along];
}
