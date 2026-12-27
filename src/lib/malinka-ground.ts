/**
 * The ground of the ski jump in Malinka, in metres. It is a copy of the real place in small: the jump comes
 * down the hill from the north, the outrun lies in the valley, and the road runs through a tunnel below it.
 * Every device and the server work the ground out by themselves, so as in the cave there is only plain
 * arithmetic here: a sine is not the same everywhere.
 */

import { waves } from "@/lib/cave-hills";

/** The edges of the ground. To the right is east, and to the front is down the hill. */
export const FIELD = { left: -46, right: 46, back: -63, front: 59 } as const;

const { floor, min, max, abs } = Math;

type Line = readonly (readonly [z: number, y: number])[];

/** The hillside beside the jump, from the top to the valley. */
const HILLSIDE: Line = [[-64, 20], [-47, 20], [-40, 17.8], [-28, 14], [-14, 10.5], [-4, 6.9], [6, 3.1], [14, 0.4], [18, 0], [60, 0]];

/** Where one lands: a gentle start, steep in the middle, and flat at the end. */
const LANDING: Line = [
  [-18, 11.4], [-14, 10.5], [-11, 9.9], [-8, 8.8], [-5, 7.15], [-2, 5.3], [1, 3.4], [4, 1.85], [7, 0.8], [10, 0.22], [13, 0], [60, 0],
];
/** Half of the width of the slope one lands on, and of the way over into the hillside beside it. */
export const LANDING_HALF = 8.5;
const LANDING_EDGE = 3;

/**
 * The track of the jump, on pillars high over the hillside: from the bar at the top to the edge one jumps
 * from. It is not part of the ground, but the ground and the building have to know where it is.
 */
export const TRACK: Line = [[-47, 27], [-36, 20.2], [-33, 18.55], [-30, 17.2], [-27, 16.1], [-24, 15.2], [-21, 14.5], [-14, 13.2]];
export const TRACK_HALF = 3;
/** The edge one jumps from. */
export const TABLE = { z: -14, y: 13.2 } as const;

/** The height of a line at a place, straight from one point to the next. */
export function heightOn(line: Line, z: number): number {
  if (z <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    const [[fromZ, fromY], [toZ, toY]] = [line[i - 1], line[i]];
    if (z <= toZ) return fromY + ((toY - fromY) * (z - fromZ)) / (toZ - fromZ);
  }
  return line[line.length - 1][1];
}

/** The same without corners: the middle of what is around the place. */
function softly(line: Line, z: number, reach: number): number {
  let sum = 0;
  for (const [step, weight] of [[-1, 1], [-0.5, 2], [0, 3], [0.5, 2], [1, 1]]) sum += heightOn(line, z + step * reach) * weight;
  return sum / 9;
}

/** From 0 to 1, soft at both ends. */
const eased = (share: number) => {
  const inside = min(1, max(0, share));
  return inside * inside * (3 - 2 * inside);
};

/** Level ground that somebody has dug out of the hill or filled up. */
interface Terrace {
  left: number;
  right: number;
  back: number;
  front: number;
  level: number;
  /** So many metres around it the ground goes over into the hill. */
  edge: number;
}

export const TERRACES = {
  /** In front of the tower of the judges, and below the tower itself, which stands half in the hill. */
  tower: { left: 12, right: 41, back: -2, front: 15.5, level: 3, edge: 3.2 },
  cellar: { left: 13, right: 20, back: -5, front: 2, level: 2.95, edge: 0.95 },
  /** Around the lower station of the lift. */
  station: { left: -42, right: -13, back: 6, front: 23, level: 0, edge: 4.6 },
  /** A clearing in the forest, where the snow groomer has its garage. */
  clearing: { left: -29, right: -17, back: -27, front: -16, level: 12.2, edge: 4 },
  /** Where the road up to the start bends. */
  bend: { left: 22, right: 37, back: -35, front: -26, level: 15, edge: 7 },
} as const satisfies Record<string, Terrace>;

/** A way that goes evenly down from the back to the front. */
interface Ramp {
  left: number;
  right: number;
  back: number;
  front: number;
  from: number;
  to: number;
}

const RAMPS: readonly Ramp[] = [
  // Beside the stream, down to the station.
  { left: -44, right: -39.5, back: -9, front: 7, from: 8.6, to: 0 },
  // The road down to the tower of the judges, far in the east.
  { left: 39, right: 43.5, back: -13, front: 0, from: 10.1, to: 3 },
  // From the slope to the terrace of the tower, through a gate in the boards.
  { left: 9, right: 13, back: 0.5, front: 3.5, from: 3.6, to: 3 },
  // To the back door of the tower, which is one floor higher than the one in front.
  { left: 14, right: 19, back: -10, front: -5.6, from: 9, to: 6.8 },
];
const RAMP_EDGE = 1.6;

/** The stream comes out of the forest and runs in a small ditch that one can hide in. */
const STREAM: readonly (readonly [x: number, z: number])[] = [[-47, -17], [-38, -15], [-31, -9], [-22, -6], [-14, -1.5]];
const DITCH = { half: 2.3, deep: 1.05 };

/** The road below the outrun. On both sides it comes up to the level of the valley again. */
export const ROAD = { back: 24, front: 30, level: -4, climb: { from: 33, to: 43 } } as const;
/** The roof of the tunnel, on which the outrun goes on. */
export const TUNNEL_HALF = 14;

