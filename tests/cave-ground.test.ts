import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { AIR, BLOCK, LIGHTS, MATERIALS, ROCK, WATER, hides, isSolid, materialOf } from "@/lib/cave-blocks";
import { LANDMARKS, buildingsNear, isKeptFree, isProtected, surpriseAt } from "@/lib/cave-buildings";
import {
  CAVE_HEIGHT,
  CAVE_SIDE,
  CHUNK_BLOCKS,
  CHUNK_COUNT,
  CHUNK_SIDE,
  PLACE_COUNT,
  chunkAt,
  chunksAround,
  cornerOf,
  indexIn,
  placeAt,
  placeIn,
  spotOf,
  type Spot,
} from "@/lib/cave-grid";
import { Ground, groundOf } from "@/lib/cave-ground";
import { WATER_TOP, isWall } from "@/lib/cave-hills";

const ground = new Ground(400);
const at = (x: number, y: number, z: number) => ground.at(x, y, z);
/** The height somebody stands at, coming down from the ceiling. */
function topOf(x: number, z: number): number {
  let y = CAVE_HEIGHT - 1;
  while (y > 0 && !isSolid(at(x, y - 1, z))) y--;
  return y;
}

describe("the numbers of the cave", () => {
  it("name every block, there and back", () => {
    for (const spot of [{ x: 0, y: 0, z: 0 }, { x: 999, y: 47, z: 999 }, { x: 123, y: 7, z: 456 }]) {
      expect(spotOf(placeAt(spot.x, spot.y, spot.z))).toEqual(spot);
      const chunk = chunkAt(spot.x, spot.z);
      expect(placeIn(chunk, indexIn(spot.x, spot.y, spot.z))).toBe(placeAt(spot.x, spot.y, spot.z));
      const { x, z } = cornerOf(chunk);
      expect(spot.x - x).toBeLessThan(CHUNK_SIDE);
      expect(spot.z - z).toBeLessThan(CHUNK_SIDE);
    }
    expect(placeAt(999, 47, 999)).toBe(PLACE_COUNT - 1);
    // They have to fit into a whole number of the database.
    expect(PLACE_COUNT).toBeLessThan(2 ** 31);
  });

  it("find the chunks around a place, the closest first, and none outside of the cave", () => {
    const around = chunksAround(500.5, 500.5, 60);
    expect(around[0]).toBe(chunkAt(500, 500));
    expect(around.length).toBeGreaterThan(30);
    expect(new Set(around).size).toBe(around.length);
    const corner = chunksAround(1, 1, 60);
    expect(corner.length).toBeLessThan(around.length / 2);
    expect(corner.every((chunk) => chunk >= 0 && chunk < CHUNK_COUNT)).toBe(true);
  });
});

describe("the blocks", () => {
  it("have numbers that are all different and fit into a byte", () => {
    const numbers = Object.values(BLOCK);
    expect(new Set(numbers).size).toBe(MATERIALS.length);
    for (const number of numbers) {
      expect(number).toBeGreaterThan(WATER);
      expect(number).toBeLessThan(256);
      expect(LIGHTS[number]).toBeDefined();
    }
    expect([AIR, ROCK, WATER, 255, -1].map(materialOf)).toEqual([null, null, null, null, null]);
    expect([AIR, WATER].some(isSolid)).toBe(false);
    expect([BLOCK.glass, WATER, AIR].some(hides)).toBe(false);
  });

  /** They are written in the database, next to what the players have built. */
  it("never get another number", () => {
    expect(BLOCK).toEqual({
      moss: 3, soil: 4, stone: 5, sand: 6, wood: 7, leaves: 8, mushroom: 9, stem: 10, azure: 11, rose: 12, lime: 13,
      planks: 20, brick: 21, masonry: 22, tiles: 23, glass: 24, lamp: 25, trampoline: 26, gold: 27,
      white: 30, red: 31, orange: 32, yellow: 33, green: 34, blue: 35, violet: 36, pink: 37, black: 38,
    });
  });
});

