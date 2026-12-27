import * as THREE from "three";
import { themed } from "@/components/theme/theme";
import { flag, put, tree, type Builder, type Hue } from "@/components/village/building-parts";

/** A round shield with a boss, leaning against a wall. */
function shield(group: THREE.Object3D, x: number, y: number, z: number, hue: Hue): void {
  put(group, "cylinder", hue, [x, y, z], [0.5, 0.08, 0.5], [Math.PI / 2, 0, 0]);
  put(group, "ball", "gold", [x, y, z + 0.05], [0.18, 0.18, 0.12]);
}

/** A slim tower with a pointed roof and a golden ball on it. */
function spire(group: THREE.Object3D, x: number, z: number, height: number, roof: Hue): void {
  put(group, "cylinder", "white", [x, height / 2, z], [0.72, height, 0.72]);
  put(group, "cylinder", "gold", [x, height, z], [0.84, 0.1, 0.84]);
  put(group, "cone", roof, [x, height + 0.75, z], [0.98, 1.4, 0.98]);
  put(group, "box", "water", [x, height * 0.72, z + 0.36], [0.2, 0.36, 0.05]);
}

/** A round target of three rings that looks to the front. */
function target(group: THREE.Object3D, x: number, y: number, z: number, size: number, middle: Hue = "red"): void {
  const rings: [Hue, number][] = [[middle, 1], ["white", 0.7], [middle, 0.38]];
  rings.forEach(([hue, share], i) => put(group, "cylinder", hue, [x, y, z + i * 0.03], [size * share, 0.06, size * share], [Math.PI / 2, 0, 0]));
}

