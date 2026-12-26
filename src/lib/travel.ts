/**
 * How a figure gets around. It starts in its own village and has to walk to the others; only now and then
 * it may jump to one of them.
 */

import type { Step } from "@/lib/live";
import { PLOT_GAP } from "@/lib/village";
import { WALK_SPEED } from "@/lib/walking";
import { MAIN_PATH, VILLAGE_EDGE, cellAt, middleOf, WORLD_GAP, type Point } from "@/lib/world";

/** Milliseconds between two jumps. */
export const JUMP_PAUSE = 30_000;
/** The clocks of a device and the server never agree to the moment. */
const JUMP_TOLERANCE = 1_500;
/** So far a figure may be ahead of what the server knows, because steps come late when the line is slow. */
const SLACK = 30;
const FASTEST = WALK_SPEED * 1.25;

/**
 * Where everybody arrives in a village: on the quiet path beside the main one, where no wagons drive.
 * `luck` from 0 to 1 spreads those who jump along the path, so that they do not stand inside of each other.
 */
export function arrivalAt(middle: Point, luck = 0): Pick<Step, "x" | "z" | "heading"> {
  return { x: middle.x - MAIN_PATH, z: middle.z + MAIN_PATH + PLOT_GAP * (1.3 + luck), heading: Math.PI };
}

const isWithin = (place: Point, middle: Point) =>
  Math.max(Math.abs(place.x - middle.x), Math.abs(place.z - middle.z)) <= VILLAGE_EDGE + 1;

export function isInVillage(place: Point, slot: number): boolean {
  return isWithin(place, middleOf(slot));
}

/** What the server remembers about the way of a figure. */
export interface Trail extends Point {
  at: number;
  slack: number;
  /** When the figure jumped the last time. */
  jumpedAt: number;
}

export function freshTrail({ x, z }: Point, now: number, jumpedAt = -Infinity): Trail {
  return { x, z, at: now, slack: SLACK, jumpedAt };
}

/** The trail after a step, or null when nobody can have got there: too far to walk and too early to jump. */
export function followed(trail: Trail, step: Point, now: number): Trail | null {
  const far = Math.hypot(step.x - trail.x, step.z - trail.z);
  const possible = trail.slack + (Math.max(0, now - trail.at) / 1000) * FASTEST;
  if (far <= possible) return { ...trail, x: step.x, z: step.z, at: now, slack: Math.min(SLACK, possible - far) };
  const { column, row } = cellAt(step);
  const lands = isWithin(step, { x: column * WORLD_GAP, z: row * WORLD_GAP });
  return lands && now - trail.jumpedAt >= JUMP_PAUSE - JUMP_TOLERANCE ? freshTrail(step, now, now) : null;
}
