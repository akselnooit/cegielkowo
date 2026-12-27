/**
 * Everything that stands on the ski jump and stops a figure or a snowball. The same boxes are drawn on the
 * device, so what one sees is what one hits. All openings are at least 1.8 metres wide: thumbs steer here.
 */

import { chance } from "@/lib/cave-hills";
import {
  FIELD,
  LANDING_HALF,
  ROAD,
  TABLE,
  TRACK,
  TRACK_HALF,
  TUNNEL_HALF,
  groundHeight,
  heightOn,
  isInStream,
} from "@/lib/malinka-ground";

/** What something is made of or what it is, for drawing it and for its sound. */
export type Thing =
  | "net"
  | "boards"
  | "banner"
  | "rail"
  | "concrete"
  | "plaster"
  | "wood"
  | "planks"
  | "stairs"
  | "ice"
  | "deck"
  | "roof"
  | "metal"
  | "container"
  | "crate"
  | "van"
  | "bus"
  | "car"
  | "groomer"
  | "booth"
  | "stand"
  | "podium"
  | "drift"
  | "snowman"
  | "tree"
  | "log"
  | "pylon";

/** A box, or a round pillar. Its top may be a slope, and then it may be only a slab one can go below. */
export interface Solid {
  is: Thing;
  left: number;
  right: number;
  back: number;
  front: number;
  bottom: number;
  /** The height of the top in the far left corner. */
  top: number;
  /** How much the top rises for every metre to the right and to the front. */
  riseX: number;
  riseZ: number;
  /** How thick a slab is whose lower side is as steep as its top; 0 for something that goes down to its bottom. */
  thick: number;
  round: boolean;
  /** Which one of several colours it has. */
  tint: number;
}

type Extra = Partial<Pick<Solid, "riseX" | "riseZ" | "thick" | "round" | "tint">>;

const found: Solid[] = [];

function box(is: Thing, [left, right]: Pair, [back, front]: Pair, [bottom, top]: Pair, extra: Extra = {}): void {
  found.push({ is, left, right, back, front, bottom, top, riseX: 0, riseZ: 0, thick: 0, round: false, tint: 0, ...extra });
}
type Pair = readonly [from: number, to: number];

/** Something that stands on the ground, however uneven that is: it goes down as far as it has to. */
function stand(is: Thing, x: number, z: number, wide: number, deep: number, tall: number, extra: Extra = {}): void {
  const [left, right, back, front] = [x - wide / 2, x + wide / 2, z - deep / 2, z + deep / 2];
  const corners = [groundHeight(left, back), groundHeight(right, back), groundHeight(left, front), groundHeight(right, front)];
  box(is, [left, right], [back, front], [Math.min(...corners) - 0.15, groundHeight(x, z) + tall], extra);
}

/** A slope from one height to another, from the back to the front or from the left to the right. */
function slope(is: Thing, [left, right]: Pair, [back, front]: Pair, bottom: number, from: number, to: number, isAcross = false, extra: Extra = {}): void {
  const rise = (to - from) / (isAcross ? right - left : front - back);
  box(is, [left, right], [back, front], [bottom, from], { ...(isAcross ? { riseX: rise } : { riseZ: rise }), ...extra });
}

/** A hole in a wall: where it begins and ends along the wall, and how high it is over the lower edge. */
interface Hole {
  from: number;
  to: number;
  low: number;
  high: number;
}

/** A wall with doors and windows, put together from the pieces around them. */
function wall(is: Thing, along: "x" | "z", at: Pair, [from, to]: Pair, [bottom, top]: Pair, holes: readonly Hole[] = [], extra: Extra = {}): void {
  const piece = (start: number, end: number, low: number, high: number) => {
    if (end - start < 0.01 || high - low < 0.01) return;
    if (along === "x") box(is, [start, end], at, [low, high], extra);
    else box(is, at, [start, end], [low, high], extra);
  };
  let reached = from;
  for (const hole of [...holes].sort((a, b) => a.from - b.from)) {
    piece(reached, hole.from, bottom, top);
    piece(hole.from, hole.to, bottom, bottom + hole.low);
    piece(hole.from, hole.to, bottom + hole.high, top);
    reached = hole.to;
  }
  piece(reached, to, bottom, top);
}

// The edge of the field -----------------------------------------------------------------------------------

