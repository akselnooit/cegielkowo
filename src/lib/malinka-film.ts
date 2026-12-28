/** The two little films of the ski jump: somebody who jumps before the ride with the lift, and a hit once more. */

import { soft } from "@/lib/avatar-moves";
import type { Spot } from "@/lib/cave-grid";
import { around, shareOf } from "@/lib/film-shots";
import { TABLE, TRACK, TRACK_HALF, groundHeight, heightOn } from "@/lib/malinka-ground";

const { sin, cos, min, max, atan2, hypot, PI } = Math;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const between = (from: Spot, to: Spot, share: number): Spot => ({ x: mix(from.x, to.x, share), y: mix(from.y, to.y, share), z: mix(from.z, to.z, share) });

/** The seconds in which the jumper leaves the table and lands, and in which the camera turns to the lift. */
export const JUMP_SCENES = { leaves: 2.2, lands: 4, turns: 4.9 } as const;
/** Where the jumper starts, lands and stops, from the top to the valley. */
const PLACES = { start: -39, lands: 7, stops: 19 };

export interface Jumper extends Spot {
  /** Metres a second down the hill. */
  speed: number;
  flies: boolean;
}

/** The jumper at a moment of the film: faster and faster, through the air as if there was no hurry, and out into the valley. */
export function jumperAt(seconds: number): Jumper {
  const { leaves, lands, turns } = JUMP_SCENES;
  if (seconds < leaves) {
    const share = max(0, seconds) / leaves;
    const long = TABLE.z - PLACES.start;
    const z = PLACES.start + long * share ** 1.6;
    return { x: 0, y: heightOn(TRACK, z), z, speed: max(4, (1.6 * long * share ** 0.6) / leaves), flies: false };
  }
  const flight = PLACES.lands - TABLE.z;
  const pace = flight / (lands - leaves);
  if (seconds < lands) {
    const share = (seconds - leaves) / (lands - leaves);
    const goal = groundHeight(0, PLACES.lands);
    const y = TABLE.y + (goal - TABLE.y) * share ** 1.7 + sin(share * PI) * 0.5;
    return { x: 0, y: max(y, groundHeight(0, TABLE.z + flight * share)), z: TABLE.z + flight * share, speed: pace, flies: true };
  }
  const left = 1 - min(1, (seconds - lands) / (turns + 0.6 - lands));
  const z = PLACES.stops - (PLACES.stops - PLACES.lands) * left * left;
  return { x: 0, y: groundHeight(0, z), z, speed: pace * left, flies: false };
}

export interface Sight {
  eye: Spot;
  look: Spot;
}

/** What the camera must not sink into: the ground, and the track with its boards high above it. */
function floorBelow({ x, z }: Spot): number {
  const isOverTrack = z <= TABLE.z && Math.abs(x) < TRACK_HALF + 1;
  return isOverTrack ? heightOn(TRACK, z) + 0.6 : groundHeight(x, z);
}

/** Behind the jumper on the way down, then beside and in front of them in the air. */
export function jumpSight(seconds: number): Sight {
  const { leaves, lands } = JUMP_SCENES;
  const { x, y, z } = jumperAt(seconds);
  const flown = soft((seconds - leaves) / (lands - leaves));
  const behind: Sight = { eye: { x: x + 1.5, y: y + 2.2, z: z - 4.6 }, look: { x, y: y + 0.5, z: z + 6 } };
  const beside: Sight = { eye: { x: x - mix(3.6, 5.2, flown), y: y + mix(0.2, 1.9, flown), z: z + mix(6.2, 4.4, flown) }, look: { x, y: y + 0.9, z } };
  const share = shareOf(seconds, leaves - 0.35, leaves + 0.35);
  const eye = between(behind.eye, beside.eye, share);
  return { eye: { ...eye, y: max(eye.y, floorBelow(eye) + 1.1) }, look: between(behind.look, beside.look, share) };
}

/** At the end the camera flies in a bow to the chair of the player. 1 is there. */
export function landedAt(seconds: number, long: number): number {
  return shareOf(seconds, JUMP_SCENES.turns, long);
}
export function bowTo(from: Spot, to: Spot, share: number): Spot {
  const at = between(from, to, share);
  return { ...at, y: at.y + sin(share * PI) * 6 };
}

/**
 * A hit once more: over the shoulder of whoever has thrown, and with the snowball to the other one. `since` are
 * the seconds since the moment that counts, and negative before it. `most` is how far the camera can stay away.
 */
export function hitSight(by: Spot, beaten: Spot, since: number, most: (from: Spot, to: Spot) => Spot): Sight {
  const turn = atan2(beaten.x - by.x, beaten.z - by.z);
  const gap = hypot(beaten.x - by.x, beaten.z - by.z);
  const chest = { x: beaten.x, y: beaten.y + 1, z: beaten.z };
  const head = { x: by.x, y: by.y + 1.9, z: by.z };
  const shoulder = most(head, { x: by.x - sin(turn) * 2.6 + cos(turn) * 0.95, y: by.y + 2.15, z: by.z - cos(turn) * 2.6 - sin(turn) * 0.95 });
  const close = most(chest, around(chest, turn + PI - 0.75 + max(-0.4, since) * 0.5, 0.3, max(2.6, min(4.6, gap * 0.8))));
  const share = shareOf(since, -0.36, 0.06);
  return { eye: between(shoulder, close, share), look: between({ ...chest, y: chest.y + 0.1 }, chest, share) };
}
