/** A village: what can be built on its plots with the bricks from every game, and what it gives back. */

import type { Wallet } from "@/lib/wallet";

export type Resource = "bricks" | "gold";

interface BuildingPlan {
  /** Bricks for the first step; every next step costs that much more than the one before. */
  first: number;
  /** What waits there to be collected. */
  gives?: Resource;
  /** Only one of these fits into the village. */
  single?: boolean;
}

/**
 * Everything that can be built, the cheapest first. The small things cost so little that every round of
 * any game buys something; the big ones keep a player busy for more than a thousand rounds.
 */
const PLANS = {
  garden: { first: 5 },
  trees: { first: 5 },
  pond: { first: 10 },
  petfarm: { first: 10 },
  brickworks: { first: 10, gives: "bricks", single: true },
  icecream: { first: 10 },
  mine: { first: 15, gives: "gold", single: true },
  treehouse: { first: 15 },
  bakery: { first: 20 },
  school: { first: 30 },
  lighthouse: { first: 30 },
  ferriswheel: { first: 40 },
  rocket: { first: 50 },
  cottage: { first: 66 },
  cabin: { first: 66 },
  farm: { first: 66 },
  market: { first: 66, gives: "bricks", single: true },
  fountain: { first: 66 },
  playground: { first: 66 },
  mill: { first: 66 },
  tower: { first: 66 },
  /** These two open another realm, see `realms.ts`. */
  palace: { first: 100, single: true },
  barracks: { first: 100, single: true },
  /** Behind this one is the ski jump in Malinka, for everybody from 13 years on. */
  range: { first: 100, single: true },
  castle: { first: 132 },
} as const satisfies Record<string, BuildingPlan>;

export type BuildingId = keyof typeof PLANS;

export const BUILDING_IDS = Object.keys(PLANS) as BuildingId[];

export const HIGHEST_FLOOR = 5;
/** Plots along one side of the village. They are numbered row by row, from the far left corner. */
export const SIDE = 9;
export const PLOT_COUNT = SIDE * SIDE;
export const PLOT_GAP = 6.6;

/** A plot with something on it. */
export interface Site {
  plot: number;
  building: BuildingId;
  /** Bricks laid so far. */
  bricks: number;
  /** Bricks or gold waiting to be collected. */
  gathered: number;
}

/** All plots in use, in the order of their numbers. */
export type Village = Site[];

function planOf(building: BuildingId): BuildingPlan {
  return PLANS[building];
}

export function isBuildingId(value: unknown): value is BuildingId {
  return typeof value === "string" && Object.hasOwn(PLANS, value);
}

export function isPlot(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < PLOT_COUNT;
}

export function resourceOf(building: BuildingId): Resource | null {
  return planOf(building).gives ?? null;
}

export function siteAt(village: Village, plot: number): Site | null {
  return village.find((site) => site.plot === plot) ?? null;
}

/** Whether a building may still be chosen for a plot; some fit into the village only once. */
export function canChoose(village: Village, building: BuildingId, plot: number): boolean {
  if (!planOf(building).single) return true;
  return !village.some((site) => site.building === building && site.plot !== plot);
}

/** Bricks for one step of a building; the first step is 1. */
export function stepPrice(building: BuildingId, step: number): number {
  return step * planOf(building).first;
}

/** Bricks for the whole building. */
export function fullPrice(building: BuildingId): number {
  let sum = 0;
  for (let step = 1; step <= HIGHEST_FLOOR; step++) sum += stepPrice(building, step);
  return sum;
}

export interface Construction {
  /** Finished steps. */
  floor: number;
  /** Bricks already laid for the next step, and how many it takes; both 0 for a finished building. */
  laid: number;
  needed: number;
}

export function construction(building: BuildingId, bricks: number): Construction {
  let laid = bricks;
  for (let floor = 0; floor < HIGHEST_FLOOR; floor++) {
    const needed = stepPrice(building, floor + 1);
    if (laid < needed) return { floor, laid, needed };
    laid -= needed;
  }
  return { floor: HIGHEST_FLOOR, laid: 0, needed: 0 };
}

export function floorOf(site: Site): number {
  return construction(site.building, site.bricks).floor;
}

/** Every store is full after a day at the latest and then waits until somebody empties it. */
export const HOURS_TO_FILL = 24;
/** From this much on it is worth a bubble over the building, and a tap collects it. */
export const WORTH_COLLECTING = 5;

/** How much fits into the store of a building: 50 bricks in the brickworks, 100 in the market. */
export function storeSize(building: BuildingId, floor: number): number {
  if (floor < 1 || !resourceOf(building)) return 0;
  return building === "brickworks" ? 10 + floor * 8 : floor * 20;
}

/** What the creatures of the brickworks and the mine have gathered by themselves, day and night. */
export function gatheredAfter(building: BuildingId, floor: number, hours: number): number {
  return Math.floor(storeSize(building, floor) * Math.min(1, Math.max(0, hours) / HOURS_TO_FILL));
}

/** How much of the bricks comes back for a building that is sold. The rest is the price of a change of mind. */
export const SALE_PERCENT = 80;

/** What a player gets for a building: most of its bricks, and everything that still waits there. */
export function saleOf(site: Site): Wallet {
  // Rounded in favour of the player, but never to more than was laid.
  const sale = { gold: 0, bricks: Math.ceil((site.bricks * SALE_PERCENT) / 100) };
  const resource = resourceOf(site.building);
  if (resource) sale[resource] += site.gathered;
  return sale;
}

/** The middle of a plot. The village lies around the origin. */
export function placeOf(plot: number): { x: number; z: number } {
  const middle = (SIDE - 1) / 2;
  return { x: ((plot % SIDE) - middle) * PLOT_GAP, z: (Math.floor(plot / SIDE) - middle) * PLOT_GAP };
}

/** The plot at a place, or null on the paths and outside the village. */
export function plotAt(x: number, z: number): number | null {
  const middle = (SIDE - 1) / 2;
  const column = Math.round(x / PLOT_GAP + middle);
  const row = Math.round(z / PLOT_GAP + middle);
  if (column < 0 || column >= SIDE || row < 0 || row >= SIDE) return null;
  const plot = row * SIDE + column;
  const place = placeOf(plot);
  return Math.hypot(place.x - x, place.z - z) < PLOT_GAP * 0.48 ? plot : null;
}

/** The free plot closest to the middle, or null when the village is full. */
export function freePlot(village: Village): number | null {
  const taken = new Set(village.map((site) => site.plot));
  let best: number | null = null;
  let bestGap = Infinity;
  for (let plot = 0; plot < PLOT_COUNT; plot++) {
    const { x, z } = placeOf(plot);
    const gap = Math.hypot(x, z);
    if (taken.has(plot) || gap >= bestGap) continue;
    best = plot;
    bestGap = gap;
  }
  return best;
}