/** One cannot get over it, however high one jumps. Only its lower part is drawn. */
const SKY = 60;
for (const [x, z] of [
  [[FIELD.left, FIELD.left + 1], [FIELD.back, FIELD.front]],
  [[FIELD.right - 1, FIELD.right], [FIELD.back, FIELD.front]],
  [[FIELD.left, FIELD.right], [FIELD.back, FIELD.back + 1]],
  [[FIELD.left, FIELD.right], [FIELD.front - 1, FIELD.front]],
] as const) {
  box("net", x, z, [-8, SKY]);
}

// The jump itself -----------------------------------------------------------------------------------------

const PLATFORM = TRACK[0][1];
// The tower at the top, and the stairs up to it. Behind it one has to go around its house.
box("concrete", [-4, 4], [-56, -47], [19.4, PLATFORM]);
box("concrete", [-4, 6.4], [-59, -56], [19.4, PLATFORM]);
slope("stairs", [4, 6.4], [-56, -46.4], 19.4, PLATFORM, groundHeight(5.2, -46.2));
slope("rail", [6.4, 6.55], [-56, -46.4], 19.4, PLATFORM + 1, groundHeight(5.2, -46.2) + 1);
box("rail", [6.4, 6.55], [-59, -56], [PLATFORM, PLATFORM + 1]);
box("rail", [-4, 6.55], [-59.15, -59], [19.4, PLATFORM + 1]);
box("rail", [-4.15, -4], [-59.15, -47], [19.4, PLATFORM + 1]);
box("rail", [3.85, 4], [-54, -47], [PLATFORM, PLATFORM + 1]);
for (const [from, to] of [[-4, -TRACK_HALF], [TRACK_HALF, 4]] as const) box("rail", [from, to], [-47.15, -47], [PLATFORM, PLATFORM + 1]);
box("wood", [-4, -1.4], [-58.9, -54.5], [PLATFORM, PLATFORM + 2.6], { tint: 1 });

for (let i = 1; i < TRACK.length; i++) {
  const [[back, high], [front, low]] = [TRACK[i - 1], TRACK[i]];
  const rise = (low - high) / (front - back);
  box("ice", [-TRACK_HALF, TRACK_HALF], [back, front], [0, high], { riseZ: rise, thick: 0.6 });
  for (const x of [-TRACK_HALF - 0.2, TRACK_HALF]) box("boards", [x, x + 0.2], [back, front], [0, high + 0.65], { riseZ: rise, thick: 1.25, tint: 1 });
}
for (const z of [-42, -35, -28]) {
  for (const x of [-2.3, 2.3]) box("concrete", [x - 0.4, x + 0.4], [z - 0.4, z + 0.4], [groundHeight(x, z) - 0.6, heightOn(TRACK, z) - 0.5]);
}
// Below the edge it is closed, so that one has to look around the corner.
slope("concrete", [-4.2, 4.2], [-18, TABLE.z], 9, heightOn(TRACK, -18) - 0.6, TABLE.y - 0.6);

/** The boards along the slope one lands on, with a gate on each side. */
const GATES = { west: [4, 7], east: [0.5, 3.5] } as const;
for (const [side, gate] of [[-1, GATES.west], [1, GATES.east]] as const) {
  const x = side * LANDING_HALF;
  for (let z = -11; z < 14; z += 1) {
    if (z >= Math.floor(gate[0]) && z < gate[1]) continue;
    const [far, near] = [groundHeight(x, z), groundHeight(x, z + 1)];
    slope("boards", [x - 0.1, x + 0.1], [z, z + 1], Math.min(far, near) - 0.8, far + 1, near + 1, false, { tint: 2 });
  }
}

// On the balcony of the coaches one sees the whole slope. A bridge leads there from the forest.
box("planks", [-17, -11], [-17, -11], [12.7, 13]);
box("planks", [-15.2, -12.8], [-23.5, -17], [12.7, 13]);
for (const [x, z] of [[-16.7, -16.7], [-11.3, -16.7], [-16.7, -11.3], [-11.3, -11.3]]) stand("wood", x, z, 0.35, 0.35, 12.7 - groundHeight(x, z));
wall("boards", "x", [-11.15, -11], [-17, -11], [13, 14], [], { tint: 3 });
wall("boards", "z", [-11.15, -11], [-17, -11.15], [13, 14], [], { tint: 3 });
wall("boards", "z", [-17, -16.85], [-17, -11.15], [13, 14], [], { tint: 3 });

