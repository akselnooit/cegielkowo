/** Whom a snowball hits, and where they were at the moment the shooter saw them. */

import type { Spot } from "@/lib/cave-grid";
import type { Part } from "@/lib/malinka-arms";
import { TALL, tallness } from "@/lib/malinka-walking";

/** Where somebody stands and how, as much as is needed for a hit. */
export interface Stance {
  x: number;
  y: number;
  z: number;
  /** From 0 to 1. */
  crouch: number;
}

/** A figure as a ball and two pillars. The drawn one fits into them. */
export const FIGURE = {
  head: { middle: 1.56, radius: 0.2 },
  body: { from: 0.76, to: 1.4, radius: 0.27 },
  legs: { from: 0, to: 0.76, radius: 0.21 },
} as const;

/** Where the head of somebody is, for those who aim. */
export function headOf({ x, y, z, crouch }: Stance): Spot {
  return { x, y: y + FIGURE.head.middle * (tallness(crouch) / TALL.upright), z };
}
export function chestOf({ x, y, z, crouch }: Stance): Spot {
  return { x, y: y + 1.12 * (tallness(crouch) / TALL.upright), z };
}

/** How far it is to an upright pillar on a line, or null when the line goes past. */
function toPillar(from: Spot, way: Spot, { x, z }: Stance, low: number, high: number, radius: number): number | null {
  const [dx, dz] = [from.x - x, from.z - z];
  const flat = way.x * way.x + way.z * way.z;
  let [enter, leave] = [0, Infinity];
  const gap = dx * dx + dz * dz - radius * radius;
  if (flat < 1e-12) {
    if (gap > 0) return null;
  } else {
    const toward = dx * way.x + dz * way.z;
    const root = toward * toward - flat * gap;
    if (root < 0) return null;
    const half = Math.sqrt(root);
    [enter, leave] = [Math.max(0, (-toward - half) / flat), (-toward + half) / flat];
  }
  if (Math.abs(way.y) < 1e-9) {
    if (from.y < low || from.y > high) return null;
  } else {
    const [a, b] = [(low - from.y) / way.y, (high - from.y) / way.y];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave ? enter : null;
}

function toBall(from: Spot, way: Spot, ball: Spot, radius: number): number | null {
  const [dx, dy, dz] = [from.x - ball.x, from.y - ball.y, from.z - ball.z];
  const toward = dx * way.x + dy * way.y + dz * way.z;
  const root = toward * toward - (dx * dx + dy * dy + dz * dz - radius * radius);
  if (root < 0) return null;
  const half = Math.sqrt(root);
  return -toward + half < 0 ? null : Math.max(0, -toward - half);
}

/** Where a line hits a figure first, or null. `way` has the length 1. */
export function struckAt(from: Spot, way: Spot, stance: Stance): { part: Part; far: number } | null {
  const size = tallness(stance.crouch) / TALL.upright;
  // Most lines go past everybody, so the figure as a whole is looked at first.
  if (toPillar(from, way, stance, stance.y, stance.y + TALL.upright, 0.3) === null) return null;
  const { head, body, legs } = FIGURE;
  const hits: { part: Part; far: number | null }[] = [
    { part: "head", far: toBall(from, way, headOf(stance), head.radius) },
    { part: "body", far: toPillar(from, way, stance, stance.y + body.from * size, stance.y + body.to * size, body.radius) },
    { part: "legs", far: toPillar(from, way, stance, stance.y + legs.from, stance.y + legs.to * size, legs.radius) },
  ];
  let best: { part: Part; far: number } | null = null;
  for (const { part, far } of hits) if (far !== null && far < (best?.far ?? Infinity)) best = { part, far };
  return best;
}

/** So many seconds of the past are kept. Whoever has a slower line than that has to aim ahead. */
const MEMORY = 0.6;

/** Where everybody was a moment ago. A device shows the others a little late, and what one saw is what counts. */
export class Past {
  private readonly moments: { at: number; stances: (Stance | null)[] }[] = [];

  remember(at: number, stances: (Stance | null)[]): void {
    this.moments.push({ at, stances });
    while (this.moments.length > 2 && this.moments[1].at < at - MEMORY) this.moments.shift();
  }

  /** Where somebody was at a moment, between the two times it is known for. Null when they were not there. */
  stanceOf(who: number, at: number): Stance | null {
    const { moments } = this;
    if (moments.length === 0) return null;
    let after = moments.length - 1;
    while (after > 0 && moments[after - 1].at >= at) after--;
    const [to, from] = [moments[after], moments[Math.max(0, after - 1)]];
    const [now, before] = [to.stances[who], from.stances[who]];
    if (!now || !before) return now ?? null;
    const share = to.at > from.at ? Math.min(1, Math.max(0, (at - from.at) / (to.at - from.at))) : 1;
    // Nobody walks that far in a moment: they were put somewhere else.
    if (Math.hypot(now.x - before.x, now.z - before.z) > 3) return now;
    const mix = (a: number, b: number) => a + (b - a) * share;
    return { x: mix(before.x, now.x), y: mix(before.y, now.y), z: mix(before.z, now.z), crouch: mix(before.crouch, now.crouch) };
  }

  forget(): void {
    this.moments.length = 0;
  }

  /** The earliest moment one can shoot into. */
  get since(): number {
    return this.moments[0]?.at ?? -Infinity;
  }
}
