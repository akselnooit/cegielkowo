/**
 * Moving over the ski jump: running, crouching, jumping, and the ride down the track with a jump at its end.
 * The device moves its own figure with these rules, the server moves the robots with them, and it checks with
 * the same rules whether somebody can really be where their device says. Falling never hurts.
 */

import { LANDING_HALF, TABLE, TRACK, TRACK_HALF, groundHeight, groundSlope, jumpLength } from "@/lib/malinka-ground";
import { bottomAt, solidsNear, topAt, type Solid, type Thing } from "@/lib/malinka-solids";

/** Metres a second for somebody with empty hands. */
export const RUN_SPEED = 5.6;
/** How much of it is left while one is careful, and nobody hears the steps, and while one crouches. */
export const QUIETLY = 0.52;
export const CROUCHING = 0.42;
/** Half of the width of a figure. */
export const HALF = 0.34;
/** How tall a figure is and where its eyes are, upright and crouched. */
export const TALL = { upright: 1.78, crouched: 1.24 } as const;
export const EYES = { upright: 1.6, crouched: 1.06 } as const;

/** So high one steps up without jumping, on the ground and in the air. */
const STEP = { standing: 0.5, flying: 0.42 };
const GRAVITY = 20;
/** Enough for a box as high as a table, and over all the boards. */
const JUMP = 6.3;
const FASTEST_FALL = 30;
/** Ground that rises more than this for every metre cannot be climbed; one slides down again. */
const STEEP = 1.05;

/** How soon one gets faster, and how soon one stops. On ice there is not much of either. */
const GRIP = { snow: { push: 7, brake: 6 }, ice: { push: 0.5, brake: 0.05 } };
/** Below this speed the brake works as if one were that fast, so that one really stops. */
const SLOWEST_BRAKE = 2;
/** In the air one can only correct a little. */
const AIR = { push: 9, most: 1.1 };

/** The ice pulls down the track, and the air holds against it, less against somebody who crouches as ski jumpers do. */
const SLIDE = { pull: 12.5, upright: 0.0115, crouched: 0.0035 };
/** The jump at the edge, and how much weaker the fall is for somebody who lies on the air, or who just falls. */
const FLIGHT = { jump: 3.1, soaring: 8.4, falling: 11.5, least: 7 };

const TINY = 0.0001;
const LONGEST_STEP = 0.12;

/** A figure that moves. */
export interface Runner {
  /** The middle of the figure and its feet. */
  x: number;
  y: number;
  z: number;
  /** Metres a second. */
  speedX: number;
  speedY: number;
  speedZ: number;
  stands: boolean;
  /** From 0 for upright to 1 for crouched. */
  crouch: number;
  /** What is below the feet, or was the last time. */
  floor: Thing | "snow";
  /** On the way through the air after the edge of the track. */
  flies: boolean;
}

/** What somebody wants to do. Ahead and to the right are 1. */
export interface Wish {
  ahead: number;
  right: number;
  /** Where the eyes look, as everywhere: 0 is along z. */
  turn: number;
  /** The highest speed with what is in the hands. */
  pace: number;
  jumps: boolean;
  crouches: boolean;
  quiet: boolean;
}

/** What has just happened, for sounds and for the judges. */
export type Moment = { type: "jumped" } | { type: "tookOff" } | { type: "landed"; hard: number; metres: number | null };

export function runnerAt(x: number, y: number, z: number): Runner {
  return { x, y, z, speedX: 0, speedY: 0, speedZ: 0, stands: true, crouch: 0, floor: "snow", flies: false };
}

export function tallness(crouch: number): number {
  return TALL.upright + (TALL.crouched - TALL.upright) * crouch;
}
export function eyeHeight(crouch: number): number {
  return EYES.upright + (EYES.crouched - EYES.upright) * crouch;
}

/** The place of a solid that is closest to somebody, seen from above. */
function closest(solid: Solid, x: number, z: number): { x: number; z: number; gap: number } {
  const { left, right, back, front } = solid;
  if (solid.round) {
    const [midX, midZ, radius] = [(left + right) / 2, (back + front) / 2, (right - left) / 2];
    const away = Math.hypot(x - midX, z - midZ);
    if (away <= radius) return { x, z, gap: 0 };
    return { x: midX + ((x - midX) / away) * radius, z: midZ + ((z - midZ) / away) * radius, gap: away - radius };
  }
  const [nearX, nearZ] = [Math.min(right, Math.max(left, x)), Math.min(front, Math.max(back, z))];
  return { x: nearX, z: nearZ, gap: Math.hypot(x - nearX, z - nearZ) };
}

