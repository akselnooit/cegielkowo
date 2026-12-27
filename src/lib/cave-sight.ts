/** What lies under a finger, or between the eye and the figure: lines of sight through the blocks. */

import { isSolid } from "@/lib/cave-blocks";
import type { Spot } from "@/lib/cave-grid";
import { TALL, type BlockAt } from "@/lib/cave-walking";
import { BODY } from "@/lib/walking";

/** So far from the chest of a figure it can dig and build. */
export const REACH = 7;
const CHEST = 0.8;

export interface Hit {
  spot: Spot;
  /** The free place in front of the side that was hit, where a new block goes. */
  before: Spot;
  far: number;
}

/** The first block on a line of sight, or null when there is none closer than `most`. */
export function firstBlock(blockAt: BlockAt, from: Spot, way: Spot, most: number): Hit | null {
  const long = Math.hypot(way.x, way.y, way.z);
  const axes = (["x", "y", "z"] as const).map((axis) => {
    const [start, slope] = [from[axis], way[axis] / long];
    const cell = Math.floor(start);
    return {
      axis,
      step: slope < 0 ? -1 : 1,
      /** How far it is from one side of a block to the next on this axis, and to the very next one. */
      every: Math.abs(1 / slope),
      next: slope === 0 ? Infinity : (slope > 0 ? cell + 1 - start : start - cell) / Math.abs(slope),
    };
  });
  const spot: Spot = { x: Math.floor(from.x), y: Math.floor(from.y), z: Math.floor(from.z) };
  for (;;) {
    const closest = axes.reduce((best, axis) => (axis.next < best.next ? axis : best));
    const far = closest.next;
    if (!(far <= most)) return null;
    const before = { ...spot };
    spot[closest.axis] += closest.step;
    closest.next += closest.every;
    if (isSolid(blockAt(spot.x, spot.y, spot.z))) return { spot, before, far };
  }
}

/** Where a line of sight enters the figure itself, or null when it goes past. */
export function throughFigure(from: Spot, way: Spot, figure: Spot): number | null {
  const long = Math.hypot(way.x, way.y, way.z);
  let [enter, leave] = [0, Infinity];
  for (const [start, slope, low, high] of [
    [from.x, way.x / long, figure.x - BODY, figure.x + BODY],
    [from.y, way.y / long, figure.y, figure.y + TALL],
    [from.z, way.z / long, figure.z - BODY, figure.z + BODY],
  ]) {
    if (slope === 0) {
      if (start < low || start > high) return null;
      continue;
    }
    const [a, b] = [(low - start) / slope, (high - start) / slope];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave ? enter : null;
}

/** How far the middle of a block is from the chest of a figure. */
export function farFrom(figure: Spot, { x, y, z }: Spot): number {
  return Math.hypot(x + 0.5 - figure.x, y + 0.5 - figure.y - CHEST, z + 0.5 - figure.z);
}

/** Whether a block would stand where a figure is. */
export function isInFigure({ x, y, z }: Spot, figure: Spot): boolean {
  return (
    x + 1 > figure.x - BODY && x < figure.x + BODY && z + 1 > figure.z - BODY && z < figure.z + BODY && y + 1 > figure.y && y < figure.y + TALL
  );
}
