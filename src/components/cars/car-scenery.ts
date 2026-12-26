import * as THREE from "three";
import { flag, put, tree, type Hue } from "@/components/village/building-parts";
import { roadsideExtra } from "@/components/theme/dress-up";
import { THEME } from "@/components/theme/theme";
import type { PlaceId } from "@/lib/car-game";
import { createRandom } from "@/lib/random";

/**
 * One thing beside the road. It is built looking along +z, stands on y = 0 and is turned towards the road.
 * The random numbers make its variants differ.
 */
type Prop = (group: THREE.Group, random: () => number) => void;

interface PlaceLook {
  sky: number;
  ground: number;
  road: number;
  /** Small things right beside the road, and the big ones behind them. */
  near: readonly Prop[];
  far: readonly Prop[];
  /** What stands far away and never comes closer. */
  horizon: (group: THREE.Group) => void;
}

const QUARTER = Math.PI / 2;
const VARIANTS = 3;

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

const tower: Prop = (group, random) => {
  const width = 5 + random() * 2.4;
  const floors = 3 + Math.floor(random() * 6);
  const height = floors * 2.1 + 0.8;
  const hue = pick<Hue>(["wall", "orange", "pink", "blue", "leaf", "gold"], random);
  put(group, "box", hue, [0, height / 2, 0], [width, height, width]);
  for (let floor = 0; floor < floors; floor++) {
    const y = 1.5 + floor * 2.1;
    for (const x of [-0.3, 0, 0.3]) {
      put(group, "box", "glass", [x * width, y, 0], [width * 0.2, 1.15, width + 0.12]);
      put(group, "box", "glass", [0, y, x * width], [width + 0.12, 1.15, width * 0.2]);
    }
  }
  put(group, "box", "white", [0, height + 0.15, 0], [width + 0.4, 0.3, width + 0.4]);
  if (random() < 0.5) put(group, "roof", "red", [0, height + 1.2, 0], [width * 0.9, 1.9, width * 0.9]);
};

const shop: Prop = (group, random) => {
  const hue = pick<Hue>(["red", "blue", "green", "violet"], random);
  put(group, "box", "wall", [0, 1.9, 0], [7, 3.8, 5]);
  put(group, "box", "glass", [-1.4, 1.4, 2.5], [3.2, 1.8, 0.12]);
  put(group, "box", "door", [2, 1.2, 2.5], [1.3, 2.4, 0.12]);
  for (let i = 0; i < 7; i++) {
    put(group, "box", i % 2 === 0 ? hue : "white", [-3 + i, 2.75, 3.1], [1, 0.14, 1.5], [0.4, 0, 0]);
  }
  put(group, "box", hue, [0, 4, 0], [7.3, 0.4, 5.3]);
};

const cityPark: Prop = (group) => {
  put(group, "box", "grass", [0, 0.06, 0], [8.6, 0.12, 7]);
  tree(group, -2.4, -1, 3.2);
  tree(group, 2, -1.6, 2.6);
  put(group, "cylinder", "stone", [0.4, 0.3, 1.6], [2.4, 0.5, 2.4]);
  put(group, "cylinder", "water", [0.4, 0.5, 1.6], [2, 0.2, 2]);
  put(group, "cylinder", "water", [0.4, 1, 1.6], [0.2, 1.1, 0.2]);
};

const lamp: Prop = (group) => {
  put(group, "cylinder", "coal", [0, 1.9, 0], [0.16, 3.8, 0.16]);
  put(group, "box", "coal", [0, 3.8, 0.5], [0.12, 0.12, 1.1]);
  put(group, "ball", "gold", [0, 3.6, 1], [0.6, 0.6, 0.6]);
};

const streetTree: Prop = (group, random) => {
  put(group, "cylinder", "soil", [0, 0.05, 0], [1.5, 0.1, 1.5]);
  tree(group, 0, 0, 1.9 + random() * 0.8);
};

const flags: Prop = (group, random) => {
  for (const x of [-1.5, 0, 1.5]) flag(group, x, 0, 0, pick<Hue>(["red", "gold", "blue", "pink"], random));
  group.scale.setScalar(2.2);
};

const pine: Prop = (group, random) => {
  for (const [x, z] of [
    [-2.6, 0.6],
    [1.8, -1.2],
  ]) {
    const size = 1 + random() * 0.7;
    put(group, "cylinder", "wood", [x, 0.8 * size, z], [0.7 * size, 1.6 * size, 0.7 * size]);
    for (let i = 0; i < 3; i++) {
      const wide = (4.4 - i * 1.1) * size;
      put(group, "cone", i % 2 === 0 ? "pine" : "green", [x, (2.6 + i * 1.7) * size, z], [wide, 2.8 * size, wide]);
    }
  }
};