// The forest and the lift in the west ---------------------------------------------------------------------

/** The lift runs along this line, and the chairs go up on one side of it and down on the other. */
export const LIFT_LINE = { x: -31, back: -54, front: 13, half: 1.3 } as const;
/** How high the rope is over the ground at the pylons. */
export const ROPE = 7.1;
export const PYLONS = [-38, -21, -4] as const;
for (const z of PYLONS) stand("pylon", LIFT_LINE.x, z, 0.8, 0.8, ROPE, { round: true });

// The garage of the snow groomer in its clearing.
stand("wood", -23.5, -23, 6, 4.6, 3.4, { tint: 2 });
stand("crate", -19.2, -23.6, 1.3, 1.3, 1.25);
stand("crate", -19.2, -22.2, 1.1, 1.1, 1.05, { tint: 1 });
stand("log", -26, -17.6, 4.4, 0.7, 0.75);
stand("log", -36.5, -24, 0.7, 4.2, 0.75);
stand("log", -15.5, -5.2, 4.2, 0.7, 0.8);

// Two flights of stairs down to the station, beside the way along the stream.
slope("stairs", [-34, -31.8], [-2, 6.6], -1, groundHeight(-33, -2.2), 0.02);
slope("stairs", [-20, -17.6], [-1.4, 6.6], -1, groundHeight(-18.8, -1.6), 0.02);

// The lower station: a roof on four pillars, the house of the man who runs the lift, and a platform.
box("deck", [-36.5, -26.5], [9, 17], [-0.4, 0.25]);
for (const [x, z] of [[-36, 9.5], [-27, 9.5], [-36, 16.5], [-27, 16.5]]) box("metal", [x - 0.25, x + 0.25], [z - 0.25, z + 0.25], [0, 4.4]);
box("roof", [-37.2, -25.8], [8.2, 17.8], [4.4, 4.75]);
box("wood", [-36.5, -33.6], [12.6, 16], [0.25, 2.85], { tint: 1 });
box("metal", [-31.5, -30.5], [12.5, 13.5], [0.25, 4.4]);

stand("booth", -19.2, 9.2, 3, 2.2, 2.6);
stand("container", -20.8, 20.6, 6, 2.4, 2.6, { tint: 1 });
stand("crate", -24.6, 12.4, 1.3, 1.3, 1.3);
stand("crate", -23.3, 12.2, 1.1, 1.1, 1.1, { tint: 1 });
stand("crate", -24.5, 12.4, 1, 1, 2.3, { tint: 1 });
stand("drift", -22, 16.8, 2.6, 2.6, 1.25, { round: true });
stand("snowman", -29, 20.4, 1.1, 1.1, 1.8, { round: true });
stand("drift", -39.4, 19.6, 3, 3, 1.35, { round: true });
stand("crate", -40, 11.4, 1.4, 1.4, 1.4);
stand("booth", -15.6, 17.4, 2.2, 2.2, 2.5, { tint: 1 });

// The slope and the outrun in the middle -------------------------------------------------------------------

stand("groomer", -5, -0.6, 3, 5, 2.5);
stand("drift", 5.6, 6.6, 2.6, 2.6, 1.3, { round: true });
stand("drift", -6.6, 11.6, 2.4, 2.4, 1.2, { round: true });
stand("crate", 9.6, 17.4, 1.3, 1.3, 1.3);
stand("crate", 10.9, 17.2, 1.1, 1.1, 1.05, { tint: 1 });

// The outrun goes on over the tunnel.
box("deck", [-TUNNEL_HALF, TUNNEL_HALF], [ROAD.back - 1, ROAD.front + 1], [0, 0], { thick: 0.9, tint: 1 });
// Three places for the winners.
box("podium", [-0.9, 0.9], [35, 36.6], [0, 1.15]);
box("podium", [-2.7, -0.9], [35, 36.6], [0, 0.8], { tint: 1 });
box("podium", [0.9, 2.7], [35, 36.6], [0, 0.55], { tint: 2 });
stand("drift", -8.6, 38, 2.6, 2.6, 1.3, { round: true });
stand("drift", 8.8, 33.4, 2.6, 2.6, 1.3, { round: true });
stand("crate", -9.6, 20.4, 1.4, 1.4, 1.35);
stand("van", 9.2, 40.6, 2.3, 5, 2.4, { tint: 1 });
for (const x of [-5.4, 5.4]) stand("pylon", x, 42, 1, 1, 4.6, { round: true, tint: 1 });

