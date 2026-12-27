import { describe, expect, it } from "vitest";
import { AIR, BLOCK, ROCK, WATER } from "@/lib/cave-blocks";
import { LANDMARKS } from "@/lib/cave-buildings";
import { CAVE_SIDE } from "@/lib/cave-grid";
import { Ground } from "@/lib/cave-ground";
import { farFrom, firstBlock, isInFigure, throughFigure } from "@/lib/cave-sight";
import { CAVE_SPEED, hasRoom, isSwimming, moved, type BlockAt, type Body, type Motion } from "@/lib/cave-walking";

const STEP = 1 / 60;
const { stone, trampoline } = BLOCK;

/** A flat floor at height 10 with some more blocks on it, or holes in it. */
function floorWith(more: Record<string, number> = {}): BlockAt {
  return (x, y, z) => more[`${x}/${y}/${z}`] ?? (y < 10 ? stone : AIR);
}

const start: Body = { x: 0.5, y: 10, z: 0.5, rise: 0, stands: true };

/** Walks towards +x for some seconds and tells everything that happened. */
function walk(blockAt: BlockAt, seconds: number, { body = start, speed = CAVE_SPEED, up = false } = {}) {
  const motions: Motion[] = [];
  let highest = body.y;
  for (let i = 0; i < seconds / STEP; i++) {
    const next = moved(body, speed * STEP, 0, up, STEP, blockAt);
    body = next.body;
    if (next.motion) motions.push(next.motion);
    highest = Math.max(highest, body.y);
  }
  return { body, motions, highest };
}

describe("walking on blocks", () => {
  it("goes at an even pace, and it takes minutes from one end of the cave to the other", () => {
    const { body, motions } = walk(floorWith(), 2);
    expect(body.x).toBeCloseTo(0.5 + 2 * CAVE_SPEED, 1);
    expect(body).toMatchObject({ y: 10, z: 0.5, stands: true });
    expect(motions).toEqual([]);
    const minutes = CAVE_SIDE / CAVE_SPEED / 60;
    expect(minutes).toBeGreaterThan(2);
    expect(minutes).toBeLessThan(5);
  });

  it("goes up a step by itself, but not up a wall of two", () => {
    expect(walk(floorWith({ "3/10/0": stone }), 0.7).body.y).toBe(11);
    const wall = floorWith({ "3/10/0": stone, "3/11/0": stone });
    const { body } = walk(wall, 2);
    expect(body.y).toBe(10);
    expect(body.x).toBeCloseTo(2.7, 1);
  });

  it("does not go up where the head has no room", () => {
    const low = floorWith({ "3/10/0": stone, "3/12/0": stone });
    expect(walk(low, 2).body.x).toBeCloseTo(2.7, 1);
    const roof = floorWith({ "3/10/0": stone, "2/12/0": stone });
    expect(walk(roof, 2).body.x).toBeCloseTo(2.7, 1);
  });

  it("slides along a wall", () => {
    const wall: BlockAt = (x, y) => (x >= 3 || y < 10 ? stone : AIR);
    let body = start;
    for (let i = 0; i < 90; i++) body = moved(body, 0.08, 0.05, false, STEP, wall).body;
    expect(body.x).toBeCloseTo(2.7, 1);
    expect(body.z).toBeCloseTo(5, 1);
  });

  it("jumps over one block and never through a ceiling", () => {
    const { highest, motions } = walk(floorWith(), 0.6, { speed: 0, up: true });
    expect(highest).toBeGreaterThan(11.05);
    expect(highest).toBeLessThan(11.95);
    expect(motions[0]).toBe("jumped");
    expect(walk(floorWith({ "0/12/0": stone }), 0.6, { speed: 0, up: true }).highest).toBeLessThan(10.75);
  });

  it("falls as deep as the hole is, and lands softly", () => {
    const cliff: BlockAt = (x, y) => (y < (x < 2 ? 40 : 10) ? stone : AIR);
    const { body, motions } = walk(cliff, 4, { body: { ...start, y: 40 }, speed: 1 });
    expect(body).toMatchObject({ y: 10, stands: true });
    expect(motions).toEqual(["landed"]);
  });

  it("is thrown up by a trampoline again and again, and higher whoever jumps along", () => {
    const springy = floorWith({ "0/9/0": trampoline });
    const fall = { ...start, y: 13, stands: false };
    const { motions, highest } = walk(springy, 6, { body: fall, speed: 0 });
    expect(motions.length).toBeGreaterThan(3);
    expect(new Set(motions)).toEqual(new Set(["bounced"]));
    expect(highest).toBeGreaterThan(13.5);
    expect(walk(springy, 6, { body: fall, speed: 0, up: true }).highest).toBeGreaterThan(highest + 2);
    // Just walking over it does nothing.
    expect(walk(springy, 0.05, { speed: 0 }).motions).toEqual([]);
  });

  it("swims in deep water and climbs out of it", () => {
    const pool: BlockAt = (x, y) => (x < 0 || x > 5 || y < 5 ? (y < 11 ? stone : AIR) : y < 10 ? WATER : AIR);
    const floating = walk(pool, 3, { body: { ...start, y: 6, stands: false }, speed: 0 }).body;
    expect(isSwimming(pool, floating)).toBe(true);
    expect(floating.y).toBeGreaterThan(9);
    expect(floating.y).toBeLessThan(9.4);
    expect(walk(pool, 3, { body: floating }).body.y).toBe(11);
    expect(walk(pool, 1, { body: { ...start, y: 20, stands: false }, speed: 0 }).motions).toContain("splashed");
  });

  it("lifts whoever stands where something is built", () => {
    const { body } = moved(start, 0, 0, false, STEP, floorWith({ "0/10/0": stone }));
    expect(body.y).toBe(11);
    // With no room at all it stays where it is and can still dig itself out.
    const buried: BlockAt = () => stone;
    expect(moved(start, 1, 1, true, STEP, buried).body).toEqual(start);
  });

  it("leads from the lift through the gate of the fortress up to the throne", () => {
    const ground = new Ground(60);
    const blockAt: BlockAt = (x, y, z) => ground.at(x, y, z);
    const { station, fortress } = LANDMARKS;
    let body: Body = { x: station.x + 0.5, y: station.level, z: station.z + 0.5, rise: 0, stands: true };
    const goal = fortress.z - 10;
    let seconds = 0;
    while (body.z > goal && seconds < 60) {
      body = moved(body, 0, -CAVE_SPEED * STEP, false, STEP, blockAt).body;
      seconds += STEP;
    }
    expect(seconds).toBeLessThan(25);
    expect(body.y).toBe(fortress.level);
    expect(hasRoom(blockAt, body.x, body.y, body.z)).toBe(true);
  });
});