describe("the untouched cave", () => {
  /**
   * What the players have built stands on this ground. When this test fails, the ground has become a
   * different one, and that must not happen any more once somebody has been down there.
   */
  it("is the same on every device and for good", () => {
    const hash = crypto.createHash("sha256");
    for (let chunk = 0; chunk < CHUNK_COUNT; chunk += 7) hash.update(groundOf(chunk));
    for (const { x, z } of Object.values(LANDMARKS)) hash.update(groundOf(chunkAt(x, z)));
    expect(hash.digest("hex").slice(0, 16)).toBe("e9b54d1eb53008f1");
  });

  it("is closed on all sides, and nobody can fall out of it", () => {
    for (let i = 0; i < CAVE_SIDE; i++) {
      for (const [x, z] of [[i, 0], [i, CAVE_SIDE - 1], [0, i], [CAVE_SIDE - 1, i]]) {
        expect(isWall(x, z)).toBe(true);
        for (let y = 0; y < CAVE_HEIGHT; y++) if (at(x, y, z) !== ROCK) throw new Error(`a hole at ${x}/${y}/${z}`);
      }
    }
    for (let chunk = 0; chunk < CHUNK_COUNT; chunk += 11) {
      const blocks = groundOf(chunk);
      expect(blocks).toHaveLength(CHUNK_BLOCKS);
      for (let i = 0; i < CHUNK_BLOCKS; i += CAVE_HEIGHT) if (blocks[i] !== ROCK) throw new Error("a hole in the floor");
    }
    expect([at(-1, 5, 5), at(5, 5, CAVE_SIDE), at(5, -1, 5)]).toEqual([ROCK, ROCK, ROCK]);
  });

  it("has everything one can dig, and the finest things are rare", () => {
    const found = new Map<number, number>();
    for (let chunk = 0; chunk < CHUNK_COUNT; chunk += 5) for (const block of groundOf(chunk)) found.set(block, (found.get(block) ?? 0) + 1);
    const shareOf = (block: number) => (found.get(block) ?? 0) / found.get(BLOCK.stone)!;
    for (const id of ["moss", "soil", "sand", "wood", "leaves", "mushroom", "stem"] as const) expect(shareOf(BLOCK[id]), id).toBeGreaterThan(0.0001);
    for (const id of ["azure", "rose", "lime", "gold"] as const) {
      expect(shareOf(BLOCK[id]), id).toBeGreaterThan(0.0003);
      expect(shareOf(BLOCK[id]), id).toBeLessThan(0.005);
    }
    expect(found.get(WATER)).toBeGreaterThan(1000);
    // What costs bricks is hardly to be found below.
    for (const id of ["brick", "glass", "lamp", "trampoline"] as const) expect(shareOf(BLOCK[id]), id).toBeLessThan(0.0003);
  });

  it("has water, and none of it hangs in the air", () => {
    const hanging: Spot[] = [];
    let wet = 0;
    for (let chunk = 3; chunk < CHUNK_COUNT; chunk += 23) {
      const blocks = groundOf(chunk);
      for (let i = 1; i < CHUNK_BLOCKS; i++) {
        if (blocks[i] !== WATER) continue;
        wet++;
        // The block before is the one below.
        if (blocks[i - 1] === AIR) hanging.push(spotOf(placeIn(chunk, i)));
      }
    }
    expect(wet).toBeGreaterThan(1000);
    expect(hanging).toEqual([]);
  });
});