/** Boards around the outrun. */
const RING = 1;
for (const x of [-TUNNEL_HALF - 0.1, TUNNEL_HALF - 0.1]) {
  const isWest = x < 0;
  wall("boards", "z", [x, x + 0.2], [14, ROAD.back - 1], [-0.2, RING], [isWest ? { from: 18.5, to: 21, low: 0, high: 9 } : { from: 17.6, to: 20.4, low: 0, high: 9 }], { tint: 2 });
  wall("boards", "z", [x, x + 0.2], [ROAD.back - 1, ROAD.front + 1], [0, RING], [], { tint: 3 });
  wall("boards", "z", [x, x + 0.2], [ROAD.front + 1, 45], [-0.2, RING], [{ from: 31.2, to: 33.4, low: 0, high: 9 }], { tint: 2 });
}
wall("boards", "x", [44.9, 45.1], [-14.1, 14.1], [-0.2, RING], [{ from: -9.5, to: -6.5, low: 0, high: 9 }, { from: -2, to: 2, low: 0, high: 9 }, { from: 6.5, to: 9.5, low: 0, high: 9 }], { tint: 3 });

// The road in the tunnel and on both sides of it -----------------------------------------------------------

const [WALL_BACK, WALL_FRONT]: [Pair, Pair] = [[ROAD.back - 1, ROAD.back], [ROAD.front, ROAD.front + 1]];
box("concrete", [-42, 42], WALL_BACK, [ROAD.level - 0.4, 0]);
box("concrete", [-42, 42], WALL_FRONT, [ROAD.level - 0.4, 0]);

/** Stairs out of the road, along its walls: where they begin below, where they end above, and on which side. */
const WAYS_OUT = [
  { from: -17, to: -24.5, isBack: true },
  { from: -20.5, to: -28, isBack: false },
  { from: 17, to: 24.5, isBack: true },
  { from: 20.5, to: 28, isBack: false },
] as const;
const LANDING_WIDE = 2.2;
for (const { from, to, isBack } of WAYS_OUT) {
  const z: Pair = isBack ? [ROAD.back, ROAD.back + 2] : [ROAD.front - 2, ROAD.front];
  const [left, right] = [Math.min(from, to), Math.max(from, to)];
  slope("stairs", [left, right], z, ROAD.level - 0.2, from < to ? ROAD.level : 0, from < to ? 0 : ROAD.level, true);
  const landing: Pair = from < to ? [to, to + LANDING_WIDE] : [to - LANDING_WIDE, to];
  box("concrete", landing, z, [ROAD.level - 0.2, 0]);
  const edge = isBack ? ROAD.back + 2 : ROAD.front - 2;
  box("rail", landing, [edge, edge + 0.12], [0, 1]);
  const side = from < to ? to + LANDING_WIDE : to - LANDING_WIDE - 0.12;
  box("rail", [side, side + 0.12], z, [0, 1]);
}

/** The bridges for people on foot over the road, which has walls on both sides. */
export const BRIDGES = [-32.5, 32.5] as const;
const BRIDGE_HALF = 1.5;
for (const x of BRIDGES) {
  box("planks", [x - BRIDGE_HALF, x + BRIDGE_HALF], [ROAD.back, ROAD.front], [0, 0], { thick: 0.3 });
  for (const side of [x - BRIDGE_HALF - 0.12, x + BRIDGE_HALF]) box("rail", [side, side + 0.12], [ROAD.back - 1, ROAD.front + 1], [-0.3, 1.05]);
}
for (const [isBack, at] of [[true, [ROAD.back - 0.3, ROAD.back]], [false, [ROAD.front, ROAD.front + 0.3]]] as const) {
  const gaps = [
    ...WAYS_OUT.filter((way) => way.isBack === isBack).map(({ from, to }) => (from < to ? [to, to + LANDING_WIDE] : [to - LANDING_WIDE, to])),
    ...BRIDGES.map((x) => [x - BRIDGE_HALF, x + BRIDGE_HALF]),
  ];
  for (const [from, to] of [[-41, -TUNNEL_HALF], [TUNNEL_HALF, 41]] as const) {
    const holes = gaps.filter(([start]) => start > from && start < to).map(([start, end]) => ({ from: start, to: end, low: 0, high: 9 }));
    wall("concrete", "x", at, [from, to], [0, 1], holes, { tint: 1 });
  }
}
for (const x of [-8, 0, 8]) box("concrete", [x - 0.4, x + 0.4], [26.6, 27.4], [ROAD.level - 0.2, -0.8]);
box("van", [2.6, 7.4], [24.5, 26.6], [ROAD.level, ROAD.level + 2.3]);
box("car", [-6.6, -2.6], [27.9, 29.7], [ROAD.level, ROAD.level + 1.45], { tint: 1 });
box("crate", [-12.6, -11.3], [24.4, 25.7], [ROAD.level, ROAD.level + 1.3]);
box("crate", [11.4, 12.8], [28.2, 29.6], [ROAD.level, ROAD.level + 1.35], { tint: 1 });

