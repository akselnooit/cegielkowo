/**
 * What already stands in the cave when the first player comes down: the tower of the lift, a house, a
 * fortress, and far away from them things to be found. Everything can be entered.
 */

import { AIR, BLOCK, WATER } from "@/lib/cave-blocks";
import { CAVE_HEIGHT, CAVE_SIDE, type Spot } from "@/lib/cave-grid";
import { BARE, PLAIN, chance, hillAt, type Pad } from "@/lib/cave-hills";
import type { Mason } from "@/lib/cave-mason";
import { giantTree, leafTree } from "@/lib/cave-plants";

const {
  moss, stone, sand, wood, leaves, azure, rose, lime, planks, brick, masonry, tiles, glass, lamp, trampoline,
  gold, white, red, orange, yellow, green, blue, violet, pink, black,
} = BLOCK;

export type LandmarkId = "station" | "house" | "fortress";

export interface Building extends Pad {
  build: (mason: Mason) => void;
}

/** From the ground at the station to the ceiling of the cave. */
const CEILING = CAVE_HEIGHT - 1 - PLAIN;

/** The tower in which the lift comes down, on a square with lights. */
function station(m: Mason): void {
  m.fill([-9, -1, -9], [9, -1, 9], masonry);
  m.walls([-9, -1, -9], [9, -1, 9], brick);
  m.fill([-1, -1, -9], [1, -1, 1], planks);
  for (const x of [-8, 8]) {
    for (const z of [-8, 8]) {
      m.fill([x, 0, z], [x, 1, z], masonry);
      m.lay(x, 2, z, lamp);
    }
  }
  for (let y = 5; y <= CEILING; y += 6) m.walls([-2, y, -2], [2, y, 2], planks);
  for (const x of [-2, 2]) for (const z of [-2, 2]) m.fill([x, 0, z], [x, CEILING, z], tiles);
}

/** A house for a small family, with a loft, a garden and a trampoline. */
function house(m: Mason): void {
  m.walls([-9, 0, -8], [10, 0, 9], leaves);
  m.fill([0, -1, 5], [1, -1, 9], sand);
  m.fill([0, 0, 9], [1, 0, 9], AIR);
  m.fill([7, -1, 5], [8, -1, 6], trampoline);

  m.fill([-5, -1, -4], [6, -1, 4], planks);
  m.fill([-5, 0, -4], [6, 7, 4], AIR);
  m.walls([-5, 0, -4], [6, 0, 4], brick);
  m.walls([-5, 1, -4], [6, 3, 4], white);
  for (const x of [-5, 6]) for (const z of [-4, 4]) m.fill([x, 0, z], [x, 3, z], wood);
  for (let i = 0; i <= 5; i++) {
    for (const x of [-5, 6]) if (i > 0 && i < 5) m.fill([x, 3 + i, i - 4], [x, 3 + i, 4 - i], white);
    for (const z of [i - 5, 5 - i]) m.fill([-6, 3 + i, z], [7, 3 + i, z], tiles);
  }
  m.fill([0, 0, 4], [1, 2, 4], AIR);
  for (const x of [-4, 3]) m.fill([x, 1, 4], [x + 2, 2, 4], glass);
  for (const x of [-5, 6]) {
    m.fill([x, 1, -1], [x, 2, 1], glass);
    m.lay(x, 5, 0, glass);
  }
  // Up under the roof, where the bed is.
  m.fill([-4, 3, -3], [0, 3, 3], planks);
  for (let i = 0; i < 4; i++) m.fill([4 - i, i, -2], [4 - i, i, -1], planks);
  m.fill([-4, 4, 1], [-2, 4, 2], red);
  m.fill([-4, 4, 1], [-4, 4, 2], white);
  m.lay(-4, 4, -1, lamp);
  // A shelf, a carpet, a table, and a lamp over it.
  [blue, yellow, green].forEach((hue, i) => m.lay(-4, i, -3, hue));
  [orange, violet, red].forEach((hue, i) => m.lay(-4, i, 3, hue));
  m.lay(-1, 2, -3, lamp);
  m.fill([-3, -1, -1], [-1, -1, 1], blue);
  m.fill([4, 0, 1], [4, 0, 2], planks);
  m.fill([3, 5, 0], [3, 7, 0], wood);
  m.lay(3, 4, 0, lamp);
  m.fill([5, 0, -3], [5, 9, -3], brick);
}

