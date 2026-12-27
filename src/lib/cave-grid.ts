/** The cave below all villages, measured in blocks. There is only one, and everybody digs and builds in it. */

/** Blocks along each side of the cave, and from its floor to its ceiling. */
export const CAVE_SIDE = 1000;
export const CAVE_HEIGHT = 48;
/** The cave is fetched and drawn in chunks, each so many blocks wide and as high as the cave. */
export const CHUNK_SIDE = 20;
const CHUNK_ROW = CAVE_SIDE / CHUNK_SIDE;
export const CHUNK_COUNT = CHUNK_ROW * CHUNK_ROW;
export const CHUNK_BLOCKS = CHUNK_SIDE * CHUNK_SIDE * CAVE_HEIGHT;
/** Every block of the cave has a number below this one. */
export const PLACE_COUNT = CAVE_SIDE * CAVE_SIDE * CAVE_HEIGHT;

/** A block by its lowest corner, in whole numbers. It reaches one unit further to every side. */
export interface Spot {
  x: number;
  y: number;
  z: number;
}

export function isInCave({ x, y, z }: Spot): boolean {
  return x >= 0 && x < CAVE_SIDE && z >= 0 && z < CAVE_SIDE && y >= 0 && y < CAVE_HEIGHT;
}

/** The number of a block, which is how it is written down and sent around. */
export function placeAt(x: number, y: number, z: number): number {
  return (y * CAVE_SIDE + z) * CAVE_SIDE + x;
}

export function spotOf(place: number): Spot {
  const x = place % CAVE_SIDE;
  const row = (place - x) / CAVE_SIDE;
  const z = row % CAVE_SIDE;
  return { x, y: (row - z) / CAVE_SIDE, z };
}

/** The chunk at a place, which may lie between two blocks. */
export function chunkAt(x: number, z: number): number {
  return Math.floor(z / CHUNK_SIDE) * CHUNK_ROW + Math.floor(x / CHUNK_SIDE);
}

/** The corner of a chunk with the smallest numbers. */
export function cornerOf(chunk: number): { x: number; z: number } {
  const column = chunk % CHUNK_ROW;
  return { x: column * CHUNK_SIDE, z: ((chunk - column) / CHUNK_ROW) * CHUNK_SIDE };
}

/** Where a block is in the list of the blocks of its chunk. Those above each other are side by side. */
export function indexIn(x: number, y: number, z: number): number {
  return ((x % CHUNK_SIDE) * CHUNK_SIDE + (z % CHUNK_SIDE)) * CAVE_HEIGHT + y;
}

/** The other way round: the number of a block of a chunk. */
export function placeIn(chunk: number, index: number): number {
  const { x, z } = cornerOf(chunk);
  const y = index % CAVE_HEIGHT;
  const column = (index - y) / CAVE_HEIGHT;
  const across = column % CHUNK_SIDE;
  return placeAt(x + (column - across) / CHUNK_SIDE, y, z + across);
}

/** All chunks that begin closer than `reach` to a place, the closest first. */
export function chunksAround(x: number, z: number, reach: number): number[] {
  const found: { chunk: number; away: number }[] = [];
  const [column, row] = [Math.floor(x / CHUNK_SIDE), Math.floor(z / CHUNK_SIDE)];
  const far = Math.ceil(reach / CHUNK_SIDE);
  for (let c = Math.max(0, column - far); c <= Math.min(CHUNK_ROW - 1, column + far); c++) {
    for (let r = Math.max(0, row - far); r <= Math.min(CHUNK_ROW - 1, row + far); r++) {
      const [left, back] = [c * CHUNK_SIDE, r * CHUNK_SIDE];
      const awayX = Math.max(left - x, 0, x - left - CHUNK_SIDE);
      const awayZ = Math.max(back - z, 0, z - back - CHUNK_SIDE);
      const away = Math.hypot(awayX, awayZ);
      if (away < reach) found.push({ chunk: r * CHUNK_ROW + c, away });
    }
  }
  return found.sort((a, b) => a.away - b.away || a.chunk - b.chunk).map(({ chunk }) => chunk);
}