// The tower of the judges in the east, half in the hill ----------------------------------------------------

/** Its three floors. From the highest one the judges look at the slope. */
export const FLOORS = [3.05, 6.8, 10.5, 13.3] as const;
{
  const [left, right, back, front] = [13, 20, -5, 2];
  const thick = 0.3;
  const [ground, first, second, roof] = FLOORS;
  const door = (from: number, to: number) => ({ from, to, low: 0, high: 2.35 });
  const pane = (from: number, to: number) => ({ from, to, low: 1.05, high: 2.35 });
  box("concrete", [left, right], [back, front], [2, ground]);
  // In front of the back door, where the hill was cut away.
  box("concrete", [left - 0.5, right + 0.5], [back - 1, back], [2, first]);
  const floors: [Pair, Hole[], Hole[], Hole[], Hole[]][] = [
    [[ground, first], [], [door(15.6, 17.8)], [], [pane(-2.4, 0.4)]],
    [[first, second], [door(15.4, 17.6)], [pane(14.2, 15.8), pane(16.8, 18.6)], [pane(-3.4, -1.6), pane(-0.8, 1)], [pane(-3.4, -1.2)]],
    [[second, roof], [pane(14.4, 18.6)], [pane(13.8, 16.2), pane(16.8, 19.2)], [pane(-4.4, -2.1), pane(-1.5, 1.2)], [pane(-4.4, -2.1), pane(-1.5, 1.2)]],
  ];
  for (const [height, north, south, west, east] of floors) {
    wall("plaster", "x", [back, back + thick], [left, right], height, north);
    wall("plaster", "x", [front - thick, front], [left, right], height, south);
    wall("plaster", "z", [left, left + thick], [back + thick, front - thick], height, west);
    wall("plaster", "z", [right - thick, right], [back + thick, front - thick], height, east);
  }
  // The stairs go up on one side to the first floor and on the other side to the second.
  const [inLeft, inRight, inBack, inFront] = [left + thick, right - thick, back + thick, front - thick];
  slope("stairs", [inRight - 1.9, inRight], [inBack + 0.9, inFront - 0.9], ground, first, ground);
  slope("stairs", [inLeft, inLeft + 1.9], [inBack + 0.9, inFront - 0.9], first, second, first);
  const slab: Extra = { thick: 0.25 };
  box("planks", [inLeft, inRight - 1.9], [inBack, inFront], [0, first], slab);
  box("planks", [inRight - 1.9, inRight], [inBack, inBack + 0.9], [0, first], slab);
  box("planks", [inLeft + 1.9, inRight], [inBack, inFront], [0, second], slab);
  box("planks", [inLeft, inLeft + 1.9], [inBack, inBack + 0.9], [0, second], slab);
  box("roof", [left - 0.6, right + 0.6], [back - 0.6, front + 0.6], [roof, roof + 0.35], { tint: 1 });
}

// Stairs from the hill to the terrace, and from the terrace to the valley.
slope("stairs", [29.6, 32.4], [-10.6, -1.4], 2, groundHeight(31, -10.8), 3.02);
slope("stairs", [23, 26], [15.4, 20.6], -0.5, 3.02, 0.02);
slope("stairs", [36.6, 39.2], [15.4, 20.6], -0.5, 3.02, 0.02);