const oak: Prop = (group, random) => {
  const size = 1 + random() * 0.4;
  put(group, "cylinder", "wood", [0, 1.4 * size, 0], [0.9 * size, 2.8 * size, 0.9 * size]);
  put(group, "ball", "leaf", [0, 4.4 * size, 0], [4.6 * size, 4.2 * size, 4.6 * size]);
  put(group, "ball", "green", [-1.7 * size, 3.6 * size, 0.7], [2.8 * size, 2.6 * size, 2.8 * size]);
  put(group, "ball", "leaf", [1.8 * size, 3.7 * size, 0.4], [3 * size, 2.7 * size, 3 * size]);
};

const treehouse: Prop = (group) => {
  put(group, "cylinder", "wood", [0, 2, 0], [1.3, 4, 1.3]);
  put(group, "box", "soil", [0, 3.4, 0.6], [4, 0.25, 3.6]);
  put(group, "box", "orange", [0, 4.5, 0.4], [2.6, 2, 2.2]);
  put(group, "box", "door", [0, 4.2, 1.52], [0.8, 1.4, 0.1]);
  put(group, "roof", "red", [0, 6.2, 0.4], [3.6, 1.7, 3.6]);
  put(group, "ball", "leaf", [-1.9, 6, -1.2], [3.6, 3.2, 3.2]);
  put(group, "ball", "green", [1.9, 5.8, -1.4], [3.4, 3, 3.2]);
};

const mushrooms: Prop = (group, random) => {
  for (const x of [-0.9, 0.4]) {
    const size = 0.8 + random() * 0.6;
    put(group, "cylinder", "wall", [x, 0.4 * size, 0], [0.45 * size, 0.8 * size, 0.45 * size]);
    put(group, "ball", "red", [x, 0.85 * size, 0], [1.3 * size, 0.8 * size, 1.3 * size]);
    for (const [dx, dz] of [
      [0.3, 0.35],
      [-0.35, 0.2],
      [0, -0.4],
    ]) {
      put(group, "ball", "white", [x + dx * size, 1.12 * size, dz * size], [0.24 * size, 0.16 * size, 0.24 * size]);
    }
  }
};

const bush: Prop = (group, random) => {
  const berries = pick<Hue>(["red", "violet", "gold"], random);
  put(group, "ball", "green", [-0.5, 0.45, 0], [1.4, 1.1, 1.3]);
  put(group, "ball", "leaf", [0.5, 0.55, 0.1], [1.5, 1.3, 1.4]);
  for (const [x, y, z] of [
    [0.4, 1.1, 0.4],
    [0.9, 0.8, 0.5],
    [-0.5, 0.8, 0.5],
  ] as const) {
    put(group, "ball", berries, [x, y, z], [0.22, 0.22, 0.22]);
  }
};

const logs: Prop = (group) => {
  for (const [y, z] of [
    [0.35, -0.38],
    [0.35, 0.38],
    [0.98, 0],
  ]) {
    put(group, "cylinder", "wood", [0, y, z], [0.72, 2.6, 0.72], [0, 0, QUARTER]);
    put(group, "cylinder", "wall", [0, y, z], [0.52, 2.64, 0.52], [0, 0, QUARTER]);
  }
};

const planet: Prop = (group, random) => {
  const size = 3.4 + random() * 2;
  const height = 4.6 + random() * 2.5;
  put(group, "ball", pick<Hue>(["orange", "pink", "blue", "leaf"], random), [0, height, 0], [size, size, size]);
  put(group, "ring", "gold", [0, height, 0], [size * 1.6, size * 1.6, size * 1.6], [QUARTER - 0.35, 0.2, 0]);
};

const rocket: Prop = (group, random) => {
  const hue = pick<Hue>(["red", "blue", "orange"], random);
  put(group, "cylinder", "stone", [0, 0.15, 0], [4, 0.3, 4]);
  put(group, "cylinder", "white", [0, 3.4, 0], [2, 5, 2]);
  put(group, "cone", hue, [0, 6.8, 0], [2, 1.9, 2]);
  put(group, "ball", "glass", [0, 4.4, 0.8], [0.9, 0.9, 0.6]);
  for (const [x, z] of [
    [1.1, 0],
    [-1.1, 0],
    [0, -1.1],
    [0, 1.1],
  ]) {
    put(group, "box", hue, [x, 1.3, z], [x === 0 ? 0.2 : 1.1, 1.9, z === 0 ? 0.2 : 1.1]);
  }
};

