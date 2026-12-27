import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CaveLand } from "@/components/cave/cave-land";
import { chunkShapes } from "@/components/cave/chunk-shape";
import { Digger } from "@/components/cave/digger";
import { LiftCabin } from "@/components/cave/lift-cabin";
import { randomLook } from "@/lib/avatar";
import { AIR, BLOCK, hides } from "@/lib/cave-blocks";
import { LANDMARKS, surpriseAt } from "@/lib/cave-buildings";
import { CAVE_HEIGHT, CHUNK_SIDE, chunkAt, chunksAround, cornerOf, placeAt } from "@/lib/cave-grid";
import { LIFT, inFrontOf } from "@/lib/cave-travel";
import { CAVE_SPEED, hasRoom } from "@/lib/cave-walking";

/** The cave around a place, as a device knows it. */
function landAround(x: number, z: number, reach = 30): CaveLand {
  const land = new CaveLand();
  for (const chunk of chunksAround(x, z, reach)) land.learn({ chunk, own: [], others: [] });
  return land;
}
const layerOf = (block: number) => block;
const sidesOf = (shape: THREE.BufferGeometry | null) => (shape?.index?.count ?? 0) / 6;
/** The lamplight at all corners of a layer of blocks. */
function lampAt(shape: THREE.BufferGeometry, block: number): number {
  const { tile, shine } = shape.attributes;
  let most = 0;
  for (let i = 0; i < tile.count; i++) if (tile.getZ(i) === block) most = Math.max(most, shine.getY(i));
  return most;
}

describe("the shape of a chunk", () => {
  // Somewhere in the hills, far from everything that shines.
  const [x, z] = [610, 330];
  const chunk = chunkAt(x, z);
  const { x: left, z: back } = cornerOf(chunk);

  it("has every side that can be seen and no other", () => {
    const land = landAround(x, z);
    const { solid, clear } = chunkShapes(land, chunk, layerOf);
    let sides = 0;
    let small = 0;
    for (let dx = 0; dx < CHUNK_SIDE; dx++) {
      for (let dz = 0; dz < CHUNK_SIDE; dz++) {
        for (let y = 0; y < CAVE_HEIGHT; y++) {
          const [atX, atZ] = [left + dx, back + dz];
          if (!hides(land.blockAt(atX, y, atZ))) continue;
          for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) if (!hides(land.blockAt(atX + a, y + b, atZ + c))) sides++;
          if (y > 0 && !hides(land.blockAt(atX, y - 1, atZ))) sides++;
        }
      }
    }
    const { position } = solid!.attributes;
    for (let first = 0; first < position.count; first += 4) {
      const [a, b] = [0, 1].map((i) => new THREE.Vector3().fromBufferAttribute(position, first + i));
      if (a.distanceTo(b) < 0.9) small++;
    }
    // Grass and flowers are smaller than a block.
    expect(sidesOf(solid) - small).toBe(sides);
    expect(small).toBeLessThan(sides);
    expect(solid!.index!.array.every((corner) => corner < position.count)).toBe(true);
    solid?.dispose();
    clear?.dispose();
  });

  it("gets six more sides for a hole in the stone, and loses them when it is filled", () => {
    const land = landAround(x, z);
    const before = sidesOf(chunkShapes(land, chunk, layerOf).solid);
    const deep = placeAt(left + 10, 5, back + 10);
    const around = land.put(deep, AIR, false);
    expect(around).toBeGreaterThan(0);
    expect(sidesOf(chunkShapes(land, chunk, layerOf).solid)).toBe(before + 6);
    land.put(deep, BLOCK.stone, null);
    expect(sidesOf(chunkShapes(land, chunk, layerOf).solid)).toBe(before);
    expect(land.put(deep, BLOCK.stone, null)).toBe(0);
  });

  it("is lit by a lamp, but not through a wall", () => {
    const land = landAround(x, z);
    // A closed room in the stone with a red wall, and a green one behind it.
    for (let dx = 5; dx <= 9; dx++) for (let y = 4; y <= 6; y++) for (let dz = 5; dz <= 7; dz++) land.put(placeAt(left + dx, y, back + dz), AIR, false);
    for (let y = 4; y <= 6; y++) {
      for (let dz = 5; dz <= 7; dz++) {
        land.put(placeAt(left + 10, y, back + dz), BLOCK.red, false);
        land.put(placeAt(left + 11, y, back + dz), AIR, false);
        land.put(placeAt(left + 12, y, back + dz), BLOCK.green, false);
      }
    }
    const dark = chunkShapes(land, chunk, layerOf).solid!;
    expect(lampAt(dark, BLOCK.red)).toBe(0);
    const lamp = placeAt(left + 6, 5, back + 6);
    expect(land.put(lamp, BLOCK.lamp, true)).toBeGreaterThanOrEqual(10);
    const lit = chunkShapes(land, chunk, layerOf).solid!;
    expect(lampAt(lit, BLOCK.red)).toBeGreaterThan(0.2);
    expect(lampAt(lit, BLOCK.green)).toBe(0);
    land.put(lamp, AIR, false);
    expect(lampAt(chunkShapes(land, chunk, layerOf).solid!, BLOCK.red)).toBe(0);
  });

  it("can be drawn at the outer wall and where the fortress stands", () => {
    for (const [atX, atZ] of [[2, 2], [997, 500], [LANDMARKS.fortress.x, LANDMARKS.fortress.z]]) {
      const { solid } = chunkShapes(landAround(atX, atZ), chunkAt(atX, atZ), layerOf);
      expect(sidesOf(solid)).toBeGreaterThan(400);
      expect(sidesOf(solid)).toBeLessThan(6_000);
    }
  });
});