/** The buildings that lead somewhere else: two of them open another realm, and one the ski jump. */
export const GATE_BUILDERS: Record<"palace" | "barracks" | "range", Builder> = {
  // A long house of dark stone, and more and more of a training ground in front of it.
  barracks: (group, floor) => {
    put(group, "box", "darkStone", [0, 0.6, -0.9], [3.4, 1.2, 1.5]);
    put(group, "roof", "terracotta", [0, 1.6, -0.9], [3.8, 0.85, 1.9]);
    put(group, "box", "door", [0, 0.48, -0.13], [0.7, 0.96, 0.08]);
    for (const [x, hue] of [[-1.1, "red"], [1.1, "blue"]] as const) shield(group, x, 0.72, -0.1, hue);
    if (floor >= 2) {
      // A dummy made of straw to practise on.
      put(group, "cylinder", "wood", [-1.35, 0.55, 1.1], [0.12, 1.1, 0.12]);
      put(group, "ball", "wheat", [-1.35, 0.85, 1.1], [0.55, 0.7, 0.45]);
      put(group, "ball", "wheat", [-1.35, 1.35, 1.1], [0.36, 0.36, 0.36]);
      put(group, "box", "wood", [-1.35, 0.95, 1.1], [1.1, 0.1, 0.1]);
      put(group, "cylinder", "red", [-1.35, 0.85, 1.34], [0.3, 0.05, 0.3], [Math.PI / 2, 0, 0]);
    }
    if (floor >= 3) {
      // A rack with swords.
      put(group, "box", "wood", [1.35, 0.4, 1], [1.3, 0.12, 0.3]);
      put(group, "box", "wood", [1.35, 0.85, 0.9], [1.3, 0.1, 0.1]);
      for (const x of [0.95, 1.35, 1.75]) {
        put(group, "box", "stone", [x, 0.95, 1.05], [0.1, 1, 0.05], [-0.12, 0, 0]);
        put(group, "box", "gold", [x, 0.52, 1.1], [0.28, 0.07, 0.08]);
      }
    }
    if (floor >= 4) {
      for (const x of [-1.75, 1.75]) {
        put(group, "cylinder", "stone", [x, 1.15, -1.5], [0.95, 2.3, 0.95]);
        put(group, "cone", "red", [x, 2.75, -1.5], [1.25, 0.95, 1.25]);
        flag(group, x, 3.1, -1.5, x < 0 ? "red" : "blue");
      }
    }
    if (floor >= 5) {
      put(group, "cylinder", "gold", [0, 0.06, 1.25], [1.5, 0.12, 1.5]);
      put(group, "box", "stone", [0, 1.05, 1.25], [0.22, 1.7, 0.1]);
      put(group, "box", "gold", [0, 0.62, 1.25], [0.75, 0.14, 0.18]);
      put(group, "cone", "stone", [0, 2.05, 1.25], [0.24, 0.35, 0.12]);
      shield(group, 0, 1.55, -0.05, "gold");
    }
  },

  // White walls, pink roofs, and a new tower for every step.
  palace: (group, floor) => {
    put(group, "box", "white", [0, 0.75, -0.6], [2.4, 1.5, 1.6]);
    put(group, "box", "gold", [0, 1.52, -0.6], [2.5, 0.1, 1.7]);
    put(group, "box", "door", [0, 0.55, 0.22], [0.66, 1.1, 0.08]);
    for (const x of [-0.75, 0.75]) put(group, "box", "water", [x, 0.85, 0.22], [0.34, 0.6, 0.06]);
    put(group, "roof", "pink", [0, 2.02, -0.6], [2.3, 0.95, 1.6]);
    spire(group, -1.45, 0.05, 1.9, "violet");
    if (floor >= 2) spire(group, 1.45, 0.05, 1.9, "violet");
    if (floor >= 3) {
      for (const [i, z] of [0.5, 0.8, 1.1].entries()) put(group, "box", "white", [0, 0.24 - i * 0.08, z], [1.3 + i * 0.25, 0.1, 0.34]);
      for (const x of [-1.25, 1.25]) {
        for (const [i, z] of [1.2, 1.8].entries()) {
          put(group, "ball", "leaf", [x, 0.22, z], [0.6, 0.42, 0.6]);
          put(group, themed("ball", "heart", "crystal"), i ? "gold" : "pink", [x, 0.5, z], [0.26, 0.26, 0.26]);
        }
      }
    }
    if (floor >= 4) for (const x of [-1.1, 1.1]) spire(group, x, -1.55, 2.6, "pink");
    if (floor >= 5) {
      put(group, "cylinder", "white", [0, 2.6, -0.9], [1, 1.5, 1]);
      put(group, "cylinder", "gold", [0, 3.35, -0.9], [1.14, 0.12, 1.14]);
      put(group, "cone", "pink", [0, 4.15, -0.9], [1.3, 1.6, 1.3]);
      put(group, "ball", "gold", [0, 5, -0.9], [0.26, 0.26, 0.26]);
      for (const x of [-2, 2]) tree(group, x, 1.5, 0.9);
    }
  },

  // A hut with snow on its roof and targets, and behind it more and more of the ski jump one gets to.
  range: (group, floor) => {
    put(group, "box", "wood", [0, 0.65, -0.5], [3.2, 1.3, 1.7]);
    put(group, "roof", "white", [0, 1.66, -0.5], [3.5, 0.78, 2]);
    put(group, "box", "door", [-0.9, 0.48, 0.38], [0.62, 0.96, 0.08]);
    put(group, "box", "coal", [0.55, 0.86, 0.36], [1.3, 0.5, 0.06]);
    put(group, "box", "wheat", [0.55, 0.56, 0.46], [1.5, 0.1, 0.3]);
    put(group, "cylinder", "wood", [1.5, 0.35, 1.7], [0.1, 0.7, 0.1]);
    target(group, 1.5, 0.95, 1.7, 0.85);
    if (floor >= 2) {
      put(group, "cylinder", "wood", [0.35, 0.25, 1.9], [0.1, 0.5, 0.1]);
      target(group, 0.35, 0.72, 1.9, 0.65, "blue");
      for (const [x, y, z] of [[-1.75, 0.16, 1.5], [-1.35, 0.16, 1.62], [-1.55, 0.44, 1.55]]) put(group, "ball", "white", [x, y, z], [0.38, 0.36, 0.38]);
    }
    if (floor >= 3) {
      put(group, "box", "stone", [-1.85, 1.5, -2], [0.5, 3, 0.6]);
      put(group, "box", "red", [-1.85, 3.15, -2], [0.72, 0.4, 0.8]);
      put(group, "box", "white", [-0.45, 2.42, -2], [2.7, 0.14, 0.62], [0, 0, -0.42]);
      put(group, "cylinder", "stone", [0.1, 1.05, -2], [0.16, 2.1, 0.16]);
      put(group, "box", "white", [1.65, 0.62, -2], [1.7, 0.3, 1], [0, 0, -0.62]);
    }
    if (floor >= 4) {
      for (const [x, tall] of [[-2.3, 3.6], [2.3, 1.7]]) {
        put(group, "cylinder", "darkStone", [x, tall / 2, -1.25], [0.14, tall, 0.14]);
        put(group, "box", "darkStone", [x, tall, -1.25], [0.12, 0.1, 0.6]);
      }
      put(group, "cylinder", "coal", [0, 2.65, -1.25], [0.04, 4.98, 0.04], [0, 0, 1.18]);
      for (const x of [-1.4, 0, 1.4]) put(group, "box", "gold", [x, 2.35 - x * 0.41, -1.25], [0.36, 0.26, 0.3]);
    }
    if (floor >= 5) {
      target(group, 0, 2.55, 0.1, 1.15, "gold");
      flag(group, -2.1, 0.2, 0.9, "red");
      flag(group, 2, 0.2, 0.6, "white");
      put(group, "cone", "pine", [-2.3, 0.7, 0.1], [0.8, 1.4, 0.8]);
    }
  },
};