/** What one stands on at a place: the highest thing that is not higher than `reach`. */
export function floorAt(x: number, z: number, reach: number): { y: number; solid: Solid | null } {
  let best: { y: number; solid: Solid | null } = { y: groundHeight(x, z), solid: null };
  for (const solid of solidsNear(x, z)) {
    const near = closest(solid, x, z);
    // The edge of something carries as well, as long as it is not only under the toes.
    if (near.gap > HALF * 0.55) continue;
    const top = topAt(solid, near.x, near.z);
    if (top <= reach && top > best.y) best = { y: top, solid };
  }
  return best;
}

/** Whether a figure has room at a place. `slack` lets it be a little inside of something. */
export function hasRoom(x: number, y: number, z: number, tall: number, slack = 0): boolean {
  for (const solid of solidsNear(x, z)) {
    const near = closest(solid, x, z);
    if (near.gap >= HALF - slack) continue;
    if (topAt(solid, near.x, near.z) > y + STEP.standing + TINY && bottomAt(solid, near.x, near.z) < y + tall - TINY) return false;
  }
  return true;
}

/** Whether somebody can go from a place to one right beside it without jumping: neither a wall nor a cliff is there. */
export function canStep(from: { x: number; y: number; z: number }, x: number, z: number, deepest: number): number | null {
  const far = Math.hypot(x - from.x, z - from.z);
  const floor = floorAt(x, z, from.y + STEP.standing);
  if (floor.y < from.y - deepest || !hasRoom(x, floor.y, z, TALL.upright)) return null;
  if (!floor.solid && floor.y - from.y > far * STEEP) return null;
  return floor.y;
}

/** Pushes a figure out of everything it has run into, and takes away the speed it had in that direction. */
function pushedOut(runner: Runner, tall: number): void {
  const step = runner.stands ? STEP.standing : STEP.flying;
  for (let round = 0; round < 3; round++) {
    let isFree = true;
    for (const solid of solidsNear(runner.x, runner.z)) {
      const near = closest(solid, runner.x, runner.z);
      if (near.gap >= HALF - TINY) continue;
      const [top, bottom] = [topAt(solid, near.x, near.z), bottomAt(solid, near.x, near.z)];
      if (top <= runner.y + step || bottom >= runner.y + tall) continue;
      isFree = false;
      let [awayX, awayZ] = [runner.x - near.x, runner.z - near.z];
      if (near.gap > TINY) {
        awayX /= near.gap;
        awayZ /= near.gap;
        runner.x = near.x + awayX * HALF;
        runner.z = near.z + awayZ * HALF;
      } else {
        // Inside of it: out through the closest side.
        const { left, right, back, front } = solid;
        const ways = [runner.x - left, right - runner.x, runner.z - back, front - runner.z];
        const shortest = ways.indexOf(Math.min(...ways));
        [awayX, awayZ] = [[-1, 0], [1, 0], [0, -1], [0, 1]][shortest];
        runner.x += awayX * (ways[shortest] + HALF);
        runner.z += awayZ * (ways[shortest] + HALF);
      }
      const into = runner.speedX * awayX + runner.speedZ * awayZ;
      if (into < 0) {
        runner.speedX -= into * awayX;
        runner.speedZ -= into * awayZ;
      }
    }
    if (isFree) return;
  }
}

/** The lowest thing over the head of somebody. */
function ceilingAt(x: number, y: number, z: number, tall: number): number {
  let lowest = Infinity;
  for (const solid of solidsNear(x, z)) {
    const near = closest(solid, x, z);
    if (near.gap >= HALF - 0.02) continue;
    const bottom = bottomAt(solid, near.x, near.z);
    if (bottom >= y + tall * 0.75 && bottom < lowest) lowest = bottom;
  }
  return lowest;
}

/** Gets faster in one direction, up to a speed. */
function pushed(runner: Runner, wayX: number, wayZ: number, goal: number, push: number, most: number): void {
  const missing = Math.min(goal, most) - (runner.speedX * wayX + runner.speedZ * wayZ);
  if (missing <= 0) return;
  const gain = Math.min(missing, push);
  runner.speedX += wayX * gain;
  runner.speedZ += wayZ * gain;
}

