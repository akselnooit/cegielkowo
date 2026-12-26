import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { AvatarModel, HEAD_TOP } from "@/components/people/avatar-model";
import { Walker } from "@/components/people/walker";
import { villageObstacles } from "@/components/village/obstacles";
import { ALL_CHOICES, LOOK_PARTS, randomLook, type Look } from "@/lib/avatar";
import { ACT_SECONDS, poseAt, type MoveId } from "@/lib/avatar-moves";
import { BUILDING_IDS, PLOT_GAP, SIDE, fullPrice, placeOf, type BuildingId, type Site } from "@/lib/village";
import { BODY, WALK_SPEED, type Obstacle } from "@/lib/walking";
import { VILLAGE_EDGE } from "@/lib/world";

const coat = new THREE.MeshBasicMaterial();
const plain: Look = { hat: 0, hair: 0, hairColor: 0, skin: 0, outfit: 0 };
const finished = (plot: number, building: BuildingId): Site => ({ plot, building, bricks: fullPrice(building), gathered: 0 });
const middle = { x: 0, z: 0 };
const gapTo = ({ x, z }: { x: number; z: number }, { left, right, back, front }: Obstacle) =>
  Math.hypot(x - Math.min(right, Math.max(left, x)), z - Math.min(front, Math.max(back, z)));

describe("the figure of a player", () => {
  it("can be drawn with every choice, and every choice looks different", () => {
    for (const part of LOOK_PARTS) {
      const seen = new Set<string>();
      for (let choice = 0; choice < ALL_CHOICES[part]; choice++) {
        const model = new AvatarModel({ ...plain, [part]: choice }, coat);
        let print = "";
        model.root.traverse((piece) => {
          if (!(piece instanceof THREE.Mesh)) return;
          const { position, color } = (piece.geometry as THREE.BufferGeometry).attributes;
          expect(color.count).toBe(position.count);
          let sum = 0;
          for (let i = 0; i < color.count; i++) sum += color.getX(i) * 7 + color.getY(i) * 3 + color.getZ(i) + position.getY(i);
          print += `${position.count}/${sum.toFixed(1)} `;
        });
        seen.add(print);
        model.dispose();
      }
      expect(seen.size, part).toBe(ALL_CHOICES[part]);
    }
  });

  it("stands on the ground, is as tall as its name plate expects, and never sinks in while it moves", () => {
    const model = new AvatarModel(plain, coat);
    const box = new THREE.Box3();
    model.place(3, -2, 1, poseAt(0, 0, null, 0, 0));
    box.setFromObject(model.root, true);
    expect(box.min.y).toBeGreaterThan(-0.02);
    expect(box.min.y).toBeLessThan(0.05);
    expect(Math.abs(box.max.y - HEAD_TOP)).toBeLessThan(0.12);
    expect(box.getCenter(new THREE.Vector3()).x).toBeCloseTo(3, 0);
    // Greetings, dances and attacks alike.
    for (const act of Object.keys(ACT_SECONDS) as MoveId[]) {
      for (let t = 0; t < ACT_SECONDS[act]; t += 0.05) {
        model.place(0, 0, 0, poseAt(0, 0, act, t, 0));
        expect(box.setFromObject(model.root, true).min.y, `${act} at ${t.toFixed(2)}`).toBeGreaterThan(-0.06);
      }
    }
    model.dispose();
  });
});

describe("what somebody of a realm holds", () => {
  it("is in the hand, does not reach into the ground while they walk, and nobody else has it", () => {
    const parts = (tool: "sword" | "wand" | null) => {
      const model = new AvatarModel(plain, coat, tool);
      const box = new THREE.Box3();
      for (let stride = 0; stride < 7; stride += 0.4) {
        model.place(0, 0, 0, poseAt(stride, 1, null, 0, 0));
        expect(box.setFromObject(model.root, true).min.y).toBeGreaterThan(-0.06);
      }
      let points = 0;
      model.root.traverse((piece) => {
        if (piece instanceof THREE.Mesh) points += (piece.geometry as THREE.BufferGeometry).attributes.position.count;
      });
      model.dispose();
      return points;
    };
    const [none, sword, wand] = [parts(null), parts("sword"), parts("wand")];
    expect(sword).toBeGreaterThan(none);
    expect(wand).toBeGreaterThan(none);
  });
});