/** A tower at a corner of the fortress, with steps up to the walk on the walls and to the top. */
function cornerTower(m: Mason, x: number, z: number): void {
  const [towardsX, towardsZ] = [-Math.sign(x), -Math.sign(z)];
  m.fill([x - 4, -1, z - 4], [x + 4, -1, z + 4], masonry);
  m.fill([x - 3, 0, z - 3], [x + 3, 14, z + 3], AIR);
  m.walls([x - 4, 0, z - 4], [x + 4, 13, z + 4], masonry);
  m.teeth([x - 4, 14, z - 4], [x + 4, 14, z + 4], masonry);
  m.walls([x - 3, 6, z - 3], [x + 3, 6, z + 3], planks);
  m.fill([x - 3, 12, z - 3], [x + 3, 12, z + 3], planks);
  m.fill([x - 1, 0, z - 1], [x + 1, 12, z + 1], masonry);
  for (const y of [2, 9]) for (const side of [-1, 1]) m.lay(x + side, y, z, lamp);
  m.spiral(x, z, 12, planks);
  m.fill([x + towardsX * 4, 0, Math.min(z + towardsZ * 3, z + towardsZ * 2)], [x + towardsX * 4, 2, Math.max(z + towardsZ * 3, z + towardsZ * 2)], AIR);
  m.fill([x + towardsX * 4, 7, Math.min(z, z + towardsZ)], [x + towardsX * 4, 9, Math.max(z, z + towardsZ)], AIR);
  m.fill([Math.min(x, x + towardsX), 7, z + towardsZ * 4], [Math.max(x, x + towardsX), 9, z + towardsZ * 4], AIR);
}

/** Six steps, two blocks wide, up through the ceiling of a room of the keep. */
function flight(m: Mason, x: number, y: number, z: number, along: 1 | -1): void {
  for (let i = 0; i < 6; i++) {
    if (i >= 2 && i <= 4) m.fill([x, y + 5, z + i * along], [x + 1, y + 5, z + i * along], AIR);
    m.fill([x, y + i, z + i * along], [x + 1, y + i, z + i * along], planks);
  }
}

/** The big house in the fortress: a hall with a throne, a room for feasts, a treasure, and a roof to look around from. */
function keep(m: Mason): void {
  m.fill([-8, 0, -15], [8, 18, -1], AIR);
  m.walls([-8, 0, -15], [8, 18, -1], masonry);
  m.teeth([-8, 19, -15], [8, 19, -1], masonry);
  for (const x of [-8, 8]) {
    for (const z of [-15, -1]) m.fill([x, 0, z], [x, 20, z], brick);
    for (const y of [2, 8, 14]) for (const z of [-12, -5]) m.fill([x, y, z], [x, y + 1, z + 1], glass);
  }
  for (const y of [2, 8, 14]) for (const x of [-5, 4]) m.fill([x, y, -1], [x + 1, y + 1, -1], glass);
  m.fill([-8, -1, -15], [8, -1, -1], planks);
  for (const y of [5, 11]) m.fill([-7, y, -14], [7, y, -2], planks);
  m.fill([-7, 17, -14], [7, 17, -2], masonry);
  m.fill([-1, 0, -1], [1, 3, -1], AIR);
  flight(m, 6, 0, -4, -1);
  flight(m, -7, 6, -12, 1);
  flight(m, 6, 12, -4, -1);

  m.fill([-1, -1, -12], [1, -1, -1], red);
  m.fill([-1, 0, -14], [1, 3, -14], gold);
  m.fill([0, 1, -14], [0, 2, -14], red);
  m.fill([-1, 0, -13], [1, 0, -13], gold);
  for (const x of [-4, 4]) {
    for (const z of [-11, -5]) {
      for (const y of [0, 12]) {
        m.fill([x, y, z], [x, y + 1, z], masonry);
        m.lay(x, y + 2, z, lamp);
      }
    }
  }
  m.fill([-3, 6, -10], [3, 6, -6], planks);
  [orange, green, red, yellow, pink].forEach((hue, i) => m.lay(i - 2, 7, i % 2 ? -9 : -7, hue));
  for (const x of [-3, 3]) m.lay(x, 7, -8, lamp);
  m.roof(0, 12, -8, 2, gold);
  m.lay(0, 14, -8, azure);
  for (const [x, z, block] of [[-3, -8, rose], [3, -8, lime], [0, -4, azure], [0, -12, violet]]) m.lay(x, 12, z, block);
  m.fill([0, 18, -8], [0, 24, -8], wood);
  m.fill([1, 22, -8], [4, 24, -8], red);
  m.fill([-5, 17, -9], [-4, 17, -8], trampoline);
}

