/**
 * The ways over the ski jump, for the robots. The net of all places one can walk to is worked out from the
 * same rules that move everybody, so a robot gets wherever a person gets on foot, and it can never forget
 * about something that was built later.
 */

import type { Spot } from "@/lib/cave-grid";
import { STARTS } from "@/lib/malinka-places";
import { canStep, floorAt } from "@/lib/malinka-walking";

/** So deep a robot jumps down on its way. Falling hurts nobody. */
const DEEPEST = 3.2;
const AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;

interface Net {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** Eight ways for every place, -1 where there is none. */
  links: Int32Array;
  /** What a metre costs there: more beside walls, so that nobody scrapes along them. */
  care: Float32Array;
  /** The places above each other in every square. */
  squares: Map<number, number[]>;
}

const squareOf = (x: number, z: number) => Math.floor(x) * 4096 + Math.floor(z);

function weave(): Net {
  const places: Spot[] = [];
  const squares = new Map<number, number[]>();
  const find = (x: number, y: number, z: number): number => {
    const square = squareOf(x, z);
    const here = squares.get(square) ?? [];
    const known = here.find((place) => Math.abs(places[place].y - y) < 0.35);
    if (known !== undefined) return known;
    places.push({ x, y, z });
    here.push(places.length - 1);
    squares.set(square, here);
    return places.length - 1;
  };
  for (const { places: starts } of Object.values(STARTS)) {
    const [x, z] = [Math.floor(starts[0][0]) + 0.5, Math.floor(starts[0][1]) + 0.5];
    find(x, floorAt(x, z, 60).y, z);
  }
  const links: number[] = [];
  const icy = new Set<number>();
  for (let place = 0; place < places.length; place++) {
    const from = places[place];
    const isIcy = floorAt(from.x, from.z, from.y + 0.1).solid?.is === "ice";
    if (isIcy) icy.add(place);
    for (const [dx, dz] of AROUND) {
      const [midX, midZ] = [from.x + dx / 2, from.z + dz / 2];
      const mid = canStep(from, midX, midZ, DEEPEST);
      const y = mid === null ? null : canStep({ x: midX, y: mid, z: midZ }, from.x + dx, from.z + dz, DEEPEST);
      // Nobody walks up on ice, and across the track there is no way out.
      links.push(y === null || (isIcy && (y > from.y + 0.02 || dz <= 0)) ? -1 : find(from.x + dx, y, from.z + dz));
    }
  }
  const care = new Float32Array(places.length);
  for (let place = 0; place < places.length; place++) {
    let closed = 0;
    for (let way = 0; way < 8; way++) if (links[place * 8 + way] < 0) closed++;
    // Down the track one is three times as fast as on foot.
    care[place] = icy.has(place) ? 0.4 : 1 + closed * 0.14;
  }
  return {
    x: Float32Array.from(places, ({ x }) => x),
    y: Float32Array.from(places, ({ y }) => y),
    z: Float32Array.from(places, ({ z }) => z),
    links: Int32Array.from(links),
    care,
    squares,
  };
}

let woven: Net | null = null;
/** It takes a moment, so it is done when the first match begins. */
export function pathNet(): Net {
  return (woven ??= weave());
}

/** The number of the place closest to somebody, or -1 when none is near. */
export function placeNear({ x, y, z }: Spot): number {
  const net = pathNet();
  let [best, closest] = [-1, Infinity];
  for (let ring = 0; ring <= 3 && best < 0; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dz = -ring; dz <= ring; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        for (const place of net.squares.get(squareOf(x + dx, z + dz)) ?? []) {
          const gap = Math.hypot(net.x[place] - x, (net.y[place] - y) * 2.5, net.z[place] - z);
          if (gap < closest) [best, closest] = [place, gap];
        }
      }
    }
  }
  return best;
}

/** Places that wait to be looked at, the most promising one first. */
class Queue {
  private readonly places: number[] = [];
  private readonly ranks: number[] = [];

  get size(): number {
    return this.places.length;
  }

