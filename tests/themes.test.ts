import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTS, ACT_SECONDS, poseAt } from "@/lib/avatar-moves";
import { ALL_CHOICES } from "@/lib/avatar";
import { KINDS } from "@/lib/pet-care";
import { THEMES, THEME_OF, dyed, parseTheme, repainted, type ThemeId } from "@/lib/themes";
import { BUILDING_IDS, HIGHEST_FLOOR, PLOT_GAP } from "@/lib/village";

const OTHERS = THEMES.filter((theme) => theme !== "classic");
const CREATURES = [0x6fbf73, 0xf2a65a, 0x5fb3d4, 0xe88aa5, 0xf0c94b, 0x9d7fd1];
const partsOf = (hex: number) => [hex >> 16, (hex >> 8) & 255, hex & 255];
const gap = (a: number, b: number) => Math.hypot(...partsOf(a).map((part, i) => part - partsOf(b)[i]));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** A page that came in a style. */
const page = (theme: ThemeId) => ({ documentElement: { dataset: theme === "classic" ? {} : { theme } } });

/** Loads the drawing code on a page in a style. */
async function dressed(theme: ThemeId) {
  vi.resetModules();
  vi.stubGlobal("document", page(theme));
  const [{ THEME }, { createBuilding }, { Part }, { MOST_PARTS }, { AvatarModel }, { CreatureBatch }, { PetKit, PetModel }, shapes] =
    await Promise.all([
      import("@/components/theme/theme"),
      import("@/components/village/village-buildings"),
      import("@/components/village/building-parts"),
      import("@/components/village/village-model"),
      import("@/components/people/avatar-model"),
      import("@/components/shared/creature-figure"),
      import("@/components/pets/pet-model"),
      import("@/components/theme/shapes"),
    ]);
  expect(THEME).toBe(theme);
  return { createBuilding, Part, MOST_PARTS, AvatarModel, CreatureBatch, PetKit, PetModel, shapes };
}