/** The fortress: water around it, a bridge, walls to walk on, four towers and the keep in the middle. */
function fortress(m: Mason): void {
  m.fill([-28, -1, -28], [28, -1, 28], moss);
  for (let away = 24; away <= 26; away++) {
    m.walls([-away, -1, -away], [away, -1, away], AIR);
    m.walls([-away, -3, -away], [away, -2, away], WATER);
    m.walls([-away, -4, -away], [away, -4, away], sand);
  }
  for (let away = 18; away <= 20; away++) m.walls([-away, -3, -away], [away, 6, away], masonry);
  m.walls([-20, 7, -20], [20, 7, 20], masonry);
  m.teeth([-20, 8, -20], [20, 8, 20], masonry);
  for (const x of [-19, 19]) for (const z of [-19, 19]) cornerTower(m, x, z);

  for (const x of [-5, 5]) {
    m.fill([x - 2, -3, 17], [x + 2, 10, 21], masonry);
    m.roof(x, 11, 19, 3, tiles);
    m.lay(x, 4, 21, lamp);
    m.fill([x, 7, 21], [x, 8, 21], glass);
  }
  m.fill([-2, 0, 17], [2, 4, 20], AIR);
  m.fill([-2, 4, 19], [2, 4, 19], black);
  m.fill([-2, -1, 17], [2, -1, 28], planks);
  for (const x of [-3, 3]) {
    m.fill([x, -1, 22], [x, -1, 28], wood);
    for (const z of [22, 25, 28]) m.lay(x, 0, z, wood);
    m.lay(x, 1, 28, lamp);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 6; i++) m.fill([Math.min(side * 16, side * 17), 0, 6 - i], [Math.max(side * 16, side * 17), i, 6 - i], masonry);
  }

  m.fill([-2, -1, 0], [2, -1, 16], masonry);
  for (const x of [-3, 3]) for (const z of [3, 13]) {
    m.fill([x, 0, z], [x, 1, z], wood);
    m.lay(x, 2, z, lamp);
  }
  m.walls([-10, 0, 8], [-8, 0, 10], masonry);
  m.fill([-9, -1, 9], [-9, 0, 9], WATER);
  leafTree(m, 11, 0, 12, 5);
  // A stall of the market, and a target for archers.
  for (const x of [8, 12]) for (const z of [2, 5]) m.fill([x, 0, z], [x, 2, z], wood);
  for (let x = 8; x <= 12; x++) m.fill([x, 3, 1], [x, 3, 6], x % 2 ? white : blue);
  m.fill([9, 0, 3], [11, 0, 3], planks);
  [red, orange, yellow].forEach((hue, i) => m.lay(9 + i, 1, 3, hue));
  m.fill([-14, 0, 1], [-12, 2, 1], white);
  m.lay(-13, 1, 1, red);
  keep(m);
}

/** The way from the lift to the fortress and to the house, with a light every few steps. */
function clearing(m: Mason): void {
  m.fill([-9, -1, -31], [-7, -1, 19], sand);
  m.fill([-6, -1, 16], [19, -1, 18], sand);
  m.fill([18, -1, 7], [19, -1, 16], sand);
  for (let z = -26; z <= 14; z += 10) {
    m.fill([-11, 0, z], [-11, 1, z], wood);
    m.lay(-11, 2, z, lamp);
  }
  // From the shore to the island in the lake.
  m.fill([-51, -1, -2], [-29, -1, 0], planks);
}

function hut(m: Mason): void {
  m.fill([-3, -1, -3], [3, -1, 3], planks);
  m.walls([-3, 0, -3], [3, 2, 3], wood);
  m.fill([0, 0, 3], [1, 2, 3], AIR);
  for (const x of [-3, 3]) m.lay(x, 1, 0, glass);
  m.roof(0, 3, 0, 4, leaves);
  m.fill([-2, 0, -2], [-1, 0, -2], rose);
  m.lay(2, 0, -2, lamp);
}

