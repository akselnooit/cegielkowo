import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import { ARM_IDS, THROW_IDS } from "@/lib/malinka-arms";
import { FIELD, groundHeight } from "@/lib/malinka-ground";
import { SIGHT } from "@/lib/malinka-match";
import { chestOf, headOf } from "@/lib/malinka-shots";
import { TALL, floorAt } from "@/lib/malinka-walking";
import { SKIN_IDS, skinsOf } from "@/lib/skins";
import { THEMES, type ThemeId } from "@/lib/themes";

/** A flat picture that takes every line and shows nothing, because there is no browser here. */
function blankCanvas() {
  const gradient = { addColorStop: () => {} };
  const pen = new Proxy({} as Record<string, unknown>, {
    get: (known, name) => {
      if (name in known) return known[name as string];
      if (name === "measureText") return (text: string) => ({ width: text.length * 8 });
      if (name === "getImageData" || name === "createImageData") return (_x: number, _y: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      return String(name).startsWith("create") ? () => gradient : () => {};
    },
    set: (known, name, value) => {
      known[name as string] = value;
      return true;
    },
  });
  return { width: 1, height: 1, style: {}, getContext: () => pen };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** Loads the drawing code on a page in a style. */
async function dressed(theme: ThemeId) {
  vi.resetModules();
  vi.stubGlobal("document", { documentElement: { dataset: theme === "classic" ? {} : { theme } }, createElement: blankCanvas });
  const [paints, { FighterModel, FIGURE_TOP }, { launcherShape, MUZZLE }, { HillScenery }, { HillGround }] = await Promise.all([
    import("@/components/malinka/hill-paints"),
    import("@/components/malinka/fighter-model"),
    import("@/components/malinka/launcher-models"),
    import("@/components/malinka/hill-scenery"),
    import("@/components/malinka/hill-ground"),
  ]);
  return { ...paints, FighterModel, FIGURE_TOP, launcherShape, MUZZLE, HillScenery, HillGround };
}
const coat = new THREE.MeshBasicMaterial();
const still = { x: 0, y: 0, z: 0, turn: 0, tilt: 0, crouch: 0, speedX: 0, speedZ: 0, stands: true, reloads: false, works: false, skis: "none" as const };
/** Every corner of everything below an object that can be seen, in the world. */
function cornersOf(root: THREE.Object3D): THREE.Vector3[] {
  root.updateMatrixWorld(true);
  const corners: THREE.Vector3[] = [];
  root.traverseVisible((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const { position } = (part.geometry as THREE.BufferGeometry).attributes;
    for (let i = 0; i < position.count; i++) corners.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld));
  });
  return corners;
}
const lowest = (root: THREE.Object3D) => {
  root.parent?.updateMatrixWorld(true);
  return Math.min(...cornersOf(root).map(({ y }) => y));
};
const isSound = (shape: THREE.BufferGeometry) => {
  const { position, color } = shape.attributes;
  return position.count > 0 && (!color || color.count === position.count) && position.array.every(Number.isFinite);
};

describe("a figure in Malinka", () => {
  it("is as big as the rules say, so that one hits what one sees", async () => {
    const { FighterModel, FIGURE_TOP } = await dressed("classic");
    for (const look of [null, randomLook(3), randomLook(8)]) {
      for (const crouch of [0, 1]) {
        const model = new FighterModel(0, look, coat);
        model.take("gale", "launcher-classic");
        for (let i = 0; i < 40; i++) model.place({ ...still, crouch }, 1 / 30, 0);
        model.root.updateMatrixWorld(true);
        const [trunk, legs] = model.root.children;
        const [body, head] = trunk.children as THREE.Mesh[];
        const stance = { x: 0, y: 0, z: 0, crouch };
        for (const [part, goal, slack] of [[head, headOf(stance), 0.1], [body, chestOf(stance), 0.12]] as const) {
          const box = new THREE.Box3().setFromObject(part, true);
          expect(box.containsPoint(new THREE.Vector3(goal.x, goal.y, goal.z)), `${look ? "person" : "robot"} at ${crouch}`).toBe(true);
          const { x, z } = box.getCenter(new THREE.Vector3());
          expect(Math.hypot(x, z), `${look ? "person" : "robot"} at ${crouch}`).toBeLessThan(slack);
        }
        const feet = lowest(legs);
        expect(feet).toBeGreaterThan(-0.08);
        expect(feet).toBeLessThan(0.1);
        const top = Math.max(...cornersOf(head).map(({ y }) => y));
        expect(top).toBeLessThan(FIGURE_TOP + 0.45);
        if (crouch === 1) expect(top).toBeLessThan(TALL.upright);
        model.dispose();
      }
    }
  });

  it("never sinks into the snow, whatever it does", async () => {
    const { FighterModel } = await dressed("classic");
    for (const look of [null, randomLook(5)]) {
      const model = new FighterModel(1, look, coat);
      model.take("shovel", "launcher-classic");
      for (let i = 0; i < 160; i++) {
        const way = (i / 160) * Math.PI * 2;
        model.place({ ...still, speedX: Math.sin(way) * 5, speedZ: Math.cos(way) * 5, crouch: i > 80 ? 1 : 0, works: i > 120 }, 1 / 30, i / 30);
        const feet = lowest(model.root.children[1]);
        expect(feet, `step ${i}`).toBeGreaterThan(-0.12);
        expect(feet, `step ${i}`).toBeLessThan(0.2);
      }
      model.dispose();
    }
  });

  it("shows from afar whether it is a robot or a person, and for which team it plays", async () => {
    const { FighterModel, TEAM_COLORS } = await dressed("classic");
    const share = (look: Parameters<typeof randomLook>[0] | null, team: 0 | 1, isLike: (color: THREE.Color) => boolean) => {
      const model = new FighterModel(team, look === null ? null : randomLook(look), coat);
      const [body] = model.root.children[0].children as THREE.Mesh[];
      const { color } = (body.geometry as THREE.BufferGeometry).attributes;
      const colors = Array.from({ length: color.count }, (_, i) => new THREE.Color().fromBufferAttribute(color, i));
      model.dispose();
      return colors.filter(isLike).length / colors.length;
    };
    const isGrey = ({ r, g, b }: THREE.Color) => Math.max(r, g, b) - Math.min(r, g, b) < 0.12;
    const isOf = (team: 0 | 1) => (color: THREE.Color) => {
      const [own, seen] = [TEAM_COLORS[team].getHSL({ h: 0, s: 0, l: 0 }), color.getHSL({ h: 0, s: 0, l: 0 })];
      return seen.s > 0.5 && Math.abs(own.h - seen.h) < 0.05;
    };
    for (const team of [0, 1] as const) {
      // Robots are made of metal, people wear the padded suit of their team.
      expect(share(null, team, isGrey)).toBeGreaterThan(share(4, team, isGrey) + 0.15);
      expect(share(4, team, isOf(team))).toBeGreaterThan(share(null, team, isOf(team)));
      expect(share(null, team, isOf(team))).toBeGreaterThan(0.3);
      const other = team === 0 ? 1 : 0;
      for (const look of [null, 4]) expect(share(look, team, isOf(other))).toBe(0);
    }
  });
});

