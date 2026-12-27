import * as THREE from "three";
import { flag, put, tree, type Builder, type Hue, type Triple } from "@/components/village/building-parts";
import { themed } from "@/components/theme/theme";
import type { BuildingId } from "@/lib/village";

const FLOWERS: Hue[] = ["red", "gold", "pink", "white", "blue"];

function flower(group: THREE.Object3D, x: number, z: number, hue: Hue): void {
  put(group, "cylinder", "green", [x, 0.2, z], [0.06, 0.4, 0.06]);
  put(group, themed("ball", "heart", "crystal"), hue, [x, 0.45, z], [0.3, themed(0.26, 0.32, 0.44), 0.3]);
}

function pine(group: THREE.Object3D, x: number, z: number, size: number): void {
  put(group, "cylinder", "wood", [x, 0.25 * size, z], [0.22 * size, 0.5 * size, 0.22 * size]);
  put(group, "cone", "green", [x, 1.05 * size, z], [1.2 * size, 1.3 * size, 1.2 * size]);
  put(group, "cone", "green", [x, 1.65 * size, z], [0.85 * size, 1.1 * size, 0.85 * size]);
}

/** A low fence around the whole plot, open in the middle of the front. */
function fence(group: THREE.Object3D, hue: Hue): void {
  put(group, "box", hue, [0, 0.42, -2], [4, 0.1, 0.07]);
  for (const side of [-1, 1]) {
    put(group, "box", hue, [side * 2, 0.42, 0], [0.07, 0.1, 4]);
    put(group, "box", hue, [side * 1.35, 0.42, 2], [1.3, 0.1, 0.07]);
    for (const z of [-2, -0.7, 0.7, 2]) put(group, "box", hue, [side * 2, 0.3, z], [0.13, 0.6, 0.13]);
    put(group, "box", hue, [side * 0.7, 0.3, 2], [0.13, 0.6, 0.13]);
  }
}

/** The small things and the places where something happens. */
export const WORKSHOPS: Record<
  Exclude<
    BuildingId,
    "castle" | "cottage" | "cabin" | "mill" | "farm" | "market" | "fountain" | "tower" | "playground" | "palace" | "barracks" | "range"
  >,
  Builder
