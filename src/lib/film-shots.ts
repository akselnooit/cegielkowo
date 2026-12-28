/** Where the camera of a little film is at every moment. Only places and angles, no drawing. */

import { soft } from "@/lib/avatar-moves";
import type { Spot } from "@/lib/cave-grid";
import { VILLAGE_EDGE, cellAt, placeAlong, WORLD_GAP, type Point, type Way } from "@/lib/world";

export interface Shot {
  eye: Spot;
  look: Spot;
  /** Degrees from the bottom of the picture to its top. */
  fov: number;
}

const { sin, cos, min, max, abs } = Math;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** How far a part of a film is between two of its moments, soft at both ends. */
export const shareOf = (seconds: number, from: number, to: number) => soft((seconds - from) / (to - from));

/** A place around another one. `turn` 0 is in front of it, `pitch` is how steeply one looks down. */
export function around({ x, y, z }: Spot, turn: number, pitch: number, distance: number): Spot {
  const flat = cos(pitch) * distance;
  return { x: x + sin(turn) * flat, y: y + sin(pitch) * distance, z: z + cos(turn) * flat };
}

/** How far the camera may go from a place in a direction before a house or a tree is in the way, at most `most`. */
export type Free = (from: Spot, turn: number, pitch: number, most: number) => number;

/** The camera goes a little to the left or to the right when somebody has built a tower right in front of it. */
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.15, -1.15];

/** From where one sees all these places best; from the front when that makes no difference. */
export function openTurn(places: readonly Spot[], pitch: number, distance: number, free: Free): number {
  let best = { turn: 0, clear: 0 };
  for (const turn of TURNS) {
    const clear = min(...places.map((place) => free(place, turn, pitch, distance)));
    if (clear > best.clear + 0.4) best = { turn, clear };
  }
  return best.turn;
}

/** On a phone held upright one sees more from bottom to top, so that the sides are not cut off too close. */
const fovFor = (isUpright: boolean) => (isUpright ? 56 : 42);

/** How the camera looks at a building in the end. */
export const BUILDING = { pitch: 0.54, distance: 13 } as const;

/** Around a building while it puts itself together. At the end one looks up a little, where the fireworks are. */
export function buildingShot({ x, z }: Point, tall: number, turn: number, share: number, isUpright: boolean): Shot {
  const near = soft(min(1, share * 1.7));
  const look = { x, y: tall * 0.4 + soft((share - 0.45) / 0.4) * 1.5, z };
  return { eye: around(look, turn + mix(-0.7, 0.4, soft(share)), mix(0.74, BUILDING.pitch, near), mix(18, BUILDING.distance, near)), look, fov: fovFor(isUpright) };
}

/** The three parts of the way of the first wagon: out of the village, through the forest, and to the other market. */
export const TRADE_SCENES = { leaves: 0, drives: 2.6, arrives: 4.6, stands: 6.4 } as const;
/** How far it drives in each of them, and how much road the camera needs ahead of it. */
const DRIVES = { home: 5.4, forest: 15, last: 11, ahead: 6.4 };

/** Where a straight piece of road through the forest begins, in metres from the start of a way. */
export function forestRoad(way: Way): number {
  const long = DRIVES.forest + DRIVES.ahead;
  const at = (metres: number) => placeAlong(way, metres / way.length);
  const isOutside = ({ x, z }: Point) => {
    const { column, row } = cellAt({ x, z });
    return max(abs(x - column * WORLD_GAP), abs(z - row * WORLD_GAP)) > VILLAGE_EDGE + 1;
  };
  const good: number[] = [];
  for (let start = 0; start + long <= way.length; start += 1) {
    const [first, last] = [at(start), at(start + long)];
    if (isOutside(first) && isOutside(last) && abs(first.heading - last.heading) < 0.01) good.push(start);
  }
  return good[Math.floor(good.length / 2)] ?? max(0, (way.length - long) / 2);
}

/** How far the wagon has come after some seconds of its film, in metres of its way. */
export function wagonAt(way: Way, forest: number, seconds: number): number {
  const { drives, arrives, stands } = TRADE_SCENES;
  if (seconds < drives) {
    const gone = max(0, seconds - 0.7) / (drives - 0.7);
    return min(way.length, DRIVES.home * gone * gone * (2 - gone));
  }
  if (seconds < arrives) return forest + (DRIVES.forest * (seconds - drives)) / (arrives - drives);
  const left = 1 - min(1, (seconds - arrives) / (stands - arrives));
  return way.length - min(way.length, DRIVES.last) * left * left;
}

/** How the camera looks at the two markets, more or less. */
export const MARKET = { pitch: 0.62, distance: 11 } as const;

