import { AIR, LIGHTS, ROCK, WATER, hides } from "@/lib/cave-blocks";
import type { CaveNow, ChunkChanges } from "@/lib/cave-edits";
import { CAVE_HEIGHT, CAVE_SIDE, CHUNK_SIDE, chunkAt, indexIn, placeIn, spotOf } from "@/lib/cave-grid";
import { groundOf } from "@/lib/cave-ground";

/** A piece of the cave on this device: the ground it began with and everything that was changed since. */
interface Chunk {
  blocks: Uint8Array;
  /** One more than the highest block of every column that keeps the light out. */
  roofs: Uint8Array;
  /** Numbers of the blocks in it that shine. */
  lamps: Set<number>;
  /** Places that players have changed, and whether it was the one on this device. */
  changed: Map<number, boolean>;
}

/** The cave as far as this device knows it. What it does not know is solid, so that nobody falls into it. */
export class CaveLand implements CaveNow {
  private readonly chunks = new Map<number, Chunk>();

  isKnown(chunk: number): boolean {
    return this.chunks.has(chunk);
  }

  get known(): IterableIterator<number> {
    return this.chunks.keys();
  }

  /** Takes over a chunk, or forgets it when there are no changes to go with it. */
  learn({ chunk, own, others }: ChunkChanges): void {
    const blocks = groundOf(chunk);
    const changed = new Map<number, boolean>();
    for (const [list, isOwn] of [[own, true], [others, false]] as const) {
      for (let i = 0; i < list.length; i += 2) {
        blocks[list[i]] = list[i + 1];
        changed.set(placeIn(chunk, list[i]), isOwn);
      }
    }
    const lamps = new Set<number>();
    for (let index = 0; index < blocks.length; index++) if (LIGHTS[blocks[index]] > 0) lamps.add(placeIn(chunk, index));
    const roofs = new Uint8Array(CHUNK_SIDE * CHUNK_SIDE);
    for (let column = 0; column < roofs.length; column++) roofs[column] = roofOver(blocks, column * CAVE_HEIGHT);
    this.chunks.set(chunk, { blocks, roofs, lamps, changed });
  }

  forget(chunk: number): void {
    this.chunks.delete(chunk);
  }

  readonly blockAt = (x: number, y: number, z: number): number => {
    if (y >= CAVE_HEIGHT) return AIR;
    if (y < 0 || x < 0 || z < 0 || x >= CAVE_SIDE || z >= CAVE_SIDE) return ROCK;
    const chunk = this.chunks.get(chunkAt(x, z));
    return chunk ? chunk.blocks[indexIn(x, y, z)] : ROCK;
  };

  readonly isBuilt = (place: number): boolean => this.ownerOf(place) !== null;

  /** Whether the player has built what is at a place, or null when it was there from the beginning. */
  private ownerOf(place: number): boolean | null {
    const { x, z } = spotOf(place);
    return this.chunks.get(chunkAt(x, z))?.changed.get(place) ?? null;
  }

  /** Whether the block at a place goes into the bag of the player: what others have built goes back to them. */
  isMine(place: number): boolean {
    return this.ownerOf(place) ?? true;
  }

  /** Whether the light of the sun reaches a column down to a height. */
  roofAt(x: number, z: number): number {
    if (x < 0 || z < 0 || x >= CAVE_SIDE || z >= CAVE_SIDE) return CAVE_HEIGHT;
    const chunk = this.chunks.get(chunkAt(x, z));
    return chunk ? chunk.roofs[(x % CHUNK_SIDE) * CHUNK_SIDE + (z % CHUNK_SIDE)] : 0;
  }

  /** All blocks of the chunk at a place, in the order of `indexIn`, or null where there is none. */
  blocksAt(x: number, z: number): Uint8Array | null {
    return x < 0 || z < 0 || x >= CAVE_SIDE || z >= CAVE_SIDE ? null : (this.chunks.get(chunkAt(x, z))?.blocks ?? null);
  }

  /** The blocks that shine in the chunk at a place. */
  lampsAt(x: number, z: number): ReadonlySet<number> {
    return x < 0 || z < 0 || x >= CAVE_SIDE || z >= CAVE_SIDE ? NO_LAMPS : (this.chunks.get(chunkAt(x, z))?.lamps ?? NO_LAMPS);
  }

  /**
   * Puts a block at a place. `isOwn` is null for a place that is as it was in the beginning. Tells what else
   * looks different now, because the light has changed: how many blocks around the place.
   */
  put(place: number, block: number, isOwn: boolean | null): number {
    const { x, y, z } = spotOf(place);
    const chunk = this.chunks.get(chunkAt(x, z));
    if (!chunk) return 0;
    const index = indexIn(x, y, z);
    const before = chunk.blocks[index];
    if (isOwn === null) chunk.changed.delete(place);
    else chunk.changed.set(place, isOwn);
    if (before === block) return 0;
    chunk.blocks[index] = block;
    if (LIGHTS[block] > 0) chunk.lamps.add(place);
    else chunk.lamps.delete(place);
    const column = (x % CHUNK_SIDE) * CHUNK_SIDE + (z % CHUNK_SIDE);
    const roof = chunk.roofs[column];
    chunk.roofs[column] = roofOver(chunk.blocks, column * CAVE_HEIGHT);
    const light = Math.max(LIGHTS[block], LIGHTS[before]);
    // In the light of a lamp nearby a new wall throws a shadow, and a hole lets the light through.
    return Math.max(1, roof === chunk.roofs[column] ? 0 : 2, light, this.isLit(x, z) ? 4 : 0);
  }

  private isLit(x: number, z: number): boolean {
    for (const lamp of this.lampsAt(x, z)) {
      const spot = spotOf(lamp);
      if (Math.abs(spot.x - x) + Math.abs(spot.z - z) < 8) return true;
    }
    return false;
  }

  /** Whether water is at a place, for the splash of somebody who falls into it. */
  isWet(x: number, y: number, z: number): boolean {
    return this.blockAt(Math.floor(x), Math.floor(y), Math.floor(z)) === WATER;
  }
}

const NO_LAMPS: ReadonlySet<number> = new Set();

function roofOver(blocks: Uint8Array, at: number): number {
  for (let y = CAVE_HEIGHT - 1; y >= 0; y--) if (hides(blocks[at + y])) return y + 1;
  return 0;
}