  push(place: number, rank: number): void {
    let at = this.places.length;
    this.places.push(place);
    this.ranks.push(rank);
    while (at > 0) {
      const above = (at - 1) >> 1;
      if (this.ranks[above] <= rank) break;
      this.places[at] = this.places[above];
      this.ranks[at] = this.ranks[above];
      at = above;
    }
    this.places[at] = place;
    this.ranks[at] = rank;
  }

  pop(): number {
    const first = this.places[0];
    const [place, rank] = [this.places.pop()!, this.ranks.pop()!];
    const size = this.places.length;
    if (size > 0) {
      let at = 0;
      for (;;) {
        let below = at * 2 + 1;
        if (below >= size) break;
        if (below + 1 < size && this.ranks[below + 1] < this.ranks[below]) below++;
        if (this.ranks[below] >= rank) break;
        this.places[at] = this.places[below];
        this.ranks[at] = this.ranks[below];
        at = below;
      }
      this.places[at] = place;
      this.ranks[at] = rank;
    }
    return first;
  }
}

let costs: Float32Array | null = null;
let cameFrom: Int32Array | null = null;
/** In which search a place was seen, and in which one it was done with. */
let seenIn: Int32Array | null = null;
let doneIn: Int32Array | null = null;
let search = 0;

/**
 * The way from one place to another, or null when there is none. `dread` makes places more expensive that
 * somebody would rather not cross, so that not everybody takes the same way.
 */
export function findPath(from: Spot, to: Spot, dread?: (x: number, z: number) => number): Spot[] | null {
  const net = pathNet();
  const [start, goal] = [placeNear(from), placeNear(to)];
  if (start < 0 || goal < 0) return null;
  costs ??= new Float32Array(net.x.length);
  cameFrom ??= new Int32Array(net.x.length);
  seenIn ??= new Int32Array(net.x.length);
  doneIn ??= new Int32Array(net.x.length);
  search++;
  // A little too much on purpose: the way is hardly ever longer for it, and it is found much sooner.
  const guess = (place: number) => 1.3 * Math.hypot(net.x[place] - net.x[goal], net.y[place] - net.y[goal], net.z[place] - net.z[goal]);
  const queue = new Queue();
  costs[start] = 0;
  cameFrom[start] = -1;
  seenIn[start] = search;
  queue.push(start, guess(start));
  while (queue.size > 0) {
    const place = queue.pop();
    if (doneIn[place] === search) continue;
    doneIn[place] = search;
    if (place === goal) {
      const path: Spot[] = [];
      for (let at = goal; at >= 0; at = cameFrom[at]) path.push({ x: net.x[at], y: net.y[at], z: net.z[at] });
      return path.reverse();
    }
    for (let way = 0; way < 8; way++) {
      const next = net.links[place * 8 + way];
      if (next < 0 || doneIn[next] === search) continue;
      const long = Math.hypot(net.x[next] - net.x[place], net.y[next] - net.y[place], net.z[next] - net.z[place]);
      const cost = costs[place] + long * net.care[next] * (dread ? dread(net.x[next], net.z[next]) : 1);
      if (seenIn[next] === search && costs[next] <= cost) continue;
      seenIn[next] = search;
      costs[next] = cost;
      cameFrom[next] = place;
      queue.push(next, cost + guess(next));
    }
  }
  return null;
}

/** Whether one can walk from one place to another in a straight line. */
export function isStraight(from: Spot, to: Spot): boolean {
  const far = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(far / 0.45));
  let at = from;
  for (let i = 1; i <= steps; i++) {
    const [x, z] = [from.x + ((to.x - from.x) * i) / steps, from.z + ((to.z - from.z) * i) / steps];
    const y = canStep(at, x, z, 0.8);
    if (y === null) return false;
    at = { x, y, z };
  }
  return Math.abs(at.y - to.y) < 0.8;
}

/** How long a way is, in metres. */
export function lengthOf(path: readonly Spot[]): number {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return sum;
}