describe("launchers", () => {
  it("come in every paint, and the snow leaves them in front", async () => {
    const { launcherShape, MUZZLE } = await dressed("classic");
    const box = new THREE.Box3();
    for (const arm of ARM_IDS) {
      for (const skin of skinsOf("launcher")) expect(isSound(launcherShape(arm, skin)), `${arm} ${skin}`).toBe(true);
      const { position } = launcherShape(arm, "launcher-classic").attributes;
      box.setFromBufferAttribute(position as THREE.BufferAttribute);
      expect(Math.abs(box.max.z - MUZZLE[arm]), arm).toBeLessThan(0.05);
      expect(box.max.x - box.min.x, arm).toBeLessThan(0.36);
    }
    for (const what of [...THROW_IDS, "cannon"] as const) expect(isSound(launcherShape(what, "launcher-classic")), what).toBe(true);
    expect(SKIN_IDS.filter((id) => id.startsWith("launcher-"))).toHaveLength(8);
  });

  it("carry a ball of snow on top, so that nobody takes them for anything else", async () => {
    const { launcherShape } = await dressed("classic");
    for (const arm of ARM_IDS.filter((id) => id !== "shovel")) {
      const { position, color } = launcherShape(arm, "launcher-night").attributes;
      let white = 0;
      for (let i = 0; i < color.count; i++) if (position.getY(i) > 0.08 && Math.min(color.getX(i), color.getY(i), color.getZ(i)) > 0.5) white++;
      expect(white, arm).toBeGreaterThan(40);
    }
  });
});

describe("the hill", () => {
  it("can be drawn in every style and in every weather, and stays light enough for a phone", async () => {
    for (const theme of THEMES) {
      const { HillScenery, HillGround, LIGHTS, TEAM_HEX } = await dressed(theme);
      // Friends and rivals look the same everywhere.
      expect(TEAM_HEX).toEqual([0x2478e0, 0xf07a18]);
      for (const [weather, light] of Object.entries(LIGHTS)) {
        const scene = new THREE.Scene();
        const scenery = new HillScenery(scene, light);
        const ground = new HillGround();
        scene.add(ground.group);
        scenery.screen.show({ wins: [3, 4], line: "1:20", isSpecial: false });
        scenery.cheer();
        for (let i = 0; i < 5; i++) scenery.draw(1 / 30, i / 30, i * 3, [{ x: 0, y: 0, z: 0 }]);
        let [meshes, corners] = [0, 0];
        scene.traverse((part) => {
          if (!(part instanceof THREE.Mesh || part instanceof THREE.LineSegments || part instanceof THREE.Points)) return;
          meshes++;
          const shape = part.geometry as THREE.BufferGeometry;
          const { position } = shape.attributes;
          expect(position.array.every(Number.isFinite), `${theme} ${weather}`).toBe(true);
          corners += (shape.index?.count ?? position.count) * (part instanceof THREE.InstancedMesh ? part.count : 1);
        });
        expect(meshes, `${theme} ${weather}`).toBeLessThan(45);
        expect(corners / 3, `${theme} ${weather}`).toBeLessThan(260_000);
        // Whoever can still be made out has to be in front of the haze.
        expect(light.fog[1]).toBeGreaterThan(SIGHT);
        scenery.dispose();
        ground.dispose();
      }
    }
  });

  it("has its snow where the rules have it", async () => {
    const { HillGround } = await dressed("classic");
    const { group } = new HillGround();
    const ray = new THREE.Raycaster();
    group.updateMatrixWorld(true);
    let worst = 0;
    for (let x = FIELD.left + 2.3; x < FIELD.right; x += 6.1) {
      for (let z = FIELD.back + 2.3; z < FIELD.front; z += 6.1) {
        ray.set(new THREE.Vector3(x, 80, z), new THREE.Vector3(0, -1, 0));
        const [hit] = ray.intersectObject(group, true);
        expect(hit, `${x}, ${z}`).toBeDefined();
        // Over the tunnel the snow of the outrun lies on a deck.
        const floor = floorAt(x, z, hit.point.y + 0.3).y;
        worst = Math.max(worst, Math.min(Math.abs(hit.point.y - groundHeight(x, z)), Math.abs(hit.point.y - floor)));
      }
    }
    expect(worst).toBeLessThan(0.25);
  });
});