const station: Prop = (group) => {
  put(group, "cylinder", "white", [0, 0.6, 0], [5.6, 1.2, 5.6]);
  put(group, "ball", "glass", [0, 1.2, 0], [4.8, 4.4, 4.8]);
  put(group, "box", "orange", [0, 0.8, 2.8], [1.4, 1.6, 0.4]);
  put(group, "cylinder", "stone", [2.8, 2, 0], [0.14, 4, 0.14]);
  put(group, "cone", "white", [2.8, 4.1, 0.2], [1.5, 0.6, 1.5], [-2.2, 0, 0]);
};

const crystals: Prop = (group, random) => {
  const hue = pick<Hue>(["violet", "pink", "water"], random);
  put(group, "cone", hue, [0, 0.95, 0], [0.8, 1.9, 0.8]);
  put(group, "cone", hue, [0.6, 0.6, 0.2], [0.6, 1.3, 0.6], [0, 0, -0.4]);
  put(group, "cone", hue, [-0.6, 0.65, 0.1], [0.65, 1.4, 0.65], [0, 0, 0.35]);
};

const crater: Prop = (group) => {
  put(group, "ring", "moon", [0, 0.05, 0], [2.6, 2.6, 5], [QUARTER, 0, 0]);
  put(group, "cylinder", "violet", [0, 0.02, 0], [2.4, 0.04, 2.4]);
};

/** Flat, and seen best from along the road. */
const star: Prop = (group, random) => {
  const y = 2 + random() * 1.4;
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    const at: [number, number, number] = [0, y + Math.cos(angle) * 0.45, Math.sin(angle) * 0.45];
    put(group, "cone", "gold", at, [0.4, 0.9, 0.62], [angle, 0, 0]);
  }
  put(group, "ball", "gold", [0, y, 0], [0.4, 0.8, 0.8]);
};

const barn: Prop = (group) => {
  put(group, "box", "red", [0, 1.9, 0], [6, 3.8, 5]);
  put(group, "roof", "darkStone", [0, 4.9, 0], [7, 2.4, 6]);
  put(group, "box", "white", [0, 1.4, 2.5], [2.4, 2.8, 0.12]);
  put(group, "box", "red", [0, 1.4, 2.56], [0.16, 3.4, 0.12], [0, 0, 0.7]);
  put(group, "box", "red", [0, 1.4, 2.56], [0.16, 3.4, 0.12], [0, 0, -0.7]);
  put(group, "cylinder", "white", [4.3, 2.6, 0], [2, 5.2, 2]);
  put(group, "ball", "stone", [4.3, 5.2, 0], [2, 1.6, 2]);
};

const windmill: Prop = (group) => {
  put(group, "cylinder", "wall", [0, 2.8, 0], [2.8, 5.6, 2.8]);
  put(group, "cone", "terracotta", [0, 6.5, 0], [3.4, 2, 3.4]);
  put(group, "box", "door", [0, 0.9, 1.4], [0.9, 1.8, 0.12]);
  for (const angle of [0.4, 0.4 + QUARTER]) {
    put(group, "box", "white", [0, 5.4, 1.7], [0.7, 6.6, 0.1], [0, 0, angle]);
  }
  put(group, "ball", "wood", [0, 5.4, 1.75], [0.6, 0.6, 0.6]);
};

const field: Prop = (group, random) => {
  const hue = pick<Hue>(["wheat", "leaf", "gold"], random);
  put(group, "box", "soil", [0, 0.05, 0], [9, 0.1, 8]);
  for (let i = 0; i < 6; i++) put(group, "box", hue, [0, 0.45, -3.3 + i * 1.3], [8.6, 0.8, 0.7]);
};

const bales: Prop = (group) => {
  put(group, "box", "bed", [0, 0.04, 0], [9, 0.08, 8]);
  for (const [x, z] of [
    [-2.6, 0],
    [0.8, -2],
    [2.4, 1.6],
  ]) {
    put(group, "cylinder", "wheat", [x, 1, z], [2, 1.5, 2], [QUARTER, 0, 0.5]);
  }
};

const fence: Prop = (group) => {
  for (const x of [-4, -2, 0, 2, 4]) put(group, "box", "white", [x, 0.6, 0], [0.2, 1.2, 0.2]);
  for (const y of [0.5, 0.95]) put(group, "box", "white", [0, y, 0], [9, 0.14, 0.1]);
};

const cow: Prop = (group) => {
  put(group, "box", "white", [0, 1.05, 0], [1.9, 0.95, 0.95]);
  put(group, "box", "coal", [0.35, 1.2, 0], [0.6, 0.7, 0.99]);
  put(group, "box", "coal", [-0.65, 1.3, 0], [0.45, 0.48, 0.99]);
  for (const x of [-0.7, 0.7]) {
    for (const z of [-0.3, 0.3]) put(group, "box", "white", [x, 0.3, z], [0.22, 0.6, 0.22]);
  }
  put(group, "box", "white", [1.25, 1.5, 0], [0.7, 0.62, 0.62]);
  put(group, "box", "pink", [1.62, 1.36, 0], [0.16, 0.34, 0.56]);
  for (const z of [-0.2, 0.2]) {
    put(group, "ball", "coal", [1.6, 1.64, z], [0.12, 0.12, 0.12]);
    put(group, "cone", "wall", [1.2, 1.92, z * 1.2], [0.14, 0.28, 0.14]);
  }
};

