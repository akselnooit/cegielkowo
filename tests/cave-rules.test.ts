import { describe, expect, it } from "vitest";
import { AIR, BLOCK, MATERIALS, PACK, ROCK, WATER, firstOf, isSolid, priceOf } from "@/lib/cave-blocks";
import { LANDMARKS } from "@/lib/cave-buildings";
import { CAVE_HEIGHT, PLACE_COUNT, placeAt } from "@/lib/cave-grid";
import { MOST_EDITS, canBuild, canDig, leftBehind, parseEdits, placesAround, type CaveNow } from "@/lib/cave-edits";
import { FIRST_KIT, buyPack, changedBag, countIn, parseFlag, parseKit } from "@/lib/cave-kit";
import { ROUND_BRICKS } from "@/lib/wallet";

const { stone, moss, planks } = BLOCK;

/** Stone up to height 10 and air above it, with a few other blocks; the listed places were built by players. */
function caveWith(blocks: Record<number, number> = {}, built: number[] = []): CaveNow {
  return { blockAt: (x, y, z) => blocks[placeAt(x, y, z)] ?? (y < 10 ? stone : AIR), isBuilt: (place) => built.includes(place) };
}

describe("digging and building", () => {
  it("takes away everything but air, water and the rock around the cave", () => {
    const blocks = { [placeAt(5, 9, 5)]: ROCK, [placeAt(6, 9, 5)]: WATER, [placeAt(7, 9, 5)]: moss };
    const cave = caveWith(blocks);
    expect(canDig(cave, { x: 7, y: 9, z: 5 })).toBe(true);
    expect(canDig(cave, { x: 8, y: 9, z: 5 })).toBe(true);
    expect(canDig(cave, { x: 5, y: 9, z: 5 })).toBe(false);
    expect(canDig(cave, { x: 6, y: 9, z: 5 })).toBe(false);
    expect(canDig(cave, { x: 5, y: 10, z: 5 })).toBe(false);
    expect(canDig(cave, { x: -1, y: 5, z: 5 })).toBe(false);
  });

  it("leaves the fortress alone, but not what players have added to it", () => {
    const { x, z, level } = LANDMARKS.fortress;
    const [wall, chair] = [{ x, y: level, z }, { x: x + 1, y: level, z }];
    const cave = caveWith({ [placeAt(x, level, z)]: stone, [placeAt(x + 1, level, z)]: planks }, [placeAt(x + 1, level, z)]);
    expect(canDig(cave, wall)).toBe(false);
    expect(canDig(cave, chair)).toBe(true);
    expect(canBuild(cave, { x: x + 2, y: level, z })).toBe(true);
  });

  it("builds in the air and in water, but not in other blocks, at the lift or under the ceiling", () => {
    const cave = caveWith({ [placeAt(6, 9, 5)]: WATER });
    expect(canBuild(cave, { x: 5, y: 10, z: 5 })).toBe(true);
    expect(canBuild(cave, { x: 6, y: 9, z: 5 })).toBe(true);
    expect(canBuild(cave, { x: 5, y: 9, z: 5 })).toBe(false);
    expect(canBuild(cave, { x: 5, y: CAVE_HEIGHT - 2, z: 5 })).toBe(true);
    expect(canBuild(cave, { x: 5, y: CAVE_HEIGHT - 1, z: 5 })).toBe(false);
    const { x, z } = LANDMARKS.station;
    for (const y of [15, 30]) expect(canBuild(cave, { x: x + 4, y, z: z - 9 })).toBe(false);
  });

  it("lets water run into a hole beside a lake, but not up and not on and on", () => {
    const { blockAt } = caveWith({ [placeAt(5, 9, 5)]: WATER });
    expect(leftBehind(blockAt, { x: 6, y: 9, z: 5 })).toBe(WATER);
    expect(leftBehind(blockAt, { x: 5, y: 8, z: 5 })).toBe(WATER);
    expect(leftBehind(blockAt, { x: 7, y: 9, z: 5 })).toBe(AIR);
    expect(leftBehind(blockAt, { x: 5, y: 10, z: 5 })).toBe(AIR);
    expect(placesAround({ x: 6, y: 9, z: 5 })).toContain(placeAt(5, 9, 5));
    expect(placesAround({ x: 0, y: 0, z: 0 })).toHaveLength(4);
  });

  it("reads changes from a request, and refuses those that make no sense", () => {
    expect(parseEdits([[5, 0], [7, stone]])).toEqual([{ place: 5, block: AIR }, { place: 7, block: stone }]);
    const tooMany = Array.from({ length: MOST_EDITS + 1 }, () => [1, 0]);
    for (const value of [null, {}, [], [5], [[5]], [[-1, 0]], [[PLACE_COUNT, 0]], [[1.5, 0]], [[1, ROCK]], [[1, WATER]], [[1, 99]], [[1, "3"]], [[1, 0], null], tooMany]) {
      expect(parseEdits(value), JSON.stringify(value)?.slice(0, 40)).toBeNull();
    }
  });
});

