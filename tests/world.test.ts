import { describe, expect, it } from "vitest";
import { PLOT_COUNT, PLOT_GAP } from "@/lib/village";
import {
  MAIN_PATH,
  VILLAGE_EDGE,
  WORLD_GAP,
  cellAt,
  cellOf,
  measured,
  middleOf,
  placeAlong,
  roadsFor,
  stepsBetween,
  wagonRoute,
} from "@/lib/world";

const key = ({ column, row }: { column: number; row: number }) => `${column}/${row}`;

describe("the places of the villages", () => {
  it("go round in a spiral without a gap, and every place is taken once", () => {
    const cells = Array.from({ length: 49 }, (_, slot) => cellOf(slot));
    expect(new Set(cells.map(key)).size).toBe(49);
    for (const { column, row } of cells) expect(Math.max(Math.abs(column), Math.abs(row))).toBeLessThanOrEqual(3);
    cells.forEach((cell, slot) => expect(cellAt(middleOf(slot))).toEqual({ column: cell.column, row: cell.row }));
  });

  it("give every newcomer a neighbour", () => {
    for (let slot = 1; slot < 200; slot++) {
      const steps = Array.from({ length: slot }, (_, other) => stepsBetween(slot, other));
      expect(Math.min(...steps)).toBe(1);
    }
  });
});

describe("the way of a wagon", () => {
  /** On a path of a village or on a road, never on a plot and never in the forest. */
  function isOnPath(x: number, z: number): boolean {
    const near = (value: number, line: number) => Math.abs(value - line) < 0.01;
    const local = (value: number) => value - Math.round(value / WORLD_GAP) * WORLD_GAP;
    const [lx, lz] = [local(x), local(z)];
    if (near(lx, MAIN_PATH) || near(lz, MAIN_PATH)) return true;
    const onLine = (value: number) => near(value / PLOT_GAP + 0.5, Math.round(value / PLOT_GAP + 0.5));
    const inside = Math.max(Math.abs(lx), Math.abs(lz)) <= VILLAGE_EDGE + 0.01;
    return inside && (onLine(lx) || onLine(lz));
  }

  it("leads from door to door along paths and roads only", () => {
    for (const [from, to] of [[1, 0], [0, 1], [2, 7], [3, 3 + 8], [5, 20], [1, 4]]) {
      for (const [start, end] of [[0, 80], [41, 41], [44, 36], [8, 72]]) {
        const way = measured(wagonRoute({ slot: from, plot: start }, { slot: to, plot: end }));
        for (let share = 0; share <= 1; share += 0.004) {
          const { x, z } = placeAlong(way, share);
          expect(isOnPath(x, z), `${from}/${start} to ${to}/${end} at ${x}, ${z}`).toBe(true);
        }
        const [first, last] = [placeAlong(way, 0), placeAlong(way, 1)];
        expect(cellAt(first)).toEqual(cellAt(middleOf(from)));
        expect(cellAt(last)).toEqual(cellAt(middleOf(to)));
      }
    }
  });

  it("moves at a steady pace and looks where it goes", () => {
    const way = measured(wagonRoute({ slot: 1, plot: 0 }, { slot: 4, plot: PLOT_COUNT - 1 }));
    let before = placeAlong(way, 0);
    for (let i = 1; i <= 500; i++) {
      const now = placeAlong(way, i / 500);
      const step = Math.hypot(now.x - before.x, now.z - before.z);
      expect(step).toBeLessThanOrEqual(way.length / 500 + 0.01);
      before = now;
    }
    const east = measured([{ x: 0, z: 0 }, { x: 5, z: 0 }]);
    expect(placeAlong(east, 0.5)).toEqual({ x: 2.5, z: 0, heading: Math.PI / 2 });
  });

  it("has a road under it everywhere between the villages", () => {
    const pair: [number, number] = [9, 21];
    const roads = roadsFor([0, 9, 21], [pair]);
    const covered = (x: number, z: number) =>
      roads.some(({ column, row, east }) => {
        const [startX, startZ] = [column * WORLD_GAP + MAIN_PATH, row * WORLD_GAP + MAIN_PATH];
        return east
          ? Math.abs(z - startZ) < 0.01 && x >= startX - 0.01 && x <= startX + WORLD_GAP + 0.01
          : Math.abs(x - startX) < 0.01 && z >= startZ - 0.01 && z <= startZ + WORLD_GAP + 0.01;
      });
    for (const [from, to] of [pair, [pair[1], pair[0]]]) {
      const way = measured(wagonRoute({ slot: from, plot: 40 }, { slot: to, plot: 40 }));
      for (let share = 0; share <= 1; share += 0.01) {
        const { x, z } = placeAlong(way, share);
        const middle = { x: Math.round(x / WORLD_GAP) * WORLD_GAP, z: Math.round(z / WORLD_GAP) * WORLD_GAP };
        const inVillage = Math.max(Math.abs(x - middle.x), Math.abs(z - middle.z)) <= VILLAGE_EDGE;
        expect(inVillage || covered(x, z)).toBe(true);
      }
    }
  });

  it("builds roads between neighbours, each once", () => {
    expect(roadsFor([0], [])).toEqual([]);
    expect(roadsFor([0, 1], [[0, 1]])).toEqual([{ column: 0, row: 0, east: true }]);
    expect(roadsFor([0, 1, 2, 3], []).length).toBe(4);
  });
});
