import { describe, expect, it } from "vitest";
import {
  BELTS,
  HALF_BELT,
  MOST_BRICKS,
  ROUND_SECONDS,
  createBrickworks,
  isOver,
  press,
  stepBrickworks,
} from "@/lib/brickworks";
import { createRandom } from "@/lib/random";
import { ROUND_BRICKS } from "@/lib/wallet";

const STEP = 1 / 60;

/** Plays a round, tapping clay every `pause` seconds and finishing what was begun. */
function play(pause: number, seed: number, floor = 1): { bricks: number; seconds: number } {
  const game = createBrickworks(floor, seed);
  const random = createRandom(seed + 100);
  let wait = 1;
  while (!isOver(game)) {
    stepBrickworks(game, STEP);
    wait -= STEP;
    if (wait > 0) continue;
    const clay = game.lumps.filter((lump) => lump.kind !== "stone");
    if (clay.length === 0) continue;
    const lump = clay.find((item) => item.taps === 1) ?? clay[Math.floor(random() * clay.length)];
    press(game, lump.belt, lump.x + (random() - 0.5) * 0.8);
    wait = pause;
  }
  return { bricks: game.bricks, seconds: game.time };
}

describe("the game in the brickworks", () => {
  it("pays a small child something and nobody more than the limit", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const slow = play(1.4, seed).bricks;
      const quick = play(0.3, seed).bricks;
      expect(slow).toBeGreaterThanOrEqual(4);
      expect(quick).toBeGreaterThan(ROUND_BRICKS);
      expect(quick).toBeGreaterThan(slow);
      expect(quick).toBeLessThanOrEqual(MOST_BRICKS);
    }
  });

  it("ends by itself, also when nobody touches anything", () => {
    const game = createBrickworks(1, 7);
    for (let i = 0; i < (ROUND_SECONDS + 5) * 60; i++) stepBrickworks(game, STEP);
    expect(isOver(game)).toBe(true);
    expect(game.bricks).toBe(0);
    expect(press(game, 0, 0)).toEqual([]);
  });

  it("makes a brick after two taps, and more of golden clay", () => {
    const game = createBrickworks(1, 7);
    game.lumps = [
      { id: 1, kind: "clay", belt: 0, x: 1, taps: 2 },
      { id: 2, kind: "gold", belt: 1, x: 1, taps: 2 },
    ];
    expect(press(game, 0, 1.4)[0].type).toBe("pressed");
    expect(press(game, 0, 1.4)).toEqual([{ type: "shaped", x: 1, belt: 0, bricks: 1 }]);
    for (let i = 0; i < 2; i++) press(game, 1, 1);
    expect(game.bricks).toBe(4);
    expect(game.lumps).toEqual([]);
  });

  it("stops only the belt of a stone, for a moment, and takes nothing away", () => {
    const game = createBrickworks(1, 7);
    game.bricks = 5;
    game.nextIn = 100;
    game.lumps = [
      { id: 1, kind: "stone", belt: 0, x: 0, taps: 2 },
      { id: 2, kind: "clay", belt: 2, x: 0, taps: 2 },
    ];
    expect(press(game, 0, 0)[0].type).toBe("jammed");
    stepBrickworks(game, 0.5);
    expect(game.lumps[0].x).toBe(0);
    expect(game.lumps[1].x).toBeGreaterThan(0);
    stepBrickworks(game, 1);
    stepBrickworks(game, 0.1);
    expect(game.lumps[0].x).toBeGreaterThan(0);
    expect(game.bricks).toBe(5);
  });

  it("keeps going for somebody who taps everywhere all the time", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = createBrickworks(1, seed);
      while (!isOver(game)) {
        stepBrickworks(game, STEP);
        for (let belt = 0; belt < BELTS; belt++) for (let x = -4; x <= 4; x++) press(game, belt, x);
      }
      expect(game.bricks).toBeGreaterThan(ROUND_BRICKS);
    }
  });

  it("ignores taps beside the clay, and clay that has left the belt", () => {
    const game = createBrickworks(1, 7);
    game.nextIn = 100;
    game.lumps = [{ id: 1, kind: "clay", belt: 0, x: 0, taps: 2 }];
    expect(press(game, 0, 2)).toEqual([]);
    expect(press(game, BELTS - 1, 0)).toEqual([]);
    game.lumps[0].x = HALF_BELT;
    stepBrickworks(game, STEP);
    expect(game.lumps).toEqual([]);
  });
});