const sheep: Prop = (group) => {
  for (const [x, z, turn] of [
    [-1, 0.2, 0],
    [1.1, -0.3, Math.PI],
  ]) {
    const side = turn === 0 ? 1 : -1;
    put(group, "ball", "white", [x, 0.85, z], [1.5, 1.1, 1.1]);
    put(group, "ball", "coal", [x + side * 0.75, 1.05, z], [0.5, 0.5, 0.42]);
    for (const dx of [-0.35, 0.35]) put(group, "box", "coal", [x + dx, 0.25, z], [0.16, 0.5, 0.4]);
  }
};

const sunflowers: Prop = (group, random) => {
  for (const x of [-1.6, -0.5, 0.6, 1.7]) {
    const height = 1.5 + random() * 0.7;
    put(group, "cylinder", "green", [x, height / 2, 0], [0.14, height, 0.14]);
    put(group, "cylinder", "gold", [x, height, 0.1], [1, 0.14, 1], [QUARTER - 0.3, 0, 0]);
    put(group, "cylinder", "wood", [x, height, 0.16], [0.5, 0.16, 0.5], [QUARTER - 0.3, 0, 0]);
  }
};

function hills(hues: readonly Hue[]): (group: THREE.Group) => void {
  return (group) => {
    [-88, -52, -26, 30, 58, 92].forEach((x, i) => {
      put(group, "ball", hues[i % hues.length], [x, -3, (i % 2) * -8], [56, 26 + (i % 3) * 8, 20]);
    });
  };
}

const LOOKS: Record<PlaceId, PlaceLook> = {
  city: {
    sky: 0xaee0f5,
    ground: 0xe6decd,
    road: 0x8d929c,
    near: [lamp, streetTree, flags, streetTree],
    far: [tower, tower, shop, tower, cityPark],
    horizon: (group) => {
      const hues: Hue[] = ["wall", "glass", "orange", "blue", "pink"];
      for (let i = 0; i < 22; i++) {
        const height = 14 + ((i * 7) % 5) * 5;
        put(group, "box", hues[i % hues.length], [(i - 10.5) * 9, height / 2, (i % 3) * -6], [7.5, height, 6]);
      }
    },
  },
  forest: {
    sky: 0xb9e6ee,
    ground: 0xa3cf7e,
    road: 0xcaa877,
    near: [mushrooms, bush, logs, bush],
    far: [pine, oak, pine, treehouse, pine],
    horizon: hills(["pine", "green", "leaf"]),
  },
  space: {
    sky: 0xc9c2f7,
    ground: 0xe9e0f8,
    road: 0x8f86c4,
    near: [crystals, crater, star, crystals],
    far: [planet, rocket, station, planet],
    horizon: (group) => {
      put(group, "ball", "orange", [-46, 22, 0], [30, 30, 30]);
      put(group, "ring", "gold", [-46, 22, 0], [48, 48, 48], [QUARTER - 0.3, 0.25, 0]);
      put(group, "ball", "pink", [50, 30, -6], [20, 20, 20]);
      put(group, "ball", "water", [24, 13, -10], [9, 9, 9]);
      for (const x of [-90, -30, 14, 78]) put(group, "ball", "moon", [x, -6, 4], [70, 26, 20]);
    },
  },
  country: {
    sky: 0xb4e2f7,
    ground: 0xb7db86,
    road: 0xa6a19a,
    near: [fence, cow, sunflowers, sheep, fence],
    far: [field, barn, bales, windmill, field, oak],
    horizon: hills(["leaf", "wheat", "green", "grass"]),
  },
};

export interface Scenery {
  sky: number;
  ground: number;
  road: number;
  /** Ready-made things; the same one is drawn at many places along the road. */
  near: THREE.Group[];
  far: THREE.Group[];
  horizon: THREE.Group;
}

export function createScenery(place: PlaceId): Scenery {
  const { sky, ground, road, near, far, horizon } = LOOKS[place];
  const random = createRandom(11);
  const build = (props: readonly Prop[]) =>
    Array.from({ length: VARIANTS }, () => props)
      .flat()
      .map((prop) => {
        const group = new THREE.Group();
        prop(group, random);
        return group;
      });
  const back = new THREE.Group();
  horizon(back);
  return { sky, ground, road, near: build(THEME === "classic" ? near : [...near, roadsideExtra]), far: build(far), horizon: back };
}
