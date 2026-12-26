/**
 * Several cars on one road. Every ride goes by its own rules and no car can touch another one, so here is
 * only where the cars of others are drawn: side by side at the start, and never inside of the own car.
 */

import { ROAD_HALF } from "@/lib/car-game";

/** The slingshot fires the own car from the middle; the others wait on both sides, a little in front of it. */
const START_SIDE = 2.45;
const START_AHEAD = 4.6;
/** After so many metres everybody is on the line they really drive. */
const MERGED = 45;
/** Two cars side by side need so much room, and they notice each other from so far away. */
const ROOM = 1.85;
const NOTICE = 6.5;
const OUTSIDE = ROAD_HALF + 1.2;

const soft = (t: number) => {
  const share = Math.min(1, Math.max(0, t));
  return share * share * (3 - 2 * share);
};

export interface CarPlace {
  /** Metres from the slingshot, and across the road. */
  at: number;
  x: number;
}

/** Where the car of somebody else is drawn. `side` is -1 or 1 and says where it waits for the start. */
export function drawnBeside(own: CarPlace, other: CarPlace, side: -1 | 1): CarPlace {
  const waiting = 1 - soft(other.at / MERGED);
  const at = other.at + START_AHEAD * waiting;
  const wanted = other.x * (1 - waiting) + side * START_SIDE * waiting;
  // The closer the two are, the more the other one makes room, to the side where it already is.
  const near = soft((NOTICE - Math.abs(at - own.at)) / (NOTICE - 3.5));
  const gap = wanted - own.x;
  const way = Math.abs(gap) < 0.05 ? side : Math.sign(gap);
  const room = ROOM * near;
  const x = Math.abs(gap) < room ? own.x + way * room : wanted;
  if (Math.abs(x) <= OUTSIDE || Math.abs(x) <= Math.abs(other.x)) return { at, x };
  // There is no road left on that side, so it passes on the other one.
  return { at, x: own.x - way * room };
}