describe("what already stands there", () => {
  /** Every place somebody can get to on foot from the lift, stepping up one block at a time and falling as deep as they like. */
  function reachable(limit: number): Set<number> {
    const { x: midX, z: midZ } = LANDMARKS.station;
    const seen = new Set<number>();
    const isFree = (x: number, y: number, z: number) => !isSolid(at(x, y, z)) && !isSolid(at(x, y + 1, z));
    const queue: Spot[] = [{ x: midX, y: LANDMARKS.station.level, z: midZ }];
    for (let next = queue.pop(); next; next = queue.pop()) {
      const place = placeAt(next.x, next.y, next.z);
      if (seen.has(place)) continue;
      seen.add(place);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [x, z] = [next.x + dx, next.z + dz];
        if (Math.abs(x - midX) > limit || z > midZ + 40 || z < midZ - 130) continue;
        for (const y of [next.y, next.y + 1]) {
          if (!isFree(x, y, z) || (y > next.y && !isFree(next.x, y, next.z))) continue;
          let low = y;
          while (!isSolid(at(x, low - 1, z)) && at(x, low, z) !== WATER) low--;
          queue.push({ x, y: low, z });
          break;
        }
      }
    }
    return seen;
  }

  const seen = reachable(70);
  const canStandAt = (id: "house" | "fortress", x: number, y: number, z: number) => {
    const { x: midX, z: midZ, level } = LANDMARKS[id];
    return seen.has(placeAt(midX + x, level + y, midZ + z));
  };

  it("can be walked into from the lift: the house up to the bed", () => {
    expect(canStandAt("house", 0, 0, 0)).toBe(true);
    expect(canStandAt("house", -2, 4, 0)).toBe(true);
    expect(canStandAt("house", -3, 5, 1)).toBe(true);
  });

  it("and the fortress from the throne up to the roof, the walls and the four towers", () => {
    expect(canStandAt("fortress", 0, 0, 10)).toBe(true);
    expect(canStandAt("fortress", 0, 0, -11)).toBe(true);
    expect(canStandAt("fortress", 5, 6, -8)).toBe(true);
    expect(canStandAt("fortress", 5, 12, -12)).toBe(true);
    expect(canStandAt("fortress", 2, 18, -4)).toBe(true);
    for (const x of [-19, 19]) {
      expect(canStandAt("fortress", x, 7, 0), `wall ${x}`).toBe(true);
      for (const z of [-19, 19]) expect(canStandAt("fortress", x, 13, z), `tower ${x}/${z}`).toBe(true);
    }
  });

  it("nobody gets stuck in the water around the fortress: it is one step to the shore", () => {
    const { x, z, level } = LANDMARKS.fortress;
    expect(at(x + 25, level - 2, z)).toBe(WATER);
    expect(at(x + 25, WATER_TOP, z)).toBe(AIR);
    expect(topOf(x + 28, z)).toBe(WATER_TOP + 1);
  });

  it("belongs to everybody: it cannot be dug out, and the way out of the lift stays free", () => {
    const { station, house, fortress } = LANDMARKS;
    for (const { x, z, level } of [station, house, fortress]) {
      expect(isProtected({ x, y: level, z })).toBe(true);
      expect(isProtected({ x, y: level + 20, z })).toBe(true);
      // Far below one may dig a tunnel.
      expect(isProtected({ x, y: 5, z })).toBe(false);
    }
    expect(isKeptFree(station)).toBe(true);
    expect(isKeptFree(house)).toBe(false);
    expect(isProtected({ x: station.x + 30, y: station.level, z: station.z })).toBe(false);
  });

  it("is only the beginning: there is something to find in every part of the cave", () => {
    const finds = new Map<string, Set<unknown>>();
    for (let x = 100; x < CAVE_SIDE; x += 200) {
      for (let z = 100; z < CAVE_SIDE; z += 200) {
        finds.set(`${x}/${z}`, new Set(buildingsNear(x, z, 100).map(({ build }) => build)));
      }
    }
    for (const [part, kinds] of finds) expect(kinds.size, part).toBeGreaterThan(1);
    expect(new Set([...finds.values()].flatMap((kinds) => [...kinds])).size).toBeGreaterThan(12);
    const surprises = Array.from({ length: 50 }, (_, i) => surpriseAt(i / 50));
    expect(new Set(surprises.map(({ x, z }) => `${x}/${z}`)).size).toBeGreaterThan(30);
    for (const { x, z, level } of surprises) {
      expect(Math.hypot(x - LANDMARKS.station.x, z - LANDMARKS.station.z)).toBeGreaterThan(70);
      expect(level).toBeGreaterThanOrEqual(WATER_TOP + 1);
    }
  });
});