/** What time has left of a tower. */
function ruin(m: Mason): void {
  for (let x = -5; x <= 5; x++) {
    for (let z = -5; z <= 5; z++) {
      const away = x * x + z * z;
      if (away > 27) continue;
      m.lay(x, -1, z, away > 16 ? masonry : chance(x, z, 41) < 0.3 ? moss : masonry);
      if (away > 16 && !(z > 3 && Math.abs(x) < 2)) m.fill([x, 0, z], [x, Math.floor(chance(x, z, 42) * 7), z], masonry);
    }
  }
  m.fill([-1, 0, -2], [0, 0, -2], gold);
  m.lay(1, 0, -2, lamp);
  leafTree(m, 2, 0, 1, 6);
}

/** Water between crystals. */
function spring(m: Mason): void {
  m.ball(0, -2, 0, 4.6, 0.35, sand);
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (x * x + z * z <= 16) m.fill([x, -2, z], [x, -1, z], WATER);
  const crystals = [azure, rose, lime];
  [[5, 0], [3, 4], [-2, 5], [-5, 1], [-4, -4], [1, -5], [5, -3]].forEach(([x, z], i) => {
    m.fill([x, -1, z], [x, 1 + (i % 3), z], crystals[i % 3]);
  });
}

/** Tall stones in a circle, nobody knows who has put them there. */
function stones(m: Mason): void {
  for (const [x, z] of [[-6, -2], [-6, 1], [6, -2], [6, 1], [-2, -6], [1, -6], [-2, 6], [1, 6]]) m.fill([x, 0, z], [x + 1, 3, z + 1], stone);
  for (const side of [-6, 6]) {
    m.fill([side, 4, -2], [side + 1, 4, 2], stone);
    m.fill([-2, 4, side], [2, 4, side + 1], stone);
  }
  m.fill([-1, 0, -1], [1, 0, 1], masonry);
  m.lay(0, 1, 0, gold);
  m.lay(0, 2, 0, lamp);
}

function pyramid(m: Mason): void {
  m.roof(0, 0, 0, 10, sand);
  m.lay(0, 10, 0, gold);
  m.fill([-3, 0, -3], [3, 3, 3], AIR);
  m.fill([-1, 0, 4], [1, 2, 10], AIR);
  m.roof(0, 0, -1, 1, gold);
  for (const x of [-3, 3]) for (const z of [-3, 3]) m.lay(x, 0, z, lamp);
}

/** A rocket that is ready to fly, with a door. */
function rocket(m: Mason): void {
  m.ball(0, -1, 0, 6.2, 0.05, masonry);
  for (const [x, z] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) m.fill([x, 0, z], [x, 5, z], red);
  for (const [x, z] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) m.fill([x, 0, z], [x, 3, z], red);
  for (let y = 0; y <= 15; y++) {
    const radius = y < 11 ? 3.3 : 3.3 - (y - 10) * 0.55;
    m.ball(0, y, 0, radius, 0.05, y < 2 ? black : y < 11 ? white : red);
    if (y < 11) m.ball(0, y, 0, 2.3, 0.05, y === 0 ? black : AIR);
  }
  m.fill([-1, 1, 3], [1, 3, 4], AIR);
  m.lay(0, 0, 4, planks);
  for (const [x, z] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) m.fill([x, 7, z], [x, 8, z], glass);
  m.lay(0, 10, 0, lamp);
  m.lay(-2, 1, 0, orange);
  m.lay(2, 1, 0, azure);
}

/** The bones of a dinosaur, big enough to walk through. */
function bones(m: Mason): void {
  // The tail comes up from the ground, and the back is level.
  for (let z = -15; z <= 9; z++) m.lay(0, Math.min(6, Math.max(0, Math.floor((z + 15) * 0.7))), z, white);
  for (let z = -5; z <= 7; z += 2) {
    const wide = 4 - Math.floor(Math.abs(z - 1) / 3);
    for (const side of [-1, 1]) {
      for (let x = 1; x < wide; x++) m.lay(side * x, 6, z, white);
      m.fill([side * wide, 1, z], [side * wide, 5, z], white);
      m.lay(side * (wide - 1), 0, z, white);
    }
  }
  // The neck and the skull with an open mouth.
  m.fill([0, 7, 9], [0, 7, 10], white);
  m.fill([-2, 6, 11], [2, 9, 14], white);
  m.fill([-1, 7, 15], [1, 8, 17], white);
  m.fill([-1, 6, 12], [1, 6, 17], AIR);
  m.fill([-1, 5, 11], [1, 5, 16], white);
  for (const x of [-2, 2]) m.lay(x, 8, 13, black);
}