describe("the colours of a style", () => {
  it("are the usual ones for everybody who is at home", () => {
    expect(THEME_OF.home).toBe("classic");
    for (const value of [null, undefined, 3, "barbie", {}, "classic"]) expect(parseTheme(value)).toBe("classic");
    for (const theme of THEMES) expect(parseTheme(theme)).toBe(theme);
    for (const hex of [...CREATURES, 0xa9c88b, 0xfff1d6]) {
      expect([repainted("classic", hex), dyed("classic", hex)]).toEqual([hex, hex]);
    }
  });

  it("turn meadows pink or dark, and leave white and black alone", () => {
    const [r, g, b] = partsOf(repainted("doll", 0xa9c88b));
    expect(r).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(g);
    expect(Math.max(...partsOf(repainted("heroes", 0xa9c88b)))).toBeLessThan(160);
    for (const theme of OTHERS) {
      for (const hex of [0xffffff, 0x1c1b19]) expect([repainted(theme, hex), dyed(theme, hex)]).toEqual([hex, hex]);
    }
  });

  it("are real colours, whatever goes in", () => {
    for (const theme of OTHERS) {
      for (let hex = 0; hex <= 0xffffff; hex += 40_503) {
        for (const other of [repainted(theme, hex), dyed(theme, hex)]) {
          expect(Number.isInteger(other) && other >= 0 && other <= 0xffffff, hex.toString(16)).toBe(true);
        }
      }
    }
  });

  it("keep the creatures apart, almost as far as they usually are", () => {
    const closest = (hues: number[]) => Math.min(...hues.flatMap((hue, i) => hues.slice(i + 1).map((other) => gap(hue, other))));
    for (const theme of OTHERS) {
      expect(closest(CREATURES.map((hex) => dyed(theme, hex))), theme).toBeGreaterThan(closest(CREATURES) * 0.7);
    }
  });

  it("can be read, on the page and on the buttons", () => {
    const css = fs.readFileSync(path.resolve("src/app/globals.css"), "utf8");
    const blocks = css.split(/:root(?:\[data-theme="(\w+)"\])? \{/).slice(1);
    const seen: string[] = [];
    for (let i = 0; i < blocks.length; i += 2) {
      const theme = blocks[i] ?? "classic";
      seen.push(theme);
      const brightness = (name: string) => {
        const [, ...parts] = new RegExp(`--color-${name}: (\\d+) (\\d+) (\\d+);`).exec(blocks[i + 1])!;
        const [r, g, b] = parts.map((part) => {
          const share = Number(part) / 255;
          return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
        });
        return r * 0.2126 + g * 0.7152 + b * 0.0722;
      };
      const contrast = (a: string, b: string) => {
        const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
        return (high + 0.05) / (low + 0.05);
      };
      for (const paper of ["paper", "paper-elevated", "paper-muted"]) {
        expect(contrast("ink", paper), `${theme} ink on ${paper}`).toBeGreaterThan(7);
        expect(contrast("ink-muted", paper), `${theme} ink-muted on ${paper}`).toBeGreaterThan(4.5);
      }
      for (const button of ["sage", "terracotta", "brass"]) {
        expect(contrast("paper", button), `${theme} paper on ${button}`).toBeGreaterThan(3);
      }
    }
    expect(seen).toEqual([...THEMES]);
  });
});

describe("the way to another style", () => {
  it("leads only through the gate of a realm: no button for it stands on the map or among the games", () => {
    const files = fs
      .readdirSync(path.resolve("src"), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file));
    const moving = files.filter((file) => /action: "move"|<RealmPanel/.test(fs.readFileSync(path.resolve("src", file), "utf8")));
    expect(moving.map((file) => path.basename(file))).toEqual(["village-view.tsx"]);
    for (const file of ["components/village/sky-controls.tsx", "app/games/page.tsx", "components/people/walk-controls.tsx"]) {
      expect(fs.readFileSync(path.resolve("src", file), "utf8"), file).not.toMatch(/realm|theme/i);
    }
  });
});

/** The roads of the car game and the lanes, as they are in the usual style. */
const ROADS = [0x8d929c, 0xcaa877, 0x8f86c4, 0xa6a19a];
const LANE = 0xead9b4;

describe("colours that say what to do", () => {
  it("differ so much that a child sees it at once, in every style", async () => {
    for (const theme of THEMES) {
      vi.resetModules();
      vi.stubGlobal("document", page(theme));
      const { LUMPS, NOTE, BOARD } = await import("@/components/theme/signs");
      const [clay, gold, stone, note, board] = [LUMPS.clay, LUMPS.gold, LUMPS.stone, NOTE, BOARD].map((hue) => hue.getHex());
      // Stones must not be pressed, everything else must.
      for (const good of [clay, gold]) expect(gap(good, stone), theme).toBeGreaterThan(55);
      expect(gap(clay, gold), theme).toBeGreaterThan(55);
      for (const road of ROADS) expect(gap(note, repainted(theme, road)), theme).toBeGreaterThan(70);
      expect(gap(board, repainted(theme, LANE)), theme).toBeGreaterThan(110);
    }
  });
});