describe("the bag", () => {
  it("of a newcomer holds enough for a small house and is given only once", () => {
    // Walls of five by five blocks, three high, with a door and two windows, and a roof on top.
    const walls = 16 * 3 - 2 - 2;
    expect(countIn(FIRST_KIT.bag, "planks") + countIn(FIRST_KIT.bag, "brick")).toBeGreaterThan(walls);
    expect(countIn(FIRST_KIT.bag, "tiles")).toBeGreaterThanOrEqual(16);
    expect(countIn(FIRST_KIT.bag, "glass")).toBeGreaterThanOrEqual(2);
    expect(countIn(FIRST_KIT.bag, "lamp")).toBeGreaterThanOrEqual(1);
    expect(parseKit(null)).toEqual(FIRST_KIT);
    expect(parseKit({})).toEqual({ bag: {}, flag: null });
  });

  it("is read back as it was stored, without anything that no longer exists", () => {
    const kit = { bag: { stone: 12, lamp: 3 }, flag: { x: 510.5, y: 15, z: 480.25 } };
    expect(parseKit(JSON.parse(JSON.stringify(kit)))).toEqual(kit);
    expect(parseKit({ bag: { stone: -4, lamp: "x", toString: 5, moon: 3, moss: 1 }, flag: { x: -5, y: 2, z: 3 } })).toEqual({ bag: { moss: 1 }, flag: null });
    expect(parseFlag({ x: 1.234567, y: 2, z: 999 })).toEqual({ x: 1.23, y: 2, z: 999 });
    for (const flag of [null, {}, { x: 1, y: 2 }, { x: 1000, y: 2, z: 3 }, { x: NaN, y: 1, z: 1 }]) expect(parseFlag(flag)).toBeNull();
    expect(changedBag({ stone: 1 }, "stone", 2)).toEqual({ stone: 3 });
  });

  it("is filled up for bricks and gold, and never the other way round", () => {
    const wallet = { gold: 100, bricks: 5 };
    const bought = buyPack({ bag: {}, flag: null }, wallet, "brick")!;
    expect(bought).toEqual({ kit: { bag: { brick: PACK }, flag: null }, wallet: { gold: 100, bricks: 3 } });
    expect(buyPack(bought.kit, bought.wallet, "gold")!.wallet).toEqual({ gold: 40, bricks: 3 });
    expect(buyPack(bought.kit, bought.wallet, "trampoline")).toBeNull();
    expect(buyPack(bought.kit, wallet, "stone")).toBeNull();
    for (const id of MATERIALS) {
      const price = priceOf(id);
      if (price) expect((price.bricks ?? 0) + (price.gold ?? 0), id).toBeGreaterThan(0);
    }
  });

  /** How long it takes to build something, in rounds of the games. Whoever digs stone needs no bricks at all. */
  it("costs little enough to build a lot, and too much to build without playing", () => {
    const blocksARound = (ROUND_BRICKS / priceOf("brick")!.bricks!) * PACK;
    expect(blocksARound).toBe(100);
    const [house, castle] = [150, 3_000];
    expect(house / blocksARound).toBeLessThan(2);
    expect(castle / blocksARound).toBeGreaterThan(20);
    const lampsARound = (ROUND_BRICKS / priceOf("lamp")!.bricks!) * PACK;
    expect(lampsARound).toBeLessThan(blocksARound);
    expect(MATERIALS.filter((id) => priceOf(id) === null && firstOf(id) > 0)).toEqual([]);
  });
});

it("knows which blocks stop somebody", () => {
  expect(MATERIALS.every((id) => isSolid(BLOCK[id]))).toBe(true);
});