function isOnTrack({ x, z }: Runner): boolean {
  return Math.abs(x) <= TRACK_HALF + 0.2 && z >= TRACK[0][0] - 0.2 && z <= TABLE.z + 0.6;
}

/** One small step in time. It changes the figure and tells what has happened to it. */
export function run(runner: Runner, wish: Wish, dt: number): Moment[] {
  const moments: Moment[] = [];
  const goal = wish.crouches ? 1 : 0;
  if (goal > runner.crouch) runner.crouch = Math.min(1, runner.crouch + dt * 7);
  else if (goal < runner.crouch) {
    const next = Math.max(0, runner.crouch - dt * 6);
    // Under a low roof one stays down.
    if (ceilingAt(runner.x, runner.y, runner.z, tallness(runner.crouch)) >= runner.y + tallness(next)) runner.crouch = next;
  }
  const tall = tallness(runner.crouch);

  const push = Math.min(1, Math.hypot(wish.ahead, wish.right));
  const [sin, cos] = [Math.sin(wish.turn), Math.cos(wish.turn)];
  // Whoever looks along z has the right hand on the side of -x.
  let [wayX, wayZ] = [sin * wish.ahead - cos * wish.right, cos * wish.ahead + sin * wish.right];
  const long = Math.hypot(wayX, wayZ);
  if (long > TINY) {
    wayX /= long;
    wayZ /= long;
  }
  const wanted = push * wish.pace * (1 + (CROUCHING - 1) * runner.crouch) * (wish.quiet && runner.crouch < 0.5 ? QUIETLY : 1);

  const isIcy = runner.stands && runner.floor === "ice";
  if (runner.stands) {
    const { push: grip, brake } = isIcy ? GRIP.ice : GRIP.snow;
    const speed = Math.hypot(runner.speedX, runner.speedZ);
    if (speed > 0) {
      const left = Math.max(0, speed - Math.max(speed, isIcy ? 0 : SLOWEST_BRAKE) * brake * dt) / speed;
      runner.speedX *= left;
      runner.speedZ *= left;
    }
    if (push > 0) pushed(runner, wayX, wayZ, wanted, grip * wish.pace * dt, Infinity);
    if (isIcy) {
      const slope = trackSlope(runner.z);
      runner.speedZ += (-slope / (1 + slope * slope)) * SLIDE.pull * dt;
      const drag = SLIDE.upright + (SLIDE.crouched - SLIDE.upright) * runner.crouch;
      runner.speedZ -= runner.speedZ * Math.abs(runner.speedZ) * drag * dt;
      // The grooves of the track hold whoever stands in it.
      runner.speedX -= runner.speedX * Math.min(1, dt * 2.5);
    }
  } else if (push > 0) {
    pushed(runner, wayX, wayZ, wanted, AIR.push * wish.pace * dt, AIR.most);
  }

  if (wish.jumps && runner.stands) {
    runner.stands = false;
    // On ice one cannot push off as hard, but the speed carries one far.
    runner.speedY = isIcy ? trackSlope(runner.z) * runner.speedZ + FLIGHT.jump : JUMP;
    runner.flies = isIcy && runner.speedZ > FLIGHT.least;
    moments.push({ type: "jumped" });
  }

  const before = runner.z;
  const way = Math.hypot(runner.speedX, runner.speedZ) * dt;
  const steps = Math.max(1, Math.ceil(way / LONGEST_STEP));
  for (let i = 0; i < steps; i++) {
    const [fromX, fromZ] = [runner.x, runner.z];
    runner.x += (runner.speedX * dt) / steps;
    runner.z += (runner.speedZ * dt) / steps;
    pushedOut(runner, tall);
    if (runner.stands) follow(runner, fromX, fromZ);
    else climb(runner, fromX, fromZ);
  }
  if (runner.flies && before <= TABLE.z && runner.z > TABLE.z) moments.push({ type: "tookOff" });

  if (runner.stands) return moments;
  const soars = wish.ahead > 0.3;
  const pull = runner.flies ? (runner.speedY > 0 || soars ? FLIGHT.soaring : FLIGHT.falling) : GRAVITY;
  runner.speedY = Math.max(-FASTEST_FALL, runner.speedY - pull * dt);
  const roof = runner.speedY > 0 ? ceilingAt(runner.x, runner.y, runner.z, tall) - tall : Infinity;
  const fallen = runner.y + runner.speedY * dt;
  if (fallen > roof) {
    runner.y = Math.max(runner.y, roof);
    runner.speedY = 0;
  } else {
    const floor = floorAt(runner.x, runner.z, runner.y + (runner.speedY <= 0 ? STEP.flying * 0.5 : 0));
    if (runner.speedY <= 0 && fallen <= floor.y) {
      moments.push({ type: "landed", hard: -runner.speedY, metres: runner.flies ? measured(runner, floor.solid) : null });
      runner.y = floor.y;
      runner.speedY = 0;
      runner.stands = true;
      runner.flies = false;
      runner.floor = floor.solid?.is ?? "snow";
    } else {
      runner.y = fallen;
    }
  }
  return moments;
}

