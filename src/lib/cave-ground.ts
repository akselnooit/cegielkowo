/**
 * What the cave is like before anybody has touched it. Every device and the server work it out by
 * themselves, so only what the players change has to be kept and sent. It must never come out differently,
 * or everything that was built would hang in the air or be buried.
 */

import { AIR, BLOCK, ROCK, WATER } from "@/lib/cave-blocks";
import { buildingsNear, isBuiltUpon } from "@/lib/cave-buildings";
import { CAVE_HEIGHT, CHUNK_BLOCKS, CHUNK_SIDE, chunkAt, cornerOf, indexIn, isInCave } from "@/lib/cave-grid";
import { BARE, SLOPE, WATER_TOP, chance, groundAt, isWall } from "@/lib/cave-hills";
import { Mason } from "@/lib/cave-mason";
import { PLANT_REACH, PLANT_SIDE, plantIn } from "@/lib/cave-plants";

const { moss, soil, stone, sand, azure, rose, lime, gold } = BLOCK;

/** One vein of crystals or gold may be in every cube of this size. */
const VEIN_SIDE = 7;
const VEIN_CHANCE = 0.4;

/** The layers of one column, from the floor up to the water. */
function layColumn(blocks: Uint8Array, at: number, height: number): void {
  blocks[at] = ROCK;
  const top = height <= WATER_TOP ? sand : height >= BARE ? stone : moss;
  const below = top === moss ? soil : top;
  for (let y = 1; y < height; y++) blocks[at + y] = y === height - 1 ? top : y >= height - 4 ? below : stone;
  for (let y = height; y < WATER_TOP; y++) blocks[at + y] = WATER;
}

/** Crystals and a little gold, hidden in the stone. */
function hideVeins(blocks: Uint8Array, left: number, back: number): void {
  const first = (value: number) => Math.floor((value - 1) / VEIN_SIDE);
  const last = (value: number) => Math.floor((value + CHUNK_SIDE) / VEIN_SIDE);
  for (let column = first(left); column <= last(left); column++) {
    for (let row = first(back); row <= last(back); row++) {
      for (let level = 0; level * VEIN_SIDE < CAVE_HEIGHT; level++) {
        if (chance(column, row, 300 + level) > VEIN_CHANCE) continue;
        const kind = chance(column, row, 400 + level);
        const block = kind < 0.42 ? azure : kind < 0.7 ? rose : kind < 0.88 ? lime : gold;
        const place = chance(column, row, 500 + level) * 125;
        const x = column * VEIN_SIDE + 1 + (Math.floor(place) % 5);
        const y = level * VEIN_SIDE + 1 + (Math.floor(place / 5) % 5);
        const z = row * VEIN_SIDE + 1 + Math.floor(place / 25);
        for (let i = 0; i < 7; i++) {
          // The middle and its six neighbours, some of them.
          if (i > 0 && chance(column * 8 + i, row, 600 + level) > 0.6) continue;
          const [dx, dy, dz] = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][i];
          const [atX, atY, atZ] = [x + dx, y + dy, z + dz];
          if (atX < left || atX >= left + CHUNK_SIDE || atZ < back || atZ >= back + CHUNK_SIDE || atY >= CAVE_HEIGHT) continue;
          const at = indexIn(atX, atY, atZ);
          if (blocks[at] === stone) blocks[at] = block;
        }
      }
    }
  }
}

/** All blocks of a chunk, in the order of `indexIn`. */
export function groundOf(chunk: number): Uint8Array {
  const { x: left, z: back } = cornerOf(chunk);
  const blocks = new Uint8Array(CHUNK_BLOCKS);
  const middle = CHUNK_SIDE / 2;
  const buildings = buildingsNear(left + middle, back + middle, middle + SLOPE + PLANT_REACH + 1);
  for (let x = left; x < left + CHUNK_SIDE; x++) {
    for (let z = back; z < back + CHUNK_SIDE; z++) {
      const at = indexIn(x, 0, z);
      if (isWall(x, z)) blocks.fill(ROCK, at, at + CAVE_HEIGHT);
      else layColumn(blocks, at, groundAt(x, z, buildings));
    }
  }
  hideVeins(blocks, left, back);
  const from = (value: number) => Math.max(0, Math.floor((value - PLANT_REACH) / PLANT_SIDE));
  const to = (value: number) => Math.floor((value + CHUNK_SIDE + PLANT_REACH) / PLANT_SIDE);
  for (let column = from(left); column <= to(left); column++) {
    for (let row = from(back); row <= to(back); row++) {
      const plant = plantIn(column, row);
      if (!plant || isWall(plant.x, plant.z) || isBuiltUpon(plant.x, plant.z, buildings)) continue;
      const height = groundAt(plant.x, plant.z, buildings);
      if (plant.likes(height)) plant.grow(new Mason(blocks, chunk, plant.x, height, plant.z));
    }
  }
  for (const { x, z, level, build } of buildings) build(new Mason(blocks, chunk, x, level, z));
  return blocks;
}

/** The untouched cave, block by block. The last few chunks are remembered, because working one out takes a moment. */
export class Ground {
  private readonly chunks = new Map<number, Uint8Array>();

  constructor(private readonly most: number) {}

  /** The blocks of a chunk. They are shared, so nobody may change them. */
  of(chunk: number): Uint8Array {
    let blocks = this.chunks.get(chunk);
    if (blocks) this.chunks.delete(chunk);
    else blocks = groundOf(chunk);
    this.chunks.set(chunk, blocks);
    if (this.chunks.size > this.most) this.chunks.delete(this.chunks.keys().next().value!);
    return blocks;
  }

  /** The block at a place; all around the cave there is nothing but rock. */
  at(x: number, y: number, z: number): number {
    if (!isInCave({ x, y, z })) return y >= CAVE_HEIGHT ? AIR : ROCK;
    return this.of(chunkAt(x, z))[indexIn(x, y, z)];
  }
}