stand("container", 25, -0.6, 6, 2.4, 2.6);
stand("container", 35.6, 1.6, 2.4, 6, 2.6, { tint: 2 });
stand("van", 33, 9.4, 2.4, 6.2, 2.8);
stand("crate", 21.6, 8, 1.4, 1.4, 1.35);
stand("crate", 21.7, 9.5, 1.2, 1.2, 1.15, { tint: 1 });
stand("crate", 27.6, 6.4, 1.3, 1.3, 1.3);
stand("crate", 27.6, 6.4, 1, 1, 2.3, { tint: 1 });
stand("drift", 28.6, 12.6, 2.8, 2.8, 1.3, { round: true });
stand("booth", 15.6, 11.6, 3, 2.4, 2.5, { tint: 2 });
stand("snowman", 38.6, 8.4, 1.1, 1.1, 1.8, { round: true });
wall("boards", "z", [11.9, 12.1], [4.4, 15.6], [2.4, 4], [], { tint: 3 });

// The way down in the east ---------------------------------------------------------------------------------

stand("wood", 28.4, -32, 6, 4.6, 3.3);
stand("booth", 15.8, -25, 3.4, 3, 2.7, { tint: 1 });
stand("crate", 23.8, -28.4, 1.3, 1.3, 1.3);
stand("crate", 35.4, -27.6, 1.4, 1.4, 1.4, { tint: 1 });
stand("drift", 20.5, -15.5, 3, 3, 1.4, { round: true });
stand("drift", 34.6, -16.4, 3, 3, 1.4, { round: true });
stand("log", 25.6, -19.4, 4.4, 0.7, 0.8);
stand("drift", 12, -36.6, 2.8, 2.8, 1.35, { round: true });

// The top, where the attackers begin -----------------------------------------------------------------------

box("deck", [-36.5, -26.5], [-59.5, -50], [19.6, 20.2]);
for (const [x, z] of [[-36, -59], [-27, -59], [-36, -50.5], [-27, -50.5]]) box("metal", [x - 0.25, x + 0.25], [z - 0.25, z + 0.25], [20, 24.4]);
box("roof", [-37.2, -25.8], [-60, -49.4], [24.4, 24.75]);
box("metal", [-31.5, -30.5], [-54.5, -53.5], [20.2, 24.4]);
stand("wood", 17, -57.4, 6.4, 5, 3.4, { tint: 1 });
stand("crate", 11.6, -49.6, 1.3, 1.3, 1.3);
stand("drift", -11, -47.4, 2.8, 2.8, 1.3, { round: true });
stand("drift", 26.4, -48.6, 3, 3, 1.35, { round: true });
stand("snowman", -22.4, -49, 1.1, 1.1, 1.8, { round: true });

// The valley, where the defenders begin ---------------------------------------------------------------------

const STEPS = 5;
for (const side of [-1, 1]) {
  for (let step = 0; step < STEPS; step++) {
    const [near, far] = [15.4 + step * 2.2, 15.4 + (step + 1) * 2.2];
    box("stand", side < 0 ? [-far, -near] : [near, far], [33.4, 43.4], [-0.2, (step + 1) * 0.48], { tint: step });
  }
  const back = 15.4 + STEPS * 2.2;
  box("boards", side < 0 ? [-back - 0.2, -back] : [back, back + 0.2], [33.4, 43.4], [-0.2, STEPS * 0.48 + 1], { tint: 1 });
}
stand("bus", -10.4, 55.2, 11, 2.6, 3);
stand("car", 6.4, 55.4, 1.9, 4.2, 1.5);
stand("car", 11.6, 55, 1.9, 4.2, 1.5, { tint: 2 });
stand("wood", 26, 53.4, 11, 6, 4.2, { tint: 1 });
stand("booth", -24, 50.4, 3, 2.4, 2.5);
stand("crate", -31, 41.4, 1.3, 1.3, 1.3);
stand("drift", 31.6, 41, 2.8, 2.8, 1.35, { round: true });
stand("drift", -36.4, 34.6, 2.8, 2.8, 1.35, { round: true });
stand("container", 38.6, 38.4, 2.4, 6, 2.6, { tint: 1 });

// Banners -------------------------------------------------------------------------------------------------

/**
 * Along the upper edge of both sites hangs a row of big banners. Without them one could look down on
 * everybody there from the hill, so now the attackers have to come through one of the gaps.
 */
const ROWS_OF_BANNERS: readonly { z: number; pieces: readonly Pair[] }[] = [
  { z: -5.5, pieces: [[20.6, 23.6], [23.6, 26.6], [26.6, 29.5], [32.5, 35.8], [35.8, 39]] },
  { z: 1.1, pieces: [[-39.2, -36.6], [-36.6, -34.1], [-31.7, -28.8], [-28.8, -25.9], [-25.9, -23], [-23, -20.1], [-17.5, -14.6], [-14.6, -11.7]] },
];
ROWS_OF_BANNERS.forEach(({ z, pieces }, row) => {
  pieces.forEach(([from, to], i) => stand("banner", (from + to) / 2, z, to - from, 0.16, 3.1, { tint: (i + row * 3) % 6 }));
});