/** How much the track rises for every metre to the front; it goes down, so it is less than 0. */
function trackSlope(z: number): number {
  for (let i = 1; i < TRACK.length; i++) {
    const [[back, high], [front, low]] = [TRACK[i - 1], TRACK[i]];
    if (z <= front || i === TRACK.length - 1) return (low - high) / (front - back);
  }
  return 0;
}

/** The length of a jump, or null when it did not end on the slope or in the outrun. */
function measured({ x, z }: Runner, solid: Solid | null): number | null {
  if (Math.abs(x) > LANDING_HALF || z <= TABLE.z + 1) return null;
  return solid && solid.is !== "deck" ? null : jumpLength(z);
}

/** Keeps somebody who stands on the ground there, or lets them fall when it ends. */
function follow(runner: Runner, fromX: number, fromZ: number): void {
  const floor = floorAt(runner.x, runner.z, runner.y + STEP.standing);
  const wasIcy = runner.floor === "ice";
  if (!floor.solid) {
    const rise = floor.y - runner.y;
    const far = Math.hypot(runner.x - fromX, runner.z - fromZ);
    const slope = groundSlope(runner.x, runner.z);
    if (rise > far * STEEP + TINY && Math.hypot(slope.x, slope.z) > STEEP) {
      // Too steep: along the bank it goes on, but not up.
      const long = Math.hypot(slope.x, slope.z);
      const [upX, upZ] = [slope.x / long, slope.z / long];
      const into = runner.speedX * upX + runner.speedZ * upZ;
      if (into > 0) {
        runner.speedX -= into * upX;
        runner.speedZ -= into * upZ;
      }
      const back = (runner.x - fromX) * upX + (runner.z - fromZ) * upZ;
      if (back > 0) {
        runner.x -= back * upX;
        runner.z -= back * upZ;
      }
      runner.y = Math.min(runner.y + far * STEEP, floorAt(runner.x, runner.z, runner.y + STEP.standing).y);
      return;
    }
  }
  // Downhill the feet stay on the ground, but whoever is fast on the track flies over its edge.
  const deepest = wasIcy && !isOnTrack(runner) ? 0.05 : STEP.standing;
  if (floor.y >= runner.y - deepest) {
    runner.y = floor.y;
    runner.floor = floor.solid?.is ?? "snow";
    return;
  }
  runner.stands = false;
  runner.speedY = wasIcy ? trackSlope(TABLE.z) * runner.speedZ : 0;
  runner.flies = wasIcy && runner.speedZ > FLIGHT.least;
}

/** In the air one gets onto something that is only a little higher, and not into the hill. */
function climb(runner: Runner, fromX: number, fromZ: number): void {
  const ground = groundHeight(runner.x, runner.z);
  if (ground > runner.y + STEP.flying) {
    runner.x = fromX;
    runner.z = fromZ;
    runner.speedX = runner.speedZ = 0;
    return;
  }
  const floor = floorAt(runner.x, runner.z, runner.y + STEP.flying);
  if (floor.y > runner.y && runner.speedY <= JUMP * 0.4) runner.y = floor.y;
}

/** Whether somebody can fly at a place: on the way from the edge of the track to the end of the slope. */
export function isInFlightPath(x: number, z: number): boolean {
  return Math.abs(x) <= LANDING_HALF + 2 && z >= TRACK[0][0] && z <= 34;
}