/** Trampolines, and towers in all colours to jump onto. */
function playPark(m: Mason): void {
  const towers = [[-5, -5, 3, red], [5, -5, 6, blue], [5, 4, 9, yellow], [-5, 4, 12, violet]];
  for (const [x, z, tall, hue] of towers) {
    m.fill([x - 1, 0, z - 1], [x + 1, tall, z + 1], hue);
    m.fill([x, tall, z], [x, tall, z], trampoline);
  }
  m.fill([-1, -1, -1], [1, -1, 1], trampoline);
  for (const [x, z] of [[0, -5], [5, 0], [0, 4], [-5, 0]]) m.lay(x, -1, z, trampoline);
  for (const x of [-8, 8]) for (const z of [-8, 7]) m.fill([x, 0, z], [x, 1, z], lamp);
}

function robot(m: Mason): void {
  for (const x of [-3, 1]) {
    m.fill([x, 0, 0], [x + 1, 4, 1], blue);
    m.fill([x, 0, 0], [x + 1, 0, 2], black);
  }
  m.fill([-4, 5, -1], [3, 10, 2], blue);
  m.fill([-2, 7, 3], [1, 9, 3], white);
  [red, yellow, green].forEach((hue, i) => m.lay(i - 2, 8, 3, hue));
  for (const x of [-6, 4]) {
    m.fill([x, 9, 0], [x + 1, 10, 1], white);
    m.fill([x, 5, 0], [x + 1, 8, 1], blue);
    m.fill([x, 4, 0], [x + 1, 4, 1], black);
  }
  m.fill([-3, 11, -1], [2, 14, 2], white);
  for (const x of [-2, 1]) m.lay(x, 13, 2, lamp);
  m.fill([-2, 12, 2], [1, 12, 2], black);
  for (const x of [-3, 2]) {
    m.fill([x, 15, 0], [x, 16, 0], black);
    m.lay(x, 17, 0, red);
  }
}

/** A ship on dry land. How it got there is a story to make up. */
function ship(m: Mason): void {
  for (let y = 0; y <= 4; y++) {
    const [wide, long] = [Math.min(4, 2 + y), 7 + y];
    for (let z = -long; z <= long; z++) {
      // The bow is pointed, the stern is not.
      const half = Math.min(wide, z > 0 ? Math.floor((long - z) * 0.8) : wide);
      m.fill([-half, y, z], [half, y, z], planks);
      if (y > 1 && half > 1) m.fill([1 - half, y, z], [half - 1, y, z], AIR);
    }
  }
  for (let z = -10; z <= 7; z++) {
    const half = Math.min(3, Math.floor((11 - z) * 0.8) - 1);
    if (half > 0) m.fill([-half, 2, z], [half, 2, z], planks);
  }
  // A way in through the side.
  m.fill([3, 3, -1], [4, 4, 0], AIR);
  for (let i = 0; i < 3; i++) m.fill([5 + i, 2 - i, -1], [5 + i, 2 - i, 0], planks);
  m.fill([-3, 3, -11], [3, 5, -8], planks);
  m.fill([-2, 3, -10], [2, 5, -8], AIR);
  m.fill([-3, 6, -11], [3, 6, -7], wood);
  m.lay(0, 3, -10, gold);
  m.lay(2, 3, -10, lamp);
  m.fill([0, 3, 0], [0, 17, 0], wood);
  for (const [y, half] of [[7, 4], [12, 3]]) m.fill([-half, y, 1], [half, y + 3, 1], white);
  m.fill([1, 16, 0], [3, 17, 0], black);
}

/** A tree so big that somebody has built a house in it. */
function treeHouse(m: Mason): void {
  giantTree(m, 15);
  m.fill([-5, 8, -5], [5, 8, 5], planks);
  m.fill([-1, 8, -1], [1, 8, 1], wood);
  m.spiral(0, 0, 8, planks);
  m.walls([-5, 9, -5], [5, 9, 5], wood);
  for (const x of [-5, 5]) for (const z of [-5, 5]) m.lay(x, 10, z, lamp);
}

/** Things to find, and how much ground they need. */
const FINDS: readonly [half: number, build: (mason: Mason) => void][] = [
  [5, hut],
  [7, ruin],
  [7, spring],
  [9, stones],
  [12, pyramid],
  [8, rocket],
  [17, bones],
  [9, playPark],
  [8, robot],
  [13, ship],
  [8, treeHouse],
];