for (const theme of OTHERS) {
  describe(`everything in the style "${theme}"`, () => {
    it("has buildings that grow, stay on their plot and within the pieces that can be drawn", async () => {
      const { createBuilding, Part, MOST_PARTS } = await dressed(theme);
      const at = new THREE.Vector3();
      for (const id of BUILDING_IDS) {
        let before = 0;
        for (let floor = 1; floor <= HIGHEST_FLOOR; floor++) {
          const { group } = createBuilding(id, floor);
          group.updateMatrixWorld(true);
          const shapes = new Map<string, number>();
          let size = 0;
          group.traverse((part) => {
            if (!(part instanceof Part)) return;
            size += 1 + part.scale.x * part.scale.y * part.scale.z;
            shapes.set(part.shape, (shapes.get(part.shape) ?? 0) + 1);
            at.setFromMatrixPosition(part.matrixWorld);
            expect(Math.max(Math.abs(at.x), Math.abs(at.z)), id).toBeLessThan(PLOT_GAP / 2 - 0.6);
          });
          expect(Math.max(...shapes.values()), id).toBeLessThanOrEqual(MOST_PARTS);
          expect(size, `${id} ${floor}`).toBeGreaterThan(before);
          before = size;
          if (floor === HIGHEST_FLOOR) expect([...shapes.keys()].some((shape) => shape === "heart" || shape === "crystal"), id).toBe(true);
        }
      }
    });

    it("has figures that stand on the ground, and a different one for every outfit", async () => {
      const { AvatarModel } = await dressed(theme);
      const coat = new THREE.MeshBasicMaterial();
      const box = new THREE.Box3();
      const prints = new Set<string>();
      for (let outfit = 0; outfit < ALL_CHOICES.outfit; outfit++) {
        const model = new AvatarModel({ hat: outfit, hair: outfit % 5, hairColor: 0, skin: 0, outfit }, coat);
        model.place(0, 0, 0, poseAt(0, 0, null, 0, 0));
        box.setFromObject(model.root, true);
        expect(box.min.y).toBeGreaterThan(-0.06);
        expect(box.min.y).toBeLessThan(0.05);
        const colors = ((model.root.children[0].children[0] as THREE.Mesh).geometry as THREE.BufferGeometry).attributes.color;
        prints.add([colors.getX(0), colors.getY(0), colors.getZ(0)].map((part) => part.toFixed(3)).join());
        for (const act of ACTS) {
          model.place(0, 0, 0, poseAt(0, 0, act, ACT_SECONDS[act] / 2, 0));
          expect(box.setFromObject(model.root, true).min.y).toBeGreaterThan(-0.08);
        }
        model.dispose();
      }
      expect(prints.size).toBe(ALL_CHOICES.outfit);
    });

    it("has pets for the farm and creatures for everywhere", async () => {
      const { CreatureBatch, PetKit, PetModel } = await dressed(theme);
      const kit = new PetKit();
      KINDS.forEach((kind, id) => {
        const { body, tail } = new PetModel(kit, id, kind).bake();
        expect(body.attributes.color.count).toBe(body.attributes.position.count);
        for (const shape of [body, tail]) shape.dispose();
      });
      kit.dispose();
      const scene = new THREE.Scene();
      const batch = new CreatureBatch(scene, 3);
      expect(scene.children.length).toBeGreaterThan(9);
      batch.begin();
      batch.add({ x: 0, y: 0, z: 0, scale: 1, turn: 0, stride: 0 }, new THREE.Color(0xff0000));
      batch.end();
      for (const mesh of scene.children as THREE.InstancedMesh[]) expect(mesh.count).toBe(1);
      batch.dispose();
    });

    it("has shapes that fit into the same box and are light enough for a phone", async () => {
      const { shapes } = await dressed(theme);
      const faces = (shape: THREE.BufferGeometry) => (shape.index?.count ?? shape.attributes.position.count) / 3;
      const box = new THREE.Box3();
      for (const [name, create] of Object.entries(shapes.BUILDING_SHAPES)) {
        const shape = create();
        box.setFromBufferAttribute(shape.attributes.position as THREE.BufferAttribute);
        for (const side of [box.min.x, box.max.x, box.min.y, box.max.y, box.min.z, box.max.z]) {
          expect(Math.abs(side), name).toBeLessThan(0.82);
        }
        expect(faces(shape), name).toBeLessThan(420);
      }
      // Thousands of these stand in the forest, and hundreds fly around.
      expect(faces(shapes.fir(1.1, 3.2, 5))).toBeLessThanOrEqual(60);
      expect(faces(shapes.heart(1, true))).toBeLessThan(160);
      expect(faces(shapes.crystal())).toBe(8);
    });
  });
}
