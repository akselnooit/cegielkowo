import * as THREE from "three";
import { dressBuilding } from "@/components/theme/dress-up";
import { flag, put, tree, type Builder, type Hue, type Spinner, type Triple } from "@/components/village/building-parts";
import { GATE_BUILDERS } from "@/components/village/village-gates";
import { WORKSHOPS } from "@/components/village/village-workshops";
import type { BuildingId } from "@/lib/village";

export interface BuiltHouse {
  group: THREE.Group;
  spinners: Spinner[];
}

function house(roof: Hue, garden: Hue): Builder {
  return (group, floor) => {
    const tall = floor >= 3 ? 2.1 : 1.3;
    put(group, "box", "wall", [0, tall / 2, 0], [2.1, tall, 1.8]);
    put(group, "roof", roof, [0, tall + 0.55, 0], [2.5, 1.1, 2.2]);
    put(group, "box", "door", [0, 0.42, 0.92], [0.5, 0.84, 0.06]);
    for (const x of [-0.68, 0.68]) {
      put(group, "box", "water", [x, 0.72, 0.92], [0.4, 0.4, 0.06]);
      if (floor >= 3) put(group, "box", "water", [x, 1.6, 0.92], [0.4, 0.4, 0.06]);
    }
    if (floor >= 2) put(group, "box", "stone", [0.6, tall + 0.8, -0.2], [0.32, 1, 0.32]);
    if (floor >= 4) {
      put(group, "box", "wall", [-1.5, 0.5, 0], [1.1, 1, 1.4]);
      put(group, "roof", roof, [-1.5, 1.35, 0], [1.4, 0.7, 1.8]);
    }
    if (floor >= 5) {
      for (const x of [-1.9, -1.1, 1.1, 1.9]) {
        put(group, "ball", garden, [x, 0.2, 1.7], [0.42, 0.42, 0.42]);
        put(group, "ball", "green", [x + 0.38, 0.15, 1.7], [0.4, 0.3, 0.4]);
      }
      tree(group, 1.75, -0.8, 1.2);
      flag(group, 0, tall + 1, 0, "gold");
    }
  };
}

function turret(group: THREE.Group, x: number, z: number, height: number, roof: Hue): void {
  put(group, "cylinder", "stone", [x, height / 2, z], [0.95, height, 0.95]);
  put(group, "cone", roof, [x, height + 0.5, z], [1.25, 1, 1.25]);
}

