/** Things that fly through the air, bounce and burst: a big snowball, a flash and a small blizzard. */

import type { Spot } from "@/lib/cave-grid";
import { THROWS, wayOf, type ThrowId } from "@/lib/malinka-arms";
import { facing, firstStruck, inBall, isClear } from "@/lib/malinka-sight";

export interface Flying {
  /** A number for this one, the same everywhere. */
  id: number;
  what: ThrowId;
  by: number;
  at: Spot;
  speed: Spot;
  /** Seconds since it was thrown. */
  age: number;
  rests: boolean;
}

/** Metres a second for a full throw and for one that only rolls around a corner. */
const THROWN = { hard: 17, soft: 8 };
const GRAVITY = 15;
/** What is left of the speed after it has hit something. */
const BOUNCE = 0.42;
const RADIUS = 0.1;
/** A blizzard begins when the ball lies still, or after so many seconds at the latest. */
const LATEST = 3.4;
export const THROW_STEP = 1 / 60;

/** `strength` is 0 for a soft throw and 1 for a hard one. */
export function thrown(id: number, what: ThrowId, by: number, eyes: Spot, turn: number, tilt: number, strength: number): Flying {
  // A throw goes a little higher than one looks, as everybody expects.
  const way = wayOf(turn, Math.min(1.5, tilt + 0.14 * (1 - Math.abs(tilt) / 1.6)));
  const pace = THROWN.soft + (THROWN.hard - THROWN.soft) * strength;
  // Out of the hand, unless something is in front of it.
  const hand = firstStruck(eyes, way, 0.45);
  const far = hand ? Math.max(0, hand.far - RADIUS) : 0.35;
  return {
    id,
    what,
    by,
    at: { x: eyes.x + way.x * far, y: eyes.y + way.y * far, z: eyes.z + way.z * far },
    speed: { x: way.x * pace, y: way.y * pace, z: way.z * pace },
    age: 0,
    rests: false,
  };
}

/** One small step of its flight. True when it has bounced off something. */
export function flown(ball: Flying, dt: number): boolean {
  ball.age += dt;
  if (ball.rests) return false;
  const { at, speed } = ball;
  speed.y -= GRAVITY * dt;
  const pace = Math.hypot(speed.x, speed.y, speed.z);
  if (pace < 1e-6) return false;
  const way = { x: speed.x / pace, y: speed.y / pace, z: speed.z / pace };
  const far = pace * dt;
  const struck = firstStruck(at, way, far + RADIUS);
  if (!struck) {
    at.x += way.x * far;
    at.y += way.y * far;
    at.z += way.z * far;
    return false;
  }
  const until = Math.max(0, struck.far - RADIUS);
  const touched = { x: at.x + way.x * struck.far, y: at.y + way.y * struck.far, z: at.z + way.z * struck.far };
  at.x += way.x * until;
  at.y += way.y * until;
  at.z += way.z * until;
  const wall = facing(struck, touched);
  const into = speed.x * wall.x + speed.y * wall.y + speed.z * wall.z;
  if (into < 0) {
    speed.x = (speed.x - 2 * into * wall.x) * BOUNCE;
    speed.y = (speed.y - 2 * into * wall.y) * BOUNCE;
    speed.z = (speed.z - 2 * into * wall.z) * BOUNCE;
  }
  at.x += wall.x * 0.01;
  at.y += wall.y * 0.01;
  at.z += wall.z * 0.01;
  if (wall.y > 0.6 && Math.hypot(speed.x, speed.y, speed.z) < 1.1) ball.rests = true;
  return into < -1;
}

/** Whether it bursts now. */
export function isDone({ what, age, rests }: Flying): boolean {
  if (what === "smoke") return (rests && age >= 1) || age >= LATEST;
  return age >= THROWS[what].fuse;
}

/** Where a throw ends, and the way it takes, for the line that shows it before one lets go. */
export function flightOf(what: ThrowId, eyes: Spot, turn: number, tilt: number, strength: number, onStep?: (at: Spot) => void): Spot {
  const ball = thrown(0, what, 0, eyes, turn, tilt, strength);
  for (let i = 0; !isDone(ball) && i < 60 * 5; i++) {
    flown(ball, THROW_STEP);
    if (i % 4 === 0) onStep?.({ ...ball.at });
  }
  return ball.at;
}

// The blizzard --------------------------------------------------------------------------------------------------

export interface Cloud {
  id: number;
  at: Spot;
  /** Seconds of the match when it began. */
  since: number;
}
export const CLOUD_SECONDS = 15;
const CLOUD_RADIUS = 3.3;
/** So much snow in the air is enough to hide somebody. */
const THICK = 1.4;

/** It grows for a moment, stays, and gets thinner at the end. */
export function cloudRadius(age: number): number {
  if (age < 0 || age > CLOUD_SECONDS) return 0;
  return CLOUD_RADIUS * Math.min(1, age / 0.7) * Math.min(1, (CLOUD_SECONDS - age) / 1.5);
}

/** Whether one can see through all the blizzards from one place to another. */
export function seesThrough(from: Spot, to: Spot, clouds: readonly Cloud[], now: number): boolean {
  let hidden = 0;
  for (const { at, since } of clouds) {
    const radius = cloudRadius(now - since);
    if (radius > 0) hidden += inBall(from, to, { ...at, y: at.y + 1 }, radius);
  }
  return hidden < THICK;
}

// The flash ------------------------------------------------------------------------------------------------------

const FLASH_REACH = 38;
const LONGEST_BLINDNESS = 3.4;

/** For how many seconds a flash blinds somebody: it depends on where they look and how far away they are. */
export function blindness(flash: Spot, eyes: Spot, turn: number, tilt: number, clouds: readonly Cloud[], now: number): number {
  const [x, y, z] = [flash.x - eyes.x, flash.y - eyes.y, flash.z - eyes.z];
  const far = Math.hypot(x, y, z);
  if (far > FLASH_REACH) return 0;
  const above = { ...flash, y: flash.y + 0.12 };
  if (!isClear(eyes, above) || !seesThrough(eyes, above, clouds, now)) return 0;
  const way = wayOf(turn, tilt);
  const ahead = far < 0.01 ? 1 : (x * way.x + y * way.y + z * way.z) / far;
  // Whoever looks away sees only the light on the snow around them.
  const facingIt = ahead > 0.55 ? 1 : ahead > 0 ? 0.35 + 0.65 * (ahead / 0.55) : 0.16;
  return LONGEST_BLINDNESS * facingIt * (1 - 0.6 * (far / FLASH_REACH));
}
