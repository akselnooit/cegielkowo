import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Part } from "@/components/village/building-parts";
import { createBuilding } from "@/components/village/village-buildings";
import { MOST_PARTS } from "@/components/village/village-model";
import { homesOfPets } from "@/components/village/village-pets";
import { WorldCamera } from "@/components/village/world-camera";
import { BUILDING_IDS, HIGHEST_FLOOR, PLOT_GAP, fullPrice, type Site } from "@/lib/village";
import { VILLAGE_EDGE, WORLD_GAP, middleOf } from "@/lib/world";

describe("the buildings of the village", () => {
  it("grow with every step, stay on their plot and within the pieces that can be drawn", () => {
    for (const id of BUILDING_IDS) {
      let before = 0;
      for (let floor = 1; floor <= HIGHEST_FLOOR; floor++) {
        const { group } = createBuilding(id, floor);
        group.updateMatrixWorld(true);
        const shapes = new Map<string, number>();
        let pieces = 0;
        let size = 0;
        const at = new THREE.Vector3();
        group.traverse((part) => {
          if (!(part instanceof Part)) return;
          pieces++;
          size += part.scale.x * part.scale.y * part.scale.z;
          shapes.set(part.shape, (shapes.get(part.shape) ?? 0) + 1);
          at.setFromMatrixPosition(part.matrixWorld);
          expect(Math.max(Math.abs(at.x), Math.abs(at.z)), id).toBeLessThan(PLOT_GAP / 2 - 0.6);
        });
        expect(Math.max(...shapes.values()), id).toBeLessThanOrEqual(MOST_PARTS);
        expect(pieces + size, `${id} ${floor}`).toBeGreaterThan(before);
        before = pieces + size;
      }
    }
  });
});

describe("the pets in the village", () => {
  const farm = (plot: number, bricks = fullPrice("petfarm")): Site => ({ plot, building: "petfarm", bricks, gathered: 0 });

  it("move in with every step of a farm, shared between the farms, eight at the most", () => {
    expect(homesOfPets([])).toEqual([]);
    expect(homesOfPets([farm(3, 9)])).toEqual([]);
    expect(homesOfPets([farm(3)])).toEqual([3, 3, 3, 3, 3]);
    expect(homesOfPets([farm(3), farm(7)])).toEqual([3, 7, 3, 7, 3, 7, 3, 7]);
  });
});

describe("looking around the world", () => {
  const screens = [
    [390, 844],
    [1440, 900],
  ];
  const middles = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(middleOf);
  const home = middleOf(1);
  const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

  function eye(width: number, height: number): WorldCamera {
    const view = new WorldCamera();
    view.resize(width, height);
    view.setWorld(middles);
    view.frame(home, [40]);
    return view;
  }

  it("keeps the ground under the fingers while zooming and moving", () => {
    for (const [width, height] of screens) {
      const view = eye(width, height);
      const [x, y] = [width * 0.6, height * 0.6];
      const before = view.ground(x, y);
      view.zoomAt(0.7, x, y);
      expect(gap(view.ground(x, y), before)).toBeLessThan(0.01);
      view.pan({ x, y }, { x: x - 40, y: y + 30 });
      expect(gap(view.ground(x - 40, y + 30), before)).toBeLessThan(0.01);
    }
  });

  it("goes from a single building up to the whole world in one movement", () => {
    for (const [width, height] of screens) {
      const view = eye(width, height);
      view.zoomAt(0.001, width / 2, height / 2);
      const close = view.footprint();
      expect(close.right - close.left).toBeLessThan(PLOT_GAP * 3.2);
      view.zoomAt(1e6, width / 2, height / 2);
      expect(view.view.distance).toBeCloseTo(view.farthest);
      const far = view.footprint();
      expect(far.left).toBeLessThan(-WORLD_GAP - VILLAGE_EDGE);
      expect(far.right).toBeGreaterThan(WORLD_GAP + VILLAGE_EDGE);
      expect(far.back).toBeLessThan(-WORLD_GAP - VILLAGE_EDGE);
      expect(far.front).toBeGreaterThan(WORLD_GAP + VILLAGE_EDGE);
    }
  });

  it("never gets lost beyond the last village", () => {
    for (const [width, height] of screens) {
      const view = eye(width, height);
      for (let i = 0; i < 400; i++) view.pan({ x: 0, y: 0 }, { x: width, y: height });
      expect(view.view.x).toBeGreaterThanOrEqual(-WORLD_GAP - VILLAGE_EDGE - 0.01);
      expect(view.view.z).toBeGreaterThanOrEqual(-WORLD_GAP - VILLAGE_EDGE - 0.01);
    }
  });

  it("starts at the village of the player with everything that is built in sight", () => {
    const view = eye(390, 844);
    view.frame(home, [0, 80]);
    expect(view.view.x).toBeCloseTo(home.x);
    const { left, right } = view.footprint();
    expect(left).toBeLessThan(home.x - 4.4 * PLOT_GAP);
    expect(right).toBeGreaterThan(home.x + 4.4 * PLOT_GAP);
    view.frame(home, [40]);
    expect(view.view.distance).toBeLessThan(view.villageDistance * 0.5);
  });

  it("flies to another village and arrives there", () => {
    const view = eye(390, 844);
    const goal = middleOf(5);
    view.flyTo(goal, 90);
    for (let i = 0; i < 240; i++) view.update(1 / 60);
    expect(gap(view.view, goal)).toBeLessThan(0.5);
    expect(view.view.distance).toBeCloseTo(90, 0);
  });
});