export const LANDMARKS: Record<LandmarkId, Building> = {
  station: { x: 500, z: 500, halfX: 9, halfZ: 9, level: PLAIN, build: station },
  house: { x: 526, z: 472, halfX: 11, halfZ: 10, level: PLAIN, build: house },
  fortress: { x: 500, z: 416, halfX: 28, halfZ: 28, level: PLAIN, build: fortress },
};

/** The meadow between them. Nothing on it is protected, and it is level, which is good for building. */
const CLEARING: Building = { x: 508, z: 475, halfX: 30, halfZ: 31, level: PLAIN, build: clearing };
const CENTRE = [LANDMARKS.fortress, LANDMARKS.house, LANDMARKS.station];

/** One thing to find in every square of the cave of this size. */
const FIND_SIDE = 90;
/** Nothing of it is closer than this to the lift or to the outer wall. */
const FROM_LIFT = 125;
const FROM_WALL = 34;

/** What waits in a square of the cave, if there is anything. */
function findIn(column: number, row: number): Building | null {
  const x = Math.floor((column + 0.25 + chance(column, row, 31) * 0.5) * FIND_SIDE);
  const z = Math.floor((row + 0.25 + chance(column, row, 32) * 0.5) * FIND_SIDE);
  const isAtWall = Math.min(x, z, CAVE_SIDE - x, CAVE_SIDE - z) < FROM_WALL;
  const [awayX, awayZ] = [x - LANDMARKS.station.x, z - LANDMARKS.station.z + 40];
  if (isAtWall || awayX * awayX + awayZ * awayZ < FROM_LIFT * FROM_LIFT) return null;
  // One after the other along the rows, so that the same thing is never next to itself.
  const [half, build] = FINDS[(column * 4 + row * 7) % FINDS.length];
  const level = Math.min(BARE - 3, Math.max(PLAIN, Math.floor(hillAt(x, z))));
  return { x, z, halfX: half, halfZ: half, level, build };
}

/** Everything that stands closer than `reach` to a place, the meadow around the lift first. */
export function buildingsNear(x: number, z: number, reach: number): Building[] {
  const isNear = (building: Building) =>
    Math.abs(building.x - x) < building.halfX + reach && Math.abs(building.z - z) < building.halfZ + reach;
  const found = [CLEARING, ...CENTRE].filter(isNear);
  const from = (value: number) => Math.floor((value - reach) / FIND_SIDE - 0.5);
  const to = (value: number) => Math.floor((value + reach) / FIND_SIDE + 0.5);
  for (let column = Math.max(0, from(x)); column <= to(x); column++) {
    for (let row = Math.max(0, from(z)); row <= to(z); row++) {
      const find = findIn(column, row);
      if (find && isNear(find)) found.push(find);
    }
  }
  return found;
}

/** Whether something stands at a place or a way leads there, so that no tree grows on it. */
export function isBuiltUpon(x: number, z: number, buildings: readonly Building[]): boolean {
  const { fortress, station } = LANDMARKS;
  if (Math.abs(x - station.x) < 6 && z > fortress.z && z < station.z) return true;
  return buildings.some(
    (building) =>
      building !== CLEARING &&
      Math.abs(building.x - x) <= building.halfX + 3 &&
      z >= building.z - building.halfZ - 3 &&
      // In front there is more room, because somebody who jumps there comes down from above.
      z <= building.z + building.halfZ + 7
  );
}

/** A thing to find for somebody who wants to be surprised. `luck` goes from 0 to 1. */
export function surpriseAt(luck: number): Building {
  const squares = Math.ceil(CAVE_SIDE / FIND_SIDE);
  const first = Math.floor(luck * squares * squares);
  for (let i = 0; i < squares * squares; i++) {
    const square = (first + i) % (squares * squares);
    const find = findIn(square % squares, Math.floor(square / squares));
    if (find) return find;
  }
  return LANDMARKS.fortress;
}

const isWithin = ({ x, z, halfX, halfZ }: Pad, spot: Pick<Spot, "x" | "z">) =>
  Math.abs(spot.x - x) <= halfX && Math.abs(spot.z - z) <= halfZ;

/** Around the lift nothing is built, or somebody could wall in everybody who arrives. */
export function isKeptFree(spot: Pick<Spot, "x" | "z">): boolean {
  return isWithin(LANDMARKS.station, spot);
}

/** The lift, the house and the fortress belong to everybody and cannot be taken apart. */
export function isProtected(spot: Spot): boolean {
  return CENTRE.some((building) => spot.y >= building.level - 4 && isWithin(building, spot));
}
