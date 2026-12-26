/** Where the villages lie in the world, and how a wagon gets from one market to another. */

import { PLOT_GAP, SIDE, placeOf } from "@/lib/village";

export interface Point {
  x: number;
  z: number;
}

/** Half of a village with the paths around it. */
export const VILLAGE_EDGE = (SIDE / 2) * PLOT_GAP;
/** From the middle of one village to the middle of the next, a forest apart. */
export const WORLD_GAP = 14 * PLOT_GAP;
/** The path beside the middle of a village that leads out of it on both sides and becomes the road. */
export const MAIN_PATH = PLOT_GAP / 2;

/** A place for a village in the grid of the world. */
export interface Cell {
  column: number;
  row: number;
}

/** Villages settle in a square spiral around the first one, so that everybody has neighbours. */
export function cellOf(slot: number): Cell {
  if (slot === 0) return { column: 0, row: 0 };
  const ring = Math.ceil((Math.sqrt(slot + 1) - 1) / 2);
  const side = ring * 2;
  const step = slot - (side - 1) ** 2;
  const along = (step % side) + 1 - ring;
  const leg = Math.floor(step / side);
  if (leg === 0) return { column: ring, row: along };
  if (leg === 1) return { column: 0 - along, row: ring };
  if (leg === 2) return { column: -ring, row: 0 - along };
  return { column: along, row: -ring };
}

export function middleOf(slot: number): Point {
  const { column, row } = cellOf(slot);
  return { x: column * WORLD_GAP, z: row * WORLD_GAP };
}

export function cellAt({ x, z }: Point): Cell {
  // Adding 0 turns the -0 of Math.round into a plain 0.
  return { column: Math.round(x / WORLD_GAP) + 0, row: Math.round(z / WORLD_GAP) + 0 };
}

/** How far apart two villages are, in steps from one to the next. */
export function stepsBetween(slot: number, other: number): number {
  const [a, b] = [cellOf(slot), cellOf(other)];
  return Math.abs(a.column - b.column) + Math.abs(a.row - b.row);
}

/** A market: the plot it stands on and the place of its village. */
export interface Market {
  slot: number;
  plot: number;
}

/**
 * The way of a wagon from the door of one market to the door of another. It follows the paths out of the
 * village and the roads through the forest, and never crosses a plot.
 */
export function wagonRoute(from: Market, to: Market): Point[] {
  const door = ({ slot, plot }: Market): Point => {
    const [village, place] = [middleOf(slot), placeOf(plot)];
    return { x: village.x + place.x, z: village.z + place.z + PLOT_GAP / 2 };
  };
  const main = (slot: number): Point => {
    const { x, z } = middleOf(slot);
    return { x: x + MAIN_PATH, z: z + MAIN_PATH };
  };
  const [start, end] = [door(from), door(to)];
  const [home, away] = [main(from.slot), main(to.slot)];
  const corners =
    home.x === away.x
      ? [start, { x: home.x, z: start.z }, { x: away.x, z: end.z }, end]
      : [
          start,
          { x: home.x, z: start.z },
          { x: home.x, z: home.z },
          { x: away.x, z: home.z },
          { x: away.x, z: end.z },
          end,
        ];
  return corners.filter((corner, i) => {
    const before = corners[i - 1];
    return !before || Math.hypot(corner.x - before.x, corner.z - before.z) > 0.01;
  });
}

/** A way measured once, so that places along it are found quickly. */
export interface Way {
  points: Point[];
  /** How far every point is from the start. */
  marks: number[];
  length: number;
}

export function measured(points: Point[]): Way {
  const marks = [0];
  for (let i = 1; i < points.length; i++) {
    marks.push(marks[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  return { points, marks, length: marks[marks.length - 1] };
}

/** A place on a way, from 0 at its start to 1 at its end, and where somebody going that way looks. */
export function placeAlong({ points, marks, length }: Way, share: number): Point & { heading: number } {
  const gone = Math.min(1, Math.max(0, share)) * length;
  let i = 1;
  while (i < points.length - 1 && marks[i] < gone) i++;
  const [a, b] = [points[i - 1], points[i]];
  const t = (gone - marks[i - 1]) / (marks[i] - marks[i - 1]);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) };
}

/** A road from the middle of a cell to the next one, to the east or to the south. */
export interface Road extends Cell {
  east: boolean;
}

/** Roads between villages next to each other, and all along the ways of those that trade. */
export function roadsFor(slots: readonly number[], trades: readonly (readonly [number, number])[]): Road[] {
  const roads = new Map<string, Road>();
  const build = (column: number, row: number, east: boolean) => {
    roads.set(`${column}/${row}/${east}`, { column, row, east });
  };
  const taken = new Set(slots.map((slot) => Object.values(cellOf(slot)).join("/")));
  for (const slot of slots) {
    const { column, row } = cellOf(slot);
    if (taken.has(`${column + 1}/${row}`)) build(column, row, true);
    if (taken.has(`${column}/${row + 1}`)) build(column, row, false);
  }
  for (const pair of trades) {
    for (const [from, to] of [pair, [pair[1], pair[0]]]) {
      const [a, b] = [cellOf(from), cellOf(to)];
      for (let column = Math.min(a.column, b.column); column < Math.max(a.column, b.column); column++) {
        build(column, a.row, true);
      }
      for (let row = Math.min(a.row, b.row); row < Math.max(a.row, b.row); row++) build(b.column, row, false);
    }
  }
  return [...roads.values()];
}
