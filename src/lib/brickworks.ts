/**
 * Rules of the game in the brickworks. Clay rides by on belts and becomes a brick after two taps.
 * A stone only stops its belt for a moment, so nothing can be lost. Drawing lives elsewhere.
 */

import { createRandom } from "@/lib/random";

export const BELTS = 4;
/** The belts run from -HALF_BELT to HALF_BELT. */
export const HALF_BELT = 4.2;
export const ROUND_SECONDS = 40;
/** A round never pays more, so that the village still takes its time. */
export const MOST_BRICKS = 20;
const TAPS = 2;
const GOLD_BRICKS = 3;
const JAM_SECONDS = 1.3;
/** How far beside a lump a small finger may land. */
const REACH = 1.1;

export type LumpKind = "clay" | "gold" | "stone";

export interface Lump {
  id: number;
  kind: LumpKind;
  belt: number;
  x: number;
  /** Taps still needed; a stone that has stopped its belt has none left. */
  taps: number;
}

export interface BrickworksGame {
  lumps: Lump[];
  /** Seconds every belt still stands. */
  jams: number[];
  bricks: number;
  time: number;
  nextIn: number;
  nextId: number;
  goldChance: number;
  random: () => number;
}

export type BrickworksEvent =
  | { type: "pressed" | "jammed"; x: number; belt: number }
  | { type: "shaped"; x: number; belt: number; bricks: number };

/** Every step of the brickworks in the village brings more golden clay. */
export function createBrickworks(floor: number, seed: number): BrickworksGame {
  return {
    lumps: [],
    jams: Array.from({ length: BELTS }, () => 0),
    bricks: 0,
    time: 0,
    nextIn: 0,
    nextId: 1,
    goldChance: 0.03 + floor * 0.02,
    random: createRandom(seed),
  };
}

export function isOver(game: BrickworksGame): boolean {
  return game.time >= ROUND_SECONDS || game.bricks >= MOST_BRICKS;
}

/** Neighbouring belts run in opposite directions. */
export function directionOf(belt: number): 1 | -1 {
  return belt % 2 === 0 ? 1 : -1;
}

export function stepBrickworks(game: BrickworksGame, dt: number): void {
  if (isOver(game)) return;
  game.time += dt;
  const hurry = game.time / ROUND_SECONDS;
  for (let belt = 0; belt < BELTS; belt++) game.jams[belt] = Math.max(0, game.jams[belt] - dt);
  for (const lump of game.lumps) {
    if (game.jams[lump.belt] === 0) lump.x += directionOf(lump.belt) * (1 + hurry * 0.9) * dt;
  }
  game.lumps = game.lumps.filter((lump) => lump.x * directionOf(lump.belt) < HALF_BELT);

  game.nextIn -= dt;
  if (game.nextIn > 0) return;
  game.nextIn = 1.5 - hurry * 0.5;
  const free = game.jams.flatMap((_, belt) => {
    const start = -HALF_BELT * directionOf(belt);
    return game.lumps.some((lump) => lump.belt === belt && Math.abs(lump.x - start) < 1.5) ? [] : [belt];
  });
  if (free.length === 0) return;
  const belt = free[Math.floor(game.random() * free.length)];
  const luck = game.random();
  const kind = luck < game.goldChance ? "gold" : luck > 0.84 ? "stone" : "clay";
  game.lumps.push({ id: game.nextId++, kind, belt, x: -HALF_BELT * directionOf(belt), taps: TAPS });
}

/** A tap on a belt. It works on the closest lump within reach. */
export function press(game: BrickworksGame, belt: number, x: number): BrickworksEvent[] {
  if (isOver(game)) return [];
  let lump: Lump | null = null;
  for (const item of game.lumps) {
    if (item.belt !== belt || item.taps === 0 || Math.abs(item.x - x) > REACH) continue;
    if (!lump || Math.abs(item.x - x) < Math.abs(lump.x - x)) lump = item;
  }
  if (!lump) return [];
  if (lump.kind === "stone") {
    // A stone stops its belt only once, or somebody who taps all the time would never see clay again.
    lump.taps = 0;
    game.jams[belt] = JAM_SECONDS;
    return [{ type: "jammed", x: lump.x, belt }];
  }
  lump.taps--;
  if (lump.taps > 0) return [{ type: "pressed", x: lump.x, belt }];
  const before = game.bricks;
  game.bricks = Math.min(MOST_BRICKS, before + (lump.kind === "gold" ? GOLD_BRICKS : 1));
  game.lumps = game.lumps.filter((item) => item !== lump);
  return [{ type: "shaped", x: lump.x, belt, bricks: game.bricks - before }];
}
