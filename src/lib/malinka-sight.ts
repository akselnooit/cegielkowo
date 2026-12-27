/** Straight lines over the ski jump: what a snowball hits first, and whether one place can be seen from another. */

import type { Spot } from "@/lib/cave-grid";
import { groundHeight, groundSlope } from "@/lib/malinka-ground";
import { SOLIDS, type Solid } from "@/lib/malinka-solids";

/** What a line has hit: the ground when there is no solid. */
export interface Struck {
  far: number;
  solid: Solid | null;
}

/** Between which distances a line is inside of a solid, or null when it goes past. `way` has the length 1. */
function through(solid: Solid, from: Spot, way: Spot, most: number): number | null {
  let [enter, leave] = [0, most];
  const { left, right, back, front, top, riseX, riseZ, thick } = solid;
  if (solid.round) {
    const [midX, midZ, radius] = [(left + right) / 2, (back + front) / 2, (right - left) / 2];
    const [dx, dz] = [from.x - midX, from.z - midZ];
    const flat = way.x * way.x + way.z * way.z;
    const toward = dx * way.x + dz * way.z;
    const gap = dx * dx + dz * dz - radius * radius;
    if (flat < 1e-12) {
      if (gap > 0) return null;
    } else {
      const root = toward * toward - flat * gap;
      if (root < 0) return null;
      const half = Math.sqrt(root);
      enter = Math.max(enter, (-toward - half) / flat);
      leave = Math.min(leave, (-toward + half) / flat);
      if (enter > leave) return null;
    }
  } else {
    if (Math.abs(way.x) < 1e-9) {
      if (from.x < left || from.x > right) return null;
    } else {
      const [a, b] = [(left - from.x) / way.x, (right - from.x) / way.x];
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
      if (enter > leave) return null;
    }
    if (Math.abs(way.z) < 1e-9) {
      if (from.z < back || from.z > front) return null;
    } else {
      const [a, b] = [(back - from.z) / way.z, (front - from.z) / way.z];
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
      if (enter > leave) return null;
    }
  }
  // How far the line is over the top at its beginning, and how much that changes with every metre.
  const over = from.y - top - riseX * (from.x - left) - riseZ * (from.z - back);
  const grows = way.y - riseX * way.x - riseZ * way.z;
  if (Math.abs(grows) < 1e-9) {
    if (over > 0) return null;
  } else if (grows < 0) enter = Math.max(enter, -over / grows);
  else leave = Math.min(leave, -over / grows);
  const [low, lowGrows] = thick > 0 ? [over + thick, grows] : [from.y - solid.bottom, way.y];
  if (Math.abs(lowGrows) < 1e-9) {
    if (low < 0) return null;
  } else if (lowGrows > 0) enter = Math.max(enter, -low / lowGrows);
  else leave = Math.min(leave, -low / lowGrows);
  return enter <= leave ? enter : null;
}

/**
 * Where a line goes into the ground, or null. The ground consists of flat triangles, so it is enough to look
 * at the places where the line goes from one of them to the next.
 */
function intoGround(from: Spot, way: Spot, most: number): number | null {
  const axes = [
    { at: from.x, step: way.x },
    { at: from.z, step: way.z },
    { at: from.x + from.z, step: way.x + way.z },
  ].map(({ at, step }) => ({
    every: Math.abs(step) < 1e-9 ? Infinity : 1 / Math.abs(step),
    next: Math.abs(step) < 1e-9 ? Infinity : (step > 0 ? Math.floor(at) + 1 - at : at - Math.ceil(at) + 1) / Math.abs(step),
  }));
  let [before, high] = [0, from.y - groundHeight(from.x, from.z)];
  if (high < 0) return 0;
  while (before < most) {
    const axis = axes[0].next <= axes[1].next ? (axes[0].next <= axes[2].next ? axes[0] : axes[2]) : axes[1].next <= axes[2].next ? axes[1] : axes[2];
    const at = Math.min(most, axis.next);
    axis.next += axis.every;
    const above = from.y + way.y * at - groundHeight(from.x + way.x * at, from.z + way.z * at);
    if (above < 0) return before + ((at - before) * high) / (high - above);
    [before, high] = [at, above];
  }
  return null;
}

/** The first thing on a line, or null when there is nothing closer than `most`. `way` has the length 1. */
export function firstStruck(from: Spot, way: Spot, most: number): Struck | null {
  const ground = intoGround(from, way, most);
  let best: Struck | null = ground === null ? null : { far: ground, solid: null };
  for (const solid of SOLIDS) {
    const far = through(solid, from, way, best?.far ?? most);
    if (far !== null && far < (best?.far ?? Infinity)) best = { far, solid };
  }
  return best;
}

/** The way from one place to another with the length 1, and how long it was. */
export function wayTo(from: Spot, to: Spot): { way: Spot; far: number } {
  const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const far = Math.hypot(x, y, z) || 1e-9;
  return { way: { x: x / far, y: y / far, z: z / far }, far };
}

/** Whether nothing is between two places. */
export function isClear(from: Spot, to: Spot): boolean {
  const { way, far } = wayTo(from, to);
  for (const solid of SOLIDS) if (through(solid, from, way, far) !== null) return false;
  return intoGround(from, way, far) === null;
}

/** Which way the surface looks that was hit, for things that bounce off it and for the splash on it. */
export function facing({ solid }: Struck, at: Spot): Spot {
  if (!solid) {
    const { x, z } = groundSlope(at.x, at.z);
    const long = Math.hypot(x, 1, z);
    return { x: -x / long, y: 1 / long, z: -z / long };
  }
  const { left, right, back, front, riseX, riseZ, top, thick, bottom } = solid;
  const over = at.y - top - riseX * (at.x - left) - riseZ * (at.z - back);
  if (Math.abs(over) < 0.012) {
    const long = Math.hypot(riseX, 1, riseZ);
    return { x: -riseX / long, y: 1 / long, z: -riseZ / long };
  }
  if (Math.abs(thick > 0 ? over + thick : at.y - bottom) < 0.012) return { x: 0, y: -1, z: 0 };
  if (solid.round) {
    const [dx, dz] = [at.x - (left + right) / 2, at.z - (back + front) / 2];
    const long = Math.hypot(dx, dz) || 1;
    return { x: dx / long, y: 0, z: dz / long };
  }
  const gaps = [at.x - left, right - at.x, at.z - back, front - at.z].map(Math.abs);
  const side = gaps.indexOf(Math.min(...gaps));
  return [{ x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 1 }][side];
}

/** How much of a line lies inside of a ball. */
export function inBall(from: Spot, to: Spot, ball: Spot, radius: number): number {
  const { way, far } = wayTo(from, to);
  const [dx, dy, dz] = [from.x - ball.x, from.y - ball.y, from.z - ball.z];
  const toward = dx * way.x + dy * way.y + dz * way.z;
  const root = toward * toward - (dx * dx + dy * dy + dz * dz - radius * radius);
  if (root <= 0) return 0;
  const half = Math.sqrt(root);
  return Math.max(0, Math.min(far, -toward + half) - Math.max(0, -toward - half));
}