describe("the line of sight", () => {
  const wall = floorWith({ "4/11/0": stone });

  it("finds the block under a finger and the free place in front of it", () => {
    expect(firstBlock(wall, { x: 0.5, y: 11.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 9)).toEqual({
      spot: { x: 4, y: 11, z: 0 },
      before: { x: 3, y: 11, z: 0 },
      far: 3.5,
    });
    const down = firstBlock(wall, { x: 2.5, y: 14, z: 0.5 }, { x: 0, y: -2, z: 0 }, 9)!;
    expect(down).toMatchObject({ spot: { x: 2, y: 9, z: 0 }, before: { x: 2, y: 10, z: 0 }, far: 4 });
    expect(firstBlock(wall, { x: 0.5, y: 11.5, z: 0.5 }, { x: -1, y: 0.01, z: 0 }, 9)).toBeNull();
    expect(firstBlock(wall, { x: 0.5, y: 11.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 3)).toBeNull();
    expect(firstBlock(wall, { x: 0.5, y: 11.5, z: 0.5 }, { x: 0, y: 0, z: 0 }, 3)).toBeNull();
  });

  it("goes through water, and slanted lines hit what they pass", () => {
    const lake: BlockAt = (_, y) => (y < 8 ? ROCK : y < 10 ? WATER : AIR);
    expect(firstBlock(lake, { x: 0.5, y: 12, z: 0.5 }, { x: 0.3, y: -1, z: 0.2 }, 20)!.spot.y).toBe(7);
    const { spot, before } = firstBlock(wall, { x: 0.2, y: 12.9, z: 0.1 }, { x: 1, y: -0.45, z: 0.1 }, 20)!;
    expect(spot).toEqual({ x: 4, y: 11, z: 0 });
    expect(Math.abs(spot.x - before.x) + Math.abs(spot.y - before.y) + Math.abs(spot.z - before.z)).toBe(1);
  });

  it("knows when a finger touches the figure itself, and what stands in it", () => {
    const eye = { x: 0.5, y: 11, z: -6 };
    expect(throughFigure(eye, { x: 0, y: 0, z: 1 }, start)).toBeCloseTo(6.2);
    expect(throughFigure(eye, { x: 0.3, y: 0, z: 1 }, start)).toBeNull();
    expect(throughFigure(eye, { x: 0, y: 0, z: -1 }, start)).toBeNull();
    expect(isInFigure({ x: 0, y: 10, z: 0 }, start)).toBe(true);
    expect(isInFigure({ x: 0, y: 11, z: 0 }, start)).toBe(true);
    expect(isInFigure({ x: 0, y: 9, z: 0 }, start)).toBe(false);
    expect(isInFigure({ x: 1, y: 10, z: 0 }, start)).toBe(false);
    expect(farFrom(start, { x: 0, y: 10, z: 0 })).toBeLessThan(0.5);
    expect(farFrom(start, { x: 5, y: 10, z: 0 })).toBeCloseTo(5, 0);
  });
});
