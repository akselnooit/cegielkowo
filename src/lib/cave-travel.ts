/** How somebody gets around in the cave: on foot, and now and then with one jump to wherever they want. */

import { LANDMARKS } from "@/lib/cave-buildings";
import type { Pad } from "@/lib/cave-hills";
import { CAVE_SPEED } from "@/lib/cave-walking";
import type { Step } from "@/lib/live";
import { freshTrail, type Trail } from "@/lib/travel";
import type { Point } from "@/lib/world";

/** Milliseconds between two jumps. The cave is big, so it is less than above. */
export const CAVE_JUMP_PAUSE = 10_000;
/** The clocks of a device and the server never agree to the moment. */
const JUMP_TOLERANCE = 1_500;
/** So far a figure may be ahead of what the server knows, because steps come late when the line is slow. */
const SLACK = 30;
const FASTEST = CAVE_SPEED * 1.25;

const { station } = LANDMARKS;

/** Where one comes out of a jump and where one looks from there. Without a height it is on top of what is there. */
export type Landing = Pick<Step, "x" | "y" | "z" | "heading">;

/** In the lift, looking at the way out. */
export const LIFT: Required<Landing> = {
  x: station.x + 0.5,
  y: station.level,
  z: station.z + 0.5,
  heading: Math.PI,
};

/** In front of a building. All of them have their door in the south, and no trees grow there. */
export function inFrontOf({ x, z, halfZ }: Pad): Landing {
  return { x: x + 0.5, z: z + halfZ + 2.5, heading: Math.PI };
}

export function isAtLift({ x, z }: Point): boolean {
  return Math.max(Math.abs(x - LIFT.x), Math.abs(z - LIFT.z)) <= station.halfX + 1;
}

/** The trail after a step, or null when nobody can have got there. Falling is as fast as it is, so only the way over the ground counts. */
export function followedBelow(trail: Trail, step: Point, now: number): Trail | null {
  const far = Math.hypot(step.x - trail.x, step.z - trail.z);
  const possible = trail.slack + (Math.max(0, now - trail.at) / 1000) * FASTEST;
  if (far <= possible) return { ...trail, x: step.x, z: step.z, at: now, slack: Math.min(SLACK, possible - far) };
  return now - trail.jumpedAt >= CAVE_JUMP_PAUSE - JUMP_TOLERANCE ? freshTrail(step, now, now) : null;
}