describe("the figure in the cave", () => {
  const land = landAround(LIFT.x, LIFT.z, 60);

  it("walks out of the lift by itself, and gives up in front of a wall", () => {
    const digger = new Digger(LIFT, "Wioska", randomLook(1));
    let isThere = false;
    digger.goTo({ x: LIFT.x, z: LIFT.z - 5 }, 0.3, () => (isThere = true));
    for (let i = 0; i < 180; i++) digger.tread(1 / 60, land.blockAt);
    expect(isThere).toBe(true);
    expect(digger.isPushed).toBe(false);
    expect(LIFT.z - digger.z).toBeGreaterThan(4);

    // A pillar of the tower is in the way.
    digger.jump({ ...LIFT, x: LIFT.x + 4, z: LIFT.z + 2 });
    isThere = false;
    digger.goTo({ x: LIFT.x - 4, z: LIFT.z + 2 }, 0.3, () => (isThere = true));
    for (let i = 0; i < 240; i++) digger.tread(1 / 60, land.blockAt);
    expect(isThere).toBe(false);
    const at = { ...digger.step };
    for (let i = 0; i < 60; i++) digger.tread(1 / 60, land.blockAt);
    expect(digger.step.x).toBeCloseTo(at.x, 1);
  });

  it("listens to the player at once, and looks up and down only so far", () => {
    const digger = new Digger(LIFT, "Wioska", randomLook(1));
    digger.goTo({ x: LIFT.x, z: LIFT.z - 9 }, 0.3, () => {});
    digger.stick = { x: 0, y: -1 };
    for (let i = 0; i < 60; i++) digger.tread(1 / 60, land.blockAt);
    expect(digger.z).toBeGreaterThan(LIFT.z + CAVE_SPEED * 0.5);
    digger.lookAround(1, 9);
    expect(digger.tilt).toBeLessThan(Math.PI / 2);
    digger.lookAround(0, -99);
    expect(digger.tilt).toBeGreaterThan(-Math.PI / 2);
  });

  it("lands on free ground wherever a jump leads", () => {
    const places = [LANDMARKS.house, LANDMARKS.fortress, ...Array.from({ length: 40 }, (_, i) => surpriseAt(i / 40))];
    for (const building of places) {
      const { x, z } = inFrontOf(building);
      const there = landAround(x, z, 1);
      const y = there.roofAt(Math.floor(x), Math.floor(z));
      expect(hasRoom(there.blockAt, x, y, z), `${x}/${z}`).toBe(true);
      expect([BLOCK.leaves, BLOCK.mushroom]).not.toContain(there.blockAt(Math.floor(x), y - 1, Math.floor(z)));
    }
  });
});

it("draws the lift between the posts of its tower", () => {
  const scene = new THREE.Scene();
  const cabin = new LiftCabin(scene);
  cabin.place(LIFT.x, LIFT.y, LIFT.z, Math.PI, 0);
  const at = new THREE.Vector3();
  cabin.root.traverse((part) => {
    at.setFromMatrixPosition(part.matrixWorld);
    expect(Math.max(Math.abs(at.x - LIFT.x), Math.abs(at.z - LIFT.z))).toBeLessThan(1.5);
  });
  cabin.dispose();
  expect(scene.children).toEqual([]);
});