const BUILDERS: Record<BuildingId, Builder> = {
  ...WORKSHOPS,
  ...GATE_BUILDERS,
  cottage: house("terracotta", "pink"),
  cabin: house("blue", "gold"),

  castle: (group, floor) => {
    const roof: Hue = floor >= 5 ? "gold" : "red";
    const tall = 1.5 + floor * 0.28;
    put(group, "box", "stone", [0, tall / 2, 0], [2.2, tall, 2]);
    for (const x of [-0.85, -0.28, 0.28, 0.85]) {
      put(group, "box", "darkStone", [x, tall + 0.13, 0.86], [0.32, 0.26, 0.26]);
    }
    put(group, "box", "door", [0, 0.5, 1.02], [0.7, 1, 0.08]);
    flag(group, 0, tall, 0, "red");
    if (floor >= 2) for (const x of [-1.35, 1.35]) turret(group, x, 0.95, tall + 0.4, roof);
    if (floor >= 3) for (const x of [-1.35, 1.35]) turret(group, x, -0.95, tall + 0.7, roof);
    if (floor >= 4) {
      for (const x of [-1.6, 1.6]) put(group, "box", "darkStone", [x, 0.4, 2], [1.7, 0.8, 0.3]);
      for (const x of [-0.72, 0.72]) put(group, "cylinder", "stone", [x, 0.65, 2], [0.42, 1.3, 0.42]);
    }
    if (floor >= 5) {
      put(group, "cylinder", "stone", [0, tall + 0.7, -0.3], [1.2, 1.4, 1.2]);
      put(group, "cone", "gold", [0, tall + 2.1, -0.3], [1.6, 1.5, 1.6]);
    }
  },

  mill: (group, floor, spinners) => {
    const tall = 1.8 + floor * 0.2;
    put(group, "cylinder", "wall", [0, tall / 2, 0], [1.5, tall, 1.5]);
    put(group, "cone", "red", [0, tall + 0.45, 0], [1.8, 0.95, 1.8]);
    put(group, "box", "door", [0, 0.45, 0.74], [0.5, 0.9, 0.08]);
    const sails = new THREE.Group();
    sails.position.set(0, tall - 0.1, 0.95);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      put(arm, "box", "wood", [0, 0.75, 0], [0.09, 1.5, 0.06]);
      put(arm, "box", "white", [0.18, 0.9, 0], [0.34, 1, 0.03]);
      sails.add(arm);
    }
    group.add(sails);
    spinners.push({ part: sails, axis: "z", speed: 0.8 + floor * 0.15 });
    if (floor >= 2) for (const z of [0.6, 1.3]) put(group, "ball", "wheat", [1.5, 0.3, z], [0.6, 0.6, 0.6]);
    if (floor >= 3) {
      put(group, "box", "red", [-1.55, 0.5, -0.3], [1.1, 1, 1.4]);
      put(group, "roof", "wood", [-1.55, 1.3, -0.3], [1.4, 0.65, 1.8]);
    }
    if (floor >= 4) for (const x of [1.2, 1.9]) tree(group, x, -1.2, 1.1);
    if (floor >= 5) flag(group, 0, tall + 0.8, 0, "gold");
  },

  farm: (group, floor) => {
    put(group, "box", "soil", [0, 0.05, 0.3], [4, 0.1, 3]);
    const crops: Hue[] = ["green", "wheat", "terracotta", "leaf", "gold"];
    for (let row = 0; row < floor; row++) {
      for (let i = 0; i < 7; i++) {
        put(group, "ball", crops[row], [-1.6 + i * 0.53, 0.28, 1.45 - row * 0.56], [0.36, 0.45, 0.36]);
      }
    }
    if (floor >= 3) {
      put(group, "box", "red", [-1, 0.6, -1.9], [1.6, 1.2, 1]);
      put(group, "roof", "white", [-1, 1.55, -1.9], [2, 0.75, 1.4]);
    }
    if (floor >= 4) {
      put(group, "cylinder", "wood", [1.3, 0.8, -1.5], [0.1, 1.6, 0.1]);
      put(group, "box", "blue", [1.3, 1.05, -1.5], [1.1, 0.18, 0.16]);
      put(group, "ball", "wheat", [1.3, 1.6, -1.5], [0.45, 0.45, 0.45]);
      put(group, "cone", "wood", [1.3, 1.95, -1.5], [0.6, 0.4, 0.6]);
    }
    if (floor >= 5) put(group, "cylinder", "stone", [0.35, 1, -1.9], [0.8, 2, 0.8]);
  },

  market: (group, floor) => {
    const places: Triple[] = [[0, 0, 0.2], [-1.6, 0, 0.9], [1.6, 0, 0.9], [-1.5, 0, -1.1], [1.5, 0, -1.1]];
    const cloths: Hue[] = ["red", "blue", "gold", "green", "pink"];
    places.slice(0, floor).forEach(([x, , z], i) => {
      put(group, "box", "wood", [x, 0.35, z], [1.15, 0.7, 0.7]);
      for (const side of [-0.5, 0.5]) put(group, "cylinder", "wood", [x + side, 0.8, z + 0.3], [0.08, 1.6, 0.08]);
      put(group, "box", cloths[i], [x, 1.6, z + 0.1], [1.4, 0.12, 1.1], [0.25, 0, 0]);
      for (let n = 0; n < 3; n++) {
        put(group, "ball", cloths[(i + n) % 5], [x - 0.35 + n * 0.35, 0.8, z], [0.26, 0.26, 0.26]);
      }
    });
  },

  fountain: (group, floor) => {
    const wide = 1.8 + floor * 0.25;
    put(group, "cylinder", "stone", [0, 0.2, 0], [wide, 0.4, wide]);
    put(group, "cylinder", "water", [0, 0.38, 0], [wide - 0.3, 0.1, wide - 0.3]);
    put(group, "cylinder", "stone", [0, 0.7, 0], [0.35, 1, 0.35]);
    if (floor >= 2) {
      put(group, "cylinder", "stone", [0, 1.15, 0], [1.2, 0.18, 1.2]);
      put(group, "cylinder", "water", [0, 1.24, 0], [1, 0.08, 1]);
    }
    if (floor >= 3) for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      put(group, "ball", i % 2 ? "pink" : "gold", [Math.cos(angle) * 1.95, 0.18, Math.sin(angle) * 1.95], [0.36, 0.36, 0.36]);
    }
    if (floor >= 4) for (const x of [-2, 2]) {
      put(group, "cylinder", "darkStone", [x, 0.8, 1], [0.12, 1.6, 0.12]);
      put(group, "ball", "gold", [x, 1.7, 1], [0.4, 0.4, 0.4]);
    }
    if (floor >= 5) {
      put(group, "cylinder", "gold", [0, 1.7, 0], [0.25, 1, 0.25]);
      put(group, "ball", "gold", [0, 2.35, 0], [0.6, 0.6, 0.6]);
    } else {
      put(group, "ball", "water", [0, floor >= 2 ? 1.5 : 1.3, 0], [0.4, 0.5, 0.4]);
    }
  },

  tower: (group, floor) => {
    const tall = 1.4 + floor * 0.62;
    put(group, "cylinder", "stone", [0, tall / 2, 0], [1.5, tall, 1.5]);
    put(group, "cylinder", "darkStone", [0, tall + 0.1, 0], [1.9, 0.35, 1.9]);
    put(group, "box", "door", [0, 0.45, 0.73], [0.5, 0.9, 0.1]);
    for (let i = 1; i < floor; i++) put(group, "box", "water", [0, 0.9 + i * 0.62, 0.74], [0.3, 0.36, 0.08]);
    if (floor >= 3) put(group, "cone", floor >= 5 ? "gold" : "blue", [0, tall + 0.95, 0], [2, 1.4, 2]);
    flag(group, 0, tall + (floor >= 3 ? 1.5 : 0.2), 0, "terracotta");
    if (floor >= 4) for (const x of [-1.6, 1.6]) tree(group, x, 0.7, 1.2);
  },

  playground: (group, floor, spinners) => {
    put(group, "box", "wood", [-1.2, 0.12, 1], [1.6, 0.24, 1.4]);
    put(group, "box", "wheat", [-1.2, 0.2, 1], [1.35, 0.14, 1.15]);
    put(group, "ball", "red", [-1.4, 0.42, 1.1], [0.36, 0.36, 0.36]);
    if (floor >= 2) {
      put(group, "box", "blue", [1.2, 0.62, 1.05], [0.6, 0.08, 1.7], [0.62, 0, 0]);
      for (const x of [0.95, 1.45]) put(group, "cylinder", "wood", [x, 0.6, 0.3], [0.1, 1.2, 0.1]);
    }
    if (floor >= 3) {
      for (const x of [-1.95, -0.45]) put(group, "cylinder", "terracotta", [x, 0.8, -0.9], [0.1, 1.6, 0.1]);
      put(group, "box", "terracotta", [-1.2, 1.6, -0.9], [1.65, 0.1, 0.1]);
      for (const x of [-1.5, -0.9]) {
        put(group, "box", "white", [x, 1, -0.9], [0.04, 1.1, 0.04]);
        put(group, "box", "gold", [x, 0.46, -0.9], [0.4, 0.07, 0.3]);
      }
    }
    if (floor >= 4) {
      const wheel = new THREE.Group();
      wheel.position.set(1.3, 0, -1.1);
      put(wheel, "cylinder", "pink", [0, 0.18, 0], [1.8, 0.14, 1.8]);
      put(wheel, "cylinder", "white", [0, 0.8, 0], [0.14, 1.3, 0.14]);
      put(wheel, "cone", "red", [0, 1.65, 0], [2, 0.6, 2]);
      const horses: Hue[] = ["blue", "gold", "green", "terracotta"];
      horses.forEach((hue, i) => {
        const angle = (i * Math.PI) / 2;
        put(wheel, "ball", hue, [Math.cos(angle) * 0.62, 0.55, Math.sin(angle) * 0.62], [0.4, 0.5, 0.4]);
      });
      group.add(wheel);
      spinners.push({ part: wheel, axis: "y", speed: 0.9 });
    }
    if (floor >= 5) {
      const balloons: Hue[] = ["red", "gold", "blue"];
      balloons.forEach((hue, i) => {
        put(group, "box", "white", [-0.1 + i * 0.25, 1.2, 0.1], [0.02, 1.5, 0.02]);
        put(group, "ball", hue, [-0.1 + i * 0.25, 2.1 + (i % 2) * 0.3, 0.1], [0.5, 0.62, 0.5]);
      });
    }
  },
};

/** A building at one of its steps; at 0 it is only a marked piece of ground. */
export function createBuilding(id: BuildingId, floor: number): BuiltHouse {
  const group = new THREE.Group();
  const spinners: Spinner[] = [];
  if (floor > 0) {
    BUILDERS[id](group, floor, spinners);
    dressBuilding(group, floor);
  } else {
    put(group, "box", "soil", [0, 0.04, 0], [3.2, 0.08, 3]);
    for (const [x, z] of [[-1.6, -1.5], [1.6, -1.5], [-1.6, 1.5], [1.6, 1.5]]) {
      put(group, "cylinder", "wood", [x, 0.3, z], [0.14, 0.6, 0.14]);
    }
  }
  return { group, spinners };
}

/** A free plot: a light piece of grass with a plus, waiting for somebody to choose. */
export function createFreePlot(): THREE.Group {
  const group = new THREE.Group();
  put(group, "box", "grass", [0, 0.02, 0], [3.8, 0.04, 3.8]);
  put(group, "box", "bed", [0, 0.05, 0], [1.3, 0.04, 0.32]);
  put(group, "box", "bed", [0, 0.05, 0], [0.32, 0.05, 1.3]);
  return group;
}