function streamAt(x: number, z: number): number {
  let closest = Infinity;
  for (let i = 1; i < STREAM.length; i++) {
    const [[fromX, fromZ], [toX, toZ]] = [STREAM[i - 1], STREAM[i]];
    const [wayX, wayZ] = [toX - fromX, toZ - fromZ];
    const share = min(1, max(0, ((x - fromX) * wayX + (z - fromZ) * wayZ) / (wayX * wayX + wayZ * wayZ)));
    const [dx, dz] = [x - fromX - wayX * share, z - fromZ - wayZ * share];
    closest = min(closest, dx * dx + dz * dz);
  }
  const share = 1 - closest / (DITCH.half * DITCH.half);
  return share > 0 ? share * share * DITCH.deep : 0;
}

/** Whether a place lies in the bed of the stream. */
export function isInStream(x: number, z: number): boolean {
  return streamAt(x, z) > DITCH.deep * 0.45;
}

/** The ground before anything is built, worked out from the place alone. */
function shapeAt(x: number, z: number): number {
  let height = softly(HILLSIDE, z, 2.5);

  // Only between the trees the ground is uneven; where people walk and ski it is rolled flat.
  const wild = eased((abs(x) - 11) / 7) * eased((z + 47) / 5) * eased((-1 - z) / 5);
  height += (waves(x + 200, z + 200, 7, 41) - 0.5) * 1.5 * wild - streamAt(x, z);

  for (const { left, right, back, front, from, to } of RAMPS) {
    const away = max(0, left - x, x - right);
    if (away >= RAMP_EDGE || z < back - RAMP_EDGE || z > front + RAMP_EDGE) continue;
    const level = from + (to - from) * min(1, max(0, (z - back) / (front - back)));
    const ends = max(0, back - z, z - front);
    height += (level - height) * eased(1 - max(away, ends) / RAMP_EDGE);
  }
  for (const { left, right, back, front, level, edge } of Object.values(TERRACES)) {
    const away = max(0, left - x, x - right, back - z, z - front);
    if (away >= edge) continue;
    const share = eased(1 - away / edge);
    // A way down to a terrace is cut into its edge, and must not be filled up again.
    const isCut = RAMPS.some((ramp) => x >= ramp.left - 0.5 && x <= ramp.right + 0.5 && z >= ramp.back && z <= ramp.front);
    if (!isCut) height += (level - height) * share;
  }

  const beside = eased((LANDING_HALF + LANDING_EDGE - abs(x)) / LANDING_EDGE) * eased((z + 18) / 3);
  // The terrace of the tower and the station begin right beside the slope.
  height += (softly(LANDING, z, 1.5) - height) * (abs(x) <= LANDING_HALF ? eased((z + 18) / 3) : beside * (z < 12 ? 0.6 : 0));

  if (z >= ROAD.back && z <= ROAD.front) {
    const { from, to } = ROAD.climb;
    height = ROAD.level * (1 - min(1, max(0, (abs(x) - from) / (to - from))));
  }
  return height;
}

const WIDE = FIELD.right - FIELD.left + 1;
const DEEP = FIELD.front - FIELD.back + 1;
/** The height at every whole metre. Between them the ground is made of flat triangles, the same that are drawn. */
const HEIGHTS = new Float64Array(WIDE * DEEP);
for (let row = 0; row < DEEP; row++) {
  for (let column = 0; column < WIDE; column++) HEIGHTS[row * WIDE + column] = shapeAt(FIELD.left + column, FIELD.back + row);
}

/** The height of one of the corners, by its whole metres. */
export function cornerHeight(x: number, z: number): number {
  const column = min(WIDE - 1, max(0, x - FIELD.left));
  const row = min(DEEP - 1, max(0, z - FIELD.back));
  return HEIGHTS[row * WIDE + column];
}

/** How high the ground is at a place. */
export function groundHeight(x: number, z: number): number {
  const column = min(WIDE - 2, max(0, floor(x - FIELD.left)));
  const row = min(DEEP - 2, max(0, floor(z - FIELD.back)));
  const right = min(1, max(0, x - FIELD.left - column));
  const front = min(1, max(0, z - FIELD.back - row));
  const at = row * WIDE + column;
  const [a, b, c, d] = [HEIGHTS[at], HEIGHTS[at + 1], HEIGHTS[at + WIDE], HEIGHTS[at + WIDE + 1]];
  // Every square is cut from its far right corner to its near left one.
  return right + front <= 1 ? a + (b - a) * right + (c - a) * front : d + (c - d) * (1 - right) + (b - d) * (1 - front);
}

/** How much the ground rises to the right and to the front for every metre. */
export function groundSlope(x: number, z: number): { x: number; z: number } {
  const column = min(WIDE - 2, max(0, floor(x - FIELD.left)));
  const row = min(DEEP - 2, max(0, floor(z - FIELD.back)));
  const at = row * WIDE + column;
  const [a, b, c, d] = [HEIGHTS[at], HEIGHTS[at + 1], HEIGHTS[at + WIDE], HEIGHTS[at + WIDE + 1]];
  const isBack = x - FIELD.left - column + (z - FIELD.back - row) <= 1;
  return isBack ? { x: b - a, z: c - a } : { x: d - c, z: d - b };
}

/** What the length of a jump is multiplied with, so that the small hill has the numbers of the big one. */
export const JUMP_SCALE = 5.5;
/** The real hill: here most jumps end, and beyond the second line it becomes too flat to land. */
export const K_POINT = 120;
export const HILL_SIZE = 134;

/** How long a jump was that ended at a place, in metres of the real hill and to the half metre, as judges measure it. */
export function jumpLength(z: number): number {
  return max(0, floor((z - TABLE.z) * JUMP_SCALE * 2 + 0.5) / 2);
}

/** Where a jump of so many metres ends. */
export function landingOf(metres: number): number {
  return TABLE.z + metres / JUMP_SCALE;
}