describe("walls in a village", () => {
  const everything = Array.from({ length: SIDE * SIDE }, (_, plot) => finished(plot, BUILDING_IDS[plot % BUILDING_IDS.length]));

  it("never stand on a path, so that one can go everywhere", () => {
    const walls = villageObstacles(everything, middle);
    expect(walls.length).toBeGreaterThan(100);
    let closest = Infinity;
    for (let line = 0; line <= SIDE; line++) {
      const across = (line - SIDE / 2) * PLOT_GAP;
      for (let along = -VILLAGE_EDGE; along <= VILLAGE_EDGE; along += 0.4) {
        for (const wall of walls) {
          closest = Math.min(closest, gapTo({ x: across, z: along }, wall), gapTo({ x: along, z: across }, wall));
        }
      }
    }
    expect(closest).toBeGreaterThan(BODY);
  });

  it("stop somebody at a house, but not at flowers or a construction site", () => {
    const walk = (village: Site[]) => {
      const { x, z } = placeOf(40);
      const walker = new Walker({ x, z: z + PLOT_GAP / 2, heading: Math.PI }, "", randomLook(1));
      walker.stick = { x: 0, y: 1 };
      const walls = villageObstacles(village, middle);
      for (let i = 0; i < 60 * 3; i++) walker.move(1 / 60, walls);
      return walker.z;
    };
    const free = walk([]);
    expect(free).toBeLessThan(-WALK_SPEED * 1.8);
    expect(walk([finished(40, "cottage")])).toBeGreaterThan(0.8);
    expect(walk([finished(40, "castle")])).toBeGreaterThan(0.8);
    expect(walk([{ plot: 40, building: "castle", bricks: 0, gathered: 0 }])).toBeCloseTo(free);
    expect(walk([{ plot: 40, building: "garden", bricks: 5, gathered: 0 }])).toBeCloseTo(free);
  });
});

describe("walking with the stick", () => {
  const start = () => new Walker({ x: 0, z: 0, heading: 0 }, "", randomLook(1));
  const go = (walker: Walker, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) walker.move(1 / 60, []);
  };

  it("goes where the finger points, as seen from behind", () => {
    const ahead = start();
    ahead.stick = { x: 0, y: 1 };
    go(ahead, 1);
    expect(ahead.z).toBeGreaterThan(3);
    expect(Math.abs(ahead.x)).toBeLessThan(0.01);
    const right = start();
    right.stick = { x: 1, y: 0 };
    go(right, 0.5);
    // Whoever looks along +z has the right hand on the side of -x.
    expect(right.x).toBeLessThan(-1);
    const slow = start();
    slow.stick = { x: 0, y: 0.4 };
    go(slow, 1);
    expect(slow.z).toBeLessThan(ahead.z * 0.5);
  });

  it("stops soon after the finger is gone, and the camera ends up behind the back", () => {
    const walker = start();
    walker.stick = { x: 1, y: 0.2 };
    go(walker, 0.4);
    walker.stick = { x: 0, y: 1 };
    go(walker, 3);
    expect(Math.abs(Math.sin(walker.turn - walker.heading))).toBeLessThan(0.05);
    walker.stick = null;
    go(walker, 1);
    expect(walker.speed).toBe(0);
  });

  it("ends a move that needs both feet, but not a greeting", () => {
    const walker = start();
    walker.start("jacks");
    walker.stick = { x: 0, y: 1 };
    go(walker, 0.1);
    expect(walker.figure.act).toBeNull();
    walker.start("wave");
    go(walker, 0.5);
    expect(walker.figure.act?.id).toBe("wave");
    go(walker, ACT_SECONDS.wave);
    expect(walker.figure.act).toBeNull();
  });
});