/** The camera beside the first wagon. `turns` are the sides from which one sees both markets best. */
export function tradeShot(way: Way, forest: number, turns: { home: number; away: number }, seconds: number, isUpright: boolean): Shot {
  const metres = wagonAt(way, forest, seconds);
  const { x, z } = placeAlong(way, metres / way.length);
  const fov = fovFor(isUpright);
  const { drives, arrives } = TRADE_SCENES;
  if (seconds < drives) {
    const share = soft(seconds / drives);
    const look = { x, y: 1, z };
    return { eye: around(look, turns.home + mix(0.22, -0.16, share), mix(0.56, 0.68, share), mix(9.5, 12, share)), look, fov };
  }
  if (seconds < arrives) {
    // Low over the road, right in front of the creature that pulls.
    const share = (seconds - drives) / (arrives - drives);
    const ahead = placeAlong(way, (metres + mix(DRIVES.ahead, 5.4, share)) / way.length);
    const aside = mix(-1.5, 1.3, soft(share));
    const eye = { x: ahead.x + cos(ahead.heading) * aside, y: mix(1.1, 1.9, share), z: ahead.z - sin(ahead.heading) * aside };
    return { eye, look: { x, y: 1.1, z }, fov: fov + 6 };
  }
  const share = soft((seconds - arrives) / 2.8);
  const look = { x, y: 1 + share, z };
  return { eye: around(look, turns.away + mix(-0.3, 0.16, share), mix(0.74, 0.58, share), mix(10, 14, share)), look, fov };
}

/** The film about a realm: first right in front of the hero on the path, and then both of them from above. */
export const REALM_SCENES = { meets: 2.5, clashes: 4 } as const;

export function realmShot({ x, z }: Point, turn: number, seconds: number, total: number, isUpright: boolean): Shot {
  const { meets } = REALM_SCENES;
  const fov = fovFor(isUpright);
  if (seconds < meets) {
    // There are houses on both sides, so the camera comes down along the path.
    const share = soft(seconds / (meets - 0.4));
    const look = { x, y: mix(0.4, 0.85, share), z };
    return { eye: { x: x + mix(15, 3.4, share), y: mix(8, 0.8, share), z: z + mix(1.6, 0.5, share) }, look, fov: fov - 4 };
  }
  const share = (seconds - meets) / (total - meets);
  const look = { x, y: 0.9 + share * 0.5, z };
  return { eye: around(look, turn + mix(0.4, -0.25, soft(share)), mix(0.64, 0.58, share), mix(11, 8, soft(min(1, share * 2.2))) + max(0, share - 0.6) * 5), look, fov };
}

/** From which side one looks at two who fight, and how steeply. */
export interface FightAngle {
  side: 1 | -1;
  pitch: number;
  distance: number;
}

/** Two who fight: what is between them, how far apart they are, and the direction from which the winner came. */
function fightOf(winner: Spot, other: Spot) {
  return {
    look: { x: (winner.x + other.x) / 2, y: (winner.y + other.y) / 2 + 0.75, z: (winner.z + other.z) / 2 },
    gap: Math.hypot(other.x - winner.x, other.z - winner.z),
    behind: Math.atan2(winner.x - other.x, winner.z - other.z),
  };
}
/** The camera goes from behind the shoulder of the winner around to the other side. */
const SWEEP = { from: 0.6, to: 1.95 };
const PITCHES = [0.3, 0.52];
/** From up here one sees over the roofs, so nothing has to be looked for any more. */
const HIGH = 0.84;

/** The lowest way around a fight on which nothing is in front of it. */
export function fightAngle(winner: Spot, other: Spot, isUpright: boolean, free: Free): FightAngle {
  const { look, gap, behind } = fightOf(winner, other);
  const most = max(isUpright ? 6.4 : 4.6, gap * (isUpright ? 2.4 : 1.3) + (isUpright ? 2.2 : 1));
  const clearOf = (side: number, pitch: number) => min(...[0, 0.33, 0.67, 1].map((share) => free(look, behind + side * mix(SWEEP.from, SWEEP.to, share), pitch, most)));
  for (const pitch of [...PITCHES, HIGH]) {
    const side = clearOf(-1, pitch) > clearOf(1, pitch) + 0.3 ? -1 : 1;
    if (pitch === HIGH || clearOf(side, pitch) > most * 0.88) return { side, pitch, distance: most };
  }
  return { side: 1, pitch: HIGH, distance: most };
}

/** Half around two who fight, a little closer all the time. */
export function fightShot(winner: Spot, other: Spot, { side, pitch, distance }: FightAngle, share: number, isUpright: boolean): Shot {
  const { look, behind } = fightOf(winner, other);
  const turn = behind + side * mix(SWEEP.from, SWEEP.to, soft(share));
  return { eye: around(look, turn, pitch, distance * mix(1, 0.94, share)), look, fov: fovFor(isUpright) };
}
