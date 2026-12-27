/**
 * The chairlift beside the ski jump. Whoever comes to play rides up with it, and while the others get on one
 * can already shoot at the targets that hang along the way.
 */

import type { Spot } from "@/lib/cave-grid";
import { groundHeight } from "@/lib/malinka-ground";
import { LIFT_LINE, PYLONS, ROPE } from "@/lib/malinka-solids";

/** Where the rope is held, from the valley to the top. */
const HELD: readonly (readonly [z: number, y: number])[] = [
  [LIFT_LINE.front, 4.1],
  ...[...PYLONS].sort((a, b) => b - a).map((z) => [z, groundHeight(LIFT_LINE.x, z) + ROPE - 0.12] as const),
  [LIFT_LINE.back, 24.05],
];
/** Between two of these places it hangs through a little. */
const SAG = 0.3;
/** How far below the rope one sits. */
export const HANGER = 3;

/** How high the rope is at a place of its way. */
export function ropeHeight(z: number): number {
  for (let i = 1; i < HELD.length; i++) {
    const [[front, low], [back, high]] = [HELD[i - 1], HELD[i]];
    if (z < back && i < HELD.length - 1) continue;
    const share = Math.min(1, Math.max(0, (front - z) / (front - back)));
    return low + (high - low) * share - SAG * 4 * share * (1 - share);
  }
  return HELD[HELD.length - 1][1];
}

const LONG = LIFT_LINE.front - LIFT_LINE.back;
const HALF_TURN = Math.PI * LIFT_LINE.half;
/** Once up, around the wheel, down and around the other wheel. */
export const LOOP = (LONG + HALF_TURN) * 2;

/** Where a chair is after so many metres of rope, and which way it looks. It goes up in the west and down in the east. */
export function chairAt(metres: number): Spot & { turn: number } {
  const way = ((metres % LOOP) + LOOP) % LOOP;
  const { x, back, front, half } = LIFT_LINE;
  if (way < LONG) {
    const z = front - way;
    return { x: x - half, y: ropeHeight(z), z, turn: Math.PI };
  }
  if (way < LONG + HALF_TURN) {
    const angle = (way - LONG) / half;
    return { x: x - Math.cos(angle) * half, y: ropeHeight(back), z: back - Math.sin(angle) * half, turn: Math.PI - angle };
  }
  if (way < LONG * 2 + HALF_TURN) {
    const z = back + way - LONG - HALF_TURN;
    return { x: x + half, y: ropeHeight(z), z, turn: 0 };
  }
  const angle = (way - LONG * 2 - HALF_TURN) / half;
  return { x: x + Math.cos(angle) * half, y: ropeHeight(front), z: front + Math.sin(angle) * half, turn: -angle };
}

/** Metres between two chairs, and how many of them there are. */
export const CHAIR_COUNT = 18;
export const CHAIR_GAP = LOOP / CHAIR_COUNT;
/** Metres a second while nobody rides, and what the ride of a player begins and ends with. */
export const LIFT_PACE = 1.6;
export const RIDE = { from: 1.5, to: LONG - 1.5 } as const;

/** How far a ride is after a part of its time: it starts softly and stops softly. */
export function rideAt(share: number): number {
  const inside = Math.min(1, Math.max(0, share));
  const soft = inside < 0.12 ? (inside * inside) / 0.24 : inside > 0.88 ? 0.88 - ((1 - inside) * (1 - inside)) / 0.24 : inside - 0.06;
  return RIDE.from + ((RIDE.to - RIDE.from) * soft) / 0.88;
}

export const TARGET_RADIUS = 0.5;
/** Round targets on both sides of the way up: metres of the ride where one passes them, how far aside and how high. */
const TARGETS: readonly (readonly [metres: number, aside: number, up: number])[] = [
  [9, 7, 1.7], [13, -4, 3.4], [18, 4.5, 4], [22, 8.5, 2.2], [27, -5.5, 3.4], [31, 5, 1.8],
  [36, 7.5, 3.8], [41, -5, 2.2], [45, 5, 3], [50, 8, 2], [55, -5, 3.4], [59, 5.5, 2.6],
];

/** The middle of every target. */
export const TARGET_SPOTS: readonly Spot[] = TARGETS.map(([metres, aside, up]) => {
  const { x, z } = chairAt(metres);
  return { x: x + aside, y: groundHeight(x + aside, z) + up, z };
});
