/** Walking through the world on foot. */

import type { Point } from "@/lib/world";

/** Metres a second, so to speak: the figure is a little over one unit tall. */
export const WALK_SPEED = 4.4;
/** Half of the width of a figure. */
export const BODY = 0.3;

/** Something one cannot walk through, seen from above. */
export interface Obstacle {
  left: number;
  right: number;
  back: number;
  front: number;
  /** How high it is; the camera has to look over it or stay in front of it. */
  top: number;
}

function touches({ x, z }: Point, { left, right, back, front }: Obstacle): boolean {
  const [awayX, awayZ] = [x - Math.min(right, Math.max(left, x)), z - Math.min(front, Math.max(back, z))];
  return Math.hypot(awayX, awayZ) < BODY - 0.01;
}

/** The place after a step. Whoever walks against a wall slides along it. */
export function walked(from: Point, dx: number, dz: number, obstacles: readonly Obstacle[]): Point {
  const at = { x: from.x + dx, z: from.z + dz };
  // Two rounds, because the way out of one wall can lead into the next one.
  for (let round = 0; round < 2; round++) {
    for (const { left, right, back, front } of obstacles) {
      const [nearX, nearZ] = [Math.min(right, Math.max(left, at.x)), Math.min(front, Math.max(back, at.z))];
      const [awayX, awayZ] = [at.x - nearX, at.z - nearZ];
      const gap = Math.hypot(awayX, awayZ);
      if (gap >= BODY) continue;
      if (gap > 0.0001) {
        at.x = nearX + (awayX / gap) * BODY;
        at.z = nearZ + (awayZ / gap) * BODY;
        continue;
      }
      // Inside, for example because something has just been built here: out through the closest side.
      const ways = [at.x - left, right - at.x, at.z - back, front - at.z];
      const shortest = ways.indexOf(Math.min(...ways));
      if (shortest === 0) at.x = left - BODY;
      else if (shortest === 1) at.x = right + BODY;
      else if (shortest === 2) at.z = back - BODY;
      else at.z = front + BODY;
    }
  }
  // A gap that is too narrow pushes back and forth; then the step is simply not possible.
  const isStuck = (place: Point) => obstacles.some((obstacle) => touches(place, obstacle));
  return isStuck(at) && !isStuck(from) ? { ...from } : at;
}

/** The turn from one direction to another on the shorter side, between -PI and PI. */
export function turnBetween(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);
  if (turn > Math.PI) return turn - 2 * Math.PI;
  return turn < -Math.PI ? turn + 2 * Math.PI : turn;
}

/**
 * How far one can look from a point before something is in the way. `slope` is how much the line of sight
 * rises with every unit; `height` is where it starts.
 */
export function clearSight(
  from: Point,
  direction: number,
  height: number,
  slope: number,
  most: number,
  obstacles: readonly Obstacle[]
): number {
  const [dx, dz] = [Math.sin(direction), Math.cos(direction)];
  let clear = most;
  for (const { left, right, back, front, top } of obstacles) {
    let [enter, leave] = [0, clear];
    for (const [start, step, low, high] of [
      [from.x, dx, left, right],
      [from.z, dz, back, front],
    ]) {
      if (Math.abs(step) < 1e-6) {
        if (start < low || start > high) enter = Infinity;
        continue;
      }
      const [a, b] = [(low - start) / step, (high - start) / step];
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    // Over the roof one can look as well.
    if (enter <= leave && height + slope * enter < top) clear = Math.min(clear, enter);
  }
  return clear;
}