> = {
  garden: (group, floor) => {
    put(group, "box", "soil", [0, 0.05, 0], [3.4, 0.1, 3.2]);
    for (let row = 0; row < floor; row++) {
      for (let i = 0; i < 5; i++) flower(group, -1.3 + i * 0.65, 1.2 - row * 0.6, FLOWERS[(row + i) % 5]);
    }
    if (floor >= 5) for (const x of [-1.9, 1.9]) tree(group, x, -1.5, 1);
  },

  trees: (group, floor) => {
    const places: [number, number, number][] = [[0, 0, 1.3], [-1.4, 0.9, 0.9], [1.4, 0.7, 1], [-1.2, -1.2, 1.2], [1.3, -1.2, 1.4]];
    places.slice(0, floor).forEach(([x, z, size], i) => (i % 2 ? tree(group, x, z, size * 1.3) : pine(group, x, z, size)));
    if (floor >= 3) for (const x of [-0.5, 0.45]) {
      put(group, "cylinder", "white", [x, 0.12, 1.5], [0.12, 0.24, 0.12]);
      put(group, "ball", "red", [x, 0.27, 1.5], [0.36, 0.22, 0.36]);
    }
  },

  pond: (group, floor) => {
    const wide = 2.4 + floor * 0.24;
    put(group, "cylinder", "wheat", [0, 0.04, 0], [wide + 0.4, 0.08, wide + 0.4]);
    put(group, "cylinder", "water", [0, 0.07, 0], [wide, 0.08, wide]);
    for (let i = 0; i < floor; i++) {
      const angle = i * 1.9;
      const [x, z] = [Math.cos(angle) * 0.8, Math.sin(angle) * 0.75];
      put(group, "ball", i === 0 ? "white" : "gold", [x, 0.25, z], [0.5, 0.3, 0.34]);
      put(group, "ball", i === 0 ? "white" : "gold", [x + 0.2, 0.47, z], [0.24, 0.24, 0.24]);
      put(group, "cone", "terracotta", [x + 0.36, 0.46, z], [0.1, 0.16, 0.1], [0, 0, -Math.PI / 2]);
    }
    if (floor >= 2) for (const x of [-0.35, 0, 0.3]) put(group, "cylinder", "green", [x - 1.4, 0.45, -1], [0.06, 0.9, 0.06]);
    if (floor >= 4) put(group, "box", "wood", [1.5, 0.2, 0.6], [1.5, 0.08, 0.6]);
    if (floor >= 5) tree(group, -1.8, 1.4, 1.1);
  },

  petfarm: (group, floor) => {
    fence(group, floor >= 4 ? "white" : "wood");
    const kennels: [number, Hue][] = [[-1.2, "red"], [0, "blue"], [1.2, "gold"]];
    kennels.slice(0, Math.min(3, floor)).forEach(([x, roof]) => {
      put(group, "box", "wall", [x, 0.4, -1.35], [0.95, 0.8, 0.9]);
      put(group, "roof", roof, [x, 1.05, -1.35], [1.25, 0.55, 1.2]);
      put(group, "ball", "door", [x, 0.32, -0.92], [0.46, 0.6, 0.12]);
    });
    put(group, "cylinder", "blue", [1.45, 0.08, 1.45], [0.5, 0.16, 0.5]);
    if (floor >= 4) put(group, "ball", "red", [-1.5, 0.16, 1.4], [0.32, 0.32, 0.32]);
    if (floor >= 5) for (const x of [-0.7, 0.7]) flag(group, x, 0.6, 2, "pink");
  },

  brickworks: (group, floor) => {
    put(group, "box", "terracotta", [-0.4, 0.75, -0.5], [2.4, 1.5, 1.9]);
    put(group, "roof", "coal", [-0.4, 1.85, -0.5], [2.8, 0.8, 2.3]);
    put(group, "box", "door", [-0.4, 0.5, 0.47], [0.8, 1, 0.06]);
    const tall = 1.8 + floor * 0.35;
    put(group, "cylinder", "red", [1.35, tall / 2, -0.9], [0.62, tall, 0.62]);
    put(group, "cylinder", "white", [1.35, tall - 0.25, -0.9], [0.66, 0.2, 0.66]);
    // The more steps, the bigger the pile of bricks in the yard.
    for (let i = 0; i < floor * 2; i++) {
      const layer = Math.floor(i / 4);
      put(group, "box", i % 3 ? "terracotta" : "red", [0.2 + (i % 4) * 0.48, 0.13 + layer * 0.24, 1.35], [0.44, 0.22, 0.34]);
    }
    if (floor >= 3) {
      put(group, "ball", "coal", [-1.5, 0.3, 1.3], [0.4, 0.6, 0.6]);
      put(group, "box", "wood", [-1.5, 0.55, 1.3], [0.9, 0.35, 0.6]);
    }
    if (floor >= 5) flag(group, -0.4, 2.1, -0.5, "gold");
  },

  icecream: (group, floor) => {
    put(group, "box", "white", [0, 0.6, -0.2], [2, 1.2, 1.3]);
    put(group, "box", "pink", [0, 1.35, 0.1], [2.4, 0.14, 1.9], [0.12, 0, 0]);
    put(group, "box", "blue", [0, 0.75, 0.47], [1.5, 0.5, 0.06]);
    const scoops: Hue[] = ["pink", "wheat", "water", "leaf"];
    put(group, "cone", "wheat", [0, 1.9, -0.2], [0.7, 1, 0.7], [Math.PI, 0, 0]);
    scoops.slice(0, floor).forEach((hue, i) => {
      put(group, "ball", hue, [0, 2.5 + i * 0.36, -0.2], [0.8 - i * 0.1, 0.6, 0.8 - i * 0.1]);
    });
    if (floor >= 3) for (const x of [-1.4, 1.4]) {
      put(group, "cylinder", "white", [x, 0.6, 1.3], [0.07, 1.2, 0.07]);
      put(group, "cone", x < 0 ? "red" : "blue", [x, 1.35, 1.3], [1.3, 0.4, 1.3]);
      put(group, "cylinder", "wood", [x, 0.42, 1.3], [0.7, 0.07, 0.7]);
    }
    if (floor >= 5) for (const x of [-1.9, 1.9]) tree(group, x, -1.2, 1.1);
  },

  // The lift inside leads down to the cave, so the way to the door stays free.
  mine: (group, floor, spinners) => {
    put(group, "ball", "darkStone", [0, 0.7, -0.6], [3.4, 3 + floor * 0.2, 2.6]);
    put(group, "ball", "stone", [-1.2, 0.4, -0.4], [1.8, 1.8, 2]);
    put(group, "ball", "coal", [0, 0.6, 0.55], [1.1, 1.4, 0.6]);
    for (const x of [-0.6, 0.6]) put(group, "box", "wood", [x, 0.65, 0.85], [0.18, 1.3, 0.18]);
    put(group, "box", "wood", [0, 1.35, 0.85], [1.6, 0.2, 0.22]);
    for (const x of [1.05, 1.55]) put(group, "box", "darkStone", [x, 0.04, 1.4], [0.07, 0.06, 1.4]);
    const top = 2.35 + floor * 0.1;
    for (const x of [-0.5, 0.5]) put(group, "box", "wood", [x * 1.5, top, -0.5], [0.14, 1.5, 0.14], [0, 0, x * 0.55]);
    const wheel = new THREE.Group();
    wheel.position.set(0, top + 0.6, -0.5);
    put(wheel, "ring", "red", [0, 0, 0], [0.95, 0.95, 1.4]);
    for (const turn of [0, Math.PI / 2]) put(wheel, "box", "wood", [0, 0, 0], [0.9, 0.07, 0.07], [0, 0, turn]);
    group.add(wheel);
    spinners.push({ part: wheel, axis: "z", speed: 1.1 });
    if (floor >= 2) {
      put(group, "box", "blue", [1.3, 0.35, 1.55], [0.7, 0.4, 0.8]);
      put(group, "ball", "gold", [1.3, 0.58, 1.55], [0.6, 0.4, 0.7]);
    }
    const veins: Triple[] = [[1, 1.5, 0.3], [-0.9, 1.25, 0.45], [1.4, 0.7, 0.3], [0.2, 2, 0]];
    veins.slice(0, floor - 1).forEach((at) => put(group, "ball", "gold", at, [0.34, 0.34, 0.34]));
    if (floor >= 4) for (const x of [-1.6, 1.6]) {
      put(group, "cylinder", "wood", [x, 0.6, 1.5], [0.09, 1.2, 0.09]);
      put(group, "ball", "gold", [x, 1.25, 1.5], [0.3, 0.3, 0.3]);
    }
    if (floor >= 5) flag(group, 0, 2.2, -0.6, "gold");
  },

  treehouse: (group, floor) => {
    put(group, "cylinder", "wood", [0, 1, 0], [0.7, 2, 0.7]);
    for (const [x, y, z] of [[-0.9, 3, -0.5], [0.9, 3.1, -0.5], [0, 3.6, -0.6]]) put(group, "ball", "leaf", [x, y, z], [1.7, 1.4, 1.5]);
    put(group, "cylinder", "wood", [0, 1.65, 0.2], [2.3, 0.12, 2.3]);
    put(group, "box", "wheat", [0, 2.1, 0.3], [1.2, 0.85, 1]);
    put(group, "roof", "red", [0, 2.75, 0.3], [1.6, 0.6, 1.4]);
    put(group, "box", "door", [0, 2, 0.82], [0.36, 0.62, 0.05]);
    if (floor >= 2) for (let i = 0; i < 5; i++) put(group, "box", "wood", [0.75, 0.2 + i * 0.32, 1.25], [0.5, 0.07, 0.08]);
    if (floor >= 3) put(group, "box", "blue", [-1.25, 0.85, 0.9], [0.45, 0.07, 2], [0.95, 0, 0]);
    if (floor >= 4) {
      for (const x of [1.35, 1.95]) put(group, "box", "white", [x, 0.95, -0.3], [0.04, 1.3, 0.04]);
      put(group, "box", "wood", [1.6, 1.6, -0.3], [1, 0.1, 0.1]);
      put(group, "box", "gold", [1.65, 0.32, -0.3], [0.75, 0.08, 0.32]);
    }
    if (floor >= 5) flag(group, 0, 3, 0.3, "gold");
  },

  bakery: (group, floor) => {
    const tall = floor >= 3 ? 2 : 1.4;
    put(group, "box", "wheat", [0, tall / 2, -0.3], [2.4, tall, 1.8]);
    put(group, "roof", "wood", [0, tall + 0.45, -0.3], [2.8, 0.9, 2.2]);
    put(group, "box", "water", [-0.5, 0.75, 0.62], [0.9, 0.6, 0.06]);
    put(group, "box", "door", [0.65, 0.5, 0.62], [0.55, 1, 0.06]);
    put(group, "box", "red", [-0.5, 1.2, 0.85], [1.2, 0.08, 0.6], [0.35, 0, 0]);
    if (floor >= 2) {
      put(group, "box", "wood", [-1, 0.35, 1.5], [1.5, 0.12, 0.6]);
      for (const x of [-1.45, -1, -0.55]) put(group, "ball", "terracotta", [x, 0.52, 1.5], [0.36, 0.26, 0.5]);
    }
    if (floor >= 3) put(group, "cylinder", "stone", [0.8, tall + 0.7, -0.7], [0.36, 1, 0.36]);
    if (floor >= 4) put(group, "ring", "terracotta", [0, tall + 0.2, 0.9], [0.9, 0.9, 1.8]);
    if (floor >= 5) for (const x of [-1.75, 1.75]) tree(group, x, -0.4, 1.1);
  },

  school: (group, floor) => {
    const tall = floor >= 3 ? 2.2 : 1.3;
    put(group, "box", "terracotta", [0, tall / 2, -0.4], [3.4, tall, 1.6]);
    put(group, "roof", "blue", [0, tall + 0.4, -0.4], [3.8, 0.8, 2]);
    put(group, "box", "door", [0, 0.5, 0.42], [0.7, 1, 0.06]);
    for (const x of [-1.3, -0.75, 0.75, 1.3]) {
      put(group, "box", "white", [x, 0.75, 0.42], [0.4, 0.5, 0.06]);
      if (floor >= 3) put(group, "box", "white", [x, 1.65, 0.42], [0.4, 0.5, 0.06]);
    }
    if (floor >= 2) flag(group, -1.7, 0.2, 1.4, "red");
    if (floor >= 4) {
      put(group, "box", "wall", [0, tall + 0.8, -0.4], [0.8, 1, 0.8]);
      put(group, "roof", "blue", [0, tall + 1.55, -0.4], [1.1, 0.6, 1.1]);
      put(group, "ball", "gold", [0, tall + 0.85, 0.05], [0.4, 0.4, 0.14]);
    }
    if (floor >= 5) for (const x of [0.9, 1.7]) tree(group, x, 1.4, 1);
  },

  lighthouse: (group, floor, spinners) => {
    put(group, "cylinder", "stone", [0, 0.15, 0], [2.6, 0.3, 2.6]);
    const rings = 2 + floor;
    for (let i = 0; i < rings; i++) {
      const wide = 1.4 - i * 0.09;
      put(group, "cylinder", i % 2 ? "red" : "white", [0, 0.55 + i * 0.5, 0], [wide, 0.5, wide]);
    }
    const top = 0.3 + rings * 0.5;
    put(group, "cylinder", "coal", [0, top + 0.06, 0], [1.2, 0.12, 1.2]);
    put(group, "cylinder", "gold", [0, top + 0.35, 0], [0.6, 0.5, 0.6]);
    put(group, "cone", "red", [0, top + 0.8, 0], [1, 0.5, 1]);
    put(group, "box", "door", [0, 0.65, 0.7], [0.4, 0.7, 0.08]);
    if (floor >= 3) {
      const beam = new THREE.Group();
      beam.position.set(0, top + 0.35, 0);
      put(beam, "box", "gold", [0, 0, 0], [2.2, 0.12, 0.2]);
      group.add(beam);
      spinners.push({ part: beam, axis: "y", speed: 1.2 });
    }
    if (floor >= 4) for (const [x, z] of [[-1.7, 1.3], [1.6, 1.4], [1.7, -1.2]]) put(group, "ball", "darkStone", [x, 0.2, z], [0.8, 0.5, 0.7]);
    if (floor >= 5) {
      put(group, "box", "wood", [-1.3, 0.2, 1.7], [1.2, 0.25, 0.5]);
      put(group, "cone", "white", [-1.3, 0.85, 1.7], [0.8, 1.1, 0.1]);
    }
  },

  ferriswheel: (group, floor, spinners) => {
    const wide = 2.4 + floor * 0.26;
    const middle = wide / 2 + 0.7;
    for (const z of [-0.45, 0.45]) {
      for (const side of [-1, 1]) {
        put(group, "box", "blue", [side * 0.6, middle / 2, z], [0.14, middle * 1.1, 0.12], [0, 0, side * 0.42]);
      }
    }
    const wheel = new THREE.Group();
    wheel.position.set(0, middle, 0);
    put(wheel, "ring", "red", [0, 0, 0], [wide, wide, 1.4]);
    put(wheel, "ball", "gold", [0, 0, 0], [0.4, 0.4, 1]);
    const cabins = 3 + floor;
    for (let i = 0; i < cabins; i++) {
      const angle = (i * Math.PI * 2) / cabins;
      const [x, y] = [Math.cos(angle) * (wide / 2), Math.sin(angle) * (wide / 2)];
      put(wheel, "box", "white", [x / 2, y / 2, 0], [wide / 2, 0.06, 0.06], [0, 0, angle]);
      put(wheel, "ball", FLOWERS[i % 5], [x, y, 0], [0.55, 0.55, 0.6]);
    }
    group.add(wheel);
    spinners.push({ part: wheel, axis: "z", speed: 0.35 });
    if (floor >= 3) {
      put(group, "box", "wall", [1.6, 0.4, 1.3], [0.8, 0.8, 0.7]);
      put(group, "roof", "red", [1.6, 1, 1.3], [1.1, 0.45, 1]);
    }
    if (floor >= 5) for (const x of [-1.9, 1.9]) flag(group, x, 0.2, -1.4, "gold");
  },

  rocket: (group, floor) => {
    put(group, "cylinder", "darkStone", [0, 0.1, 0], [3, 0.2, 3]);
    const tall = 1.4 + floor * 0.34;
    put(group, "cylinder", "white", [0, 0.6 + tall / 2, 0], [1.1, tall, 1.1]);
    put(group, "cone", "red", [0, 1.1 + tall, 0], [1.1, 1, 1.1]);
    put(group, "cone", "coal", [0, 0.45, 0], [1, 0.6, 1]);
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
      put(group, "box", "red", [Math.cos(angle) * 0.7, 0.75, Math.sin(angle) * 0.7], [0.6, 0.9, 0.1], [0, -angle, 0]);
    }
    for (let i = 0; i < Math.min(3, floor); i++) put(group, "ball", "water", [0, 1.3 + i * 0.55, 0.5], [0.36, 0.36, 0.2]);
    if (floor >= 3) {
      put(group, "box", "terracotta", [-1.2, 1.5, -0.3], [0.3, 3, 0.3]);
      for (const y of [1, 2, 2.8]) put(group, "box", "terracotta", [-0.8, y, -0.3], [0.7, 0.1, 0.12]);
    }
    if (floor >= 4) for (const x of [-1.3, 1.3]) put(group, "ball", "gold", [x, 0.4, 1.3], [0.32, 0.32, 0.32]);
    if (floor >= 5) {
      put(group, "ring", "gold", [0, 1 + tall * 0.75, 0], [1.4, 1.4, 1.4], [Math.PI / 2, 0, 0]);
      flag(group, 1.6, 0.2, -1, "blue");
    }
  },
};