// Trees ---------------------------------------------------------------------------------------------------

/** Where no tree grows, because people walk there or because one has to see something. */
const OPEN: readonly { left: number; right: number; back: number; front: number }[] = [
  { left: -12, right: 12, back: -63, front: 59 },
  { left: -34.5, right: -27.5, back: -63, front: 59 },
  { left: -44, right: -39, back: -10, front: 8 },
  { left: -30, right: -16, back: -28, front: -15 },
  { left: -18, right: -10, back: -25, front: -9 },
  { left: -21, right: -16, back: -9, front: 8 },
  { left: -35, right: -31, back: -5, front: 8 },
  { left: 13, right: 21, back: -14, front: 3 },
  { left: 28, right: 34, back: -17, front: 3 },
  { left: 38, right: 45, back: -16, front: 3 },
  { left: 18, right: 23, back: -47, front: -8 },
];
const inside = (x: number, z: number, room = 0) =>
  OPEN.some(({ left, right, back, front }) => x > left - room && x < right + room && z > back - room && z < front + room);
/** Every tree has a square of its own, so that there is always a way between two of them. */
const SQUARE = 3.6;
for (let row = 0; row * SQUARE < 46; row++) {
  for (let column = 0; column * SQUARE < FIELD.right - FIELD.left - 4; column++) {
    const x = FIELD.left + 2.6 + (column + 0.2 + chance(column, row, 51) * 0.55) * SQUARE;
    const z = -45 + (row + 0.2 + chance(column, row, 52) * 0.55) * SQUARE;
    const isDense = x < 0;
    if (z > 0 || inside(x, z) || isInStream(x, z) || chance(column, row, 53) > (isDense ? 0.74 : 0.42)) continue;
    if (found.some(({ left, right, back, front }) => x > left - 1.4 && x < right + 1.4 && z > back - 1.4 && z < front + 1.4 && right - left < 40)) continue;
    stand("tree", x, z, 0.62, 0.62, 5.5 + chance(column, row, 54) * 3.5, { round: true, tint: Math.floor(chance(column, row, 55) * 4) });
  }
}

export const SOLIDS: readonly Solid[] = found;

/** How high the top of a solid is over a place, which may lie beside it. */
export function topAt({ left, right, back, front, top, riseX, riseZ }: Solid, x: number, z: number): number {
  return top + riseX * (Math.min(right, Math.max(left, x)) - left) + riseZ * (Math.min(front, Math.max(back, z)) - back);
}

/** The same for its lower side. */
export function bottomAt(solid: Solid, x: number, z: number): number {
  return solid.thick > 0 ? topAt(solid, x, z) - solid.thick : solid.bottom;
}

const CELL = 4;
const COLUMNS = Math.ceil((FIELD.right - FIELD.left) / CELL);
const ROWS = Math.ceil((FIELD.front - FIELD.back) / CELL);
/** So far around a square everything counts that could touch somebody who stands there. */
const AROUND = 1.2;
const cells: Solid[][] = Array.from({ length: COLUMNS * ROWS }, () => []);
for (const solid of found) {
  const columnOf = (x: number) => Math.min(COLUMNS - 1, Math.max(0, Math.floor((x - FIELD.left) / CELL)));
  const rowOf = (z: number) => Math.min(ROWS - 1, Math.max(0, Math.floor((z - FIELD.back) / CELL)));
  for (let row = rowOf(solid.back - AROUND); row <= rowOf(solid.front + AROUND); row++) {
    for (let column = columnOf(solid.left - AROUND); column <= columnOf(solid.right + AROUND); column++) cells[row * COLUMNS + column].push(solid);
  }
}

/** Everything close enough to a place to be in the way there. */
export function solidsNear(x: number, z: number): readonly Solid[] {
  const column = Math.min(COLUMNS - 1, Math.max(0, Math.floor((x - FIELD.left) / CELL)));
  const row = Math.min(ROWS - 1, Math.max(0, Math.floor((z - FIELD.back) / CELL)));
  return cells[row * COLUMNS + column];
}
