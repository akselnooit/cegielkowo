/** What grows in the cave: trees, mushrooms as big as trees, and crystals on the bare hills. */

import { BLOCK } from "@/lib/cave-blocks";
import { BARE, WATER_TOP, chance, waves } from "@/lib/cave-hills";
import type { Mason } from "@/lib/cave-mason";

const { wood, leaves, mushroom, stem, azure, rose, lime } = BLOCK;

/** A trunk with a round crown. */
export function leafTree(m: Mason, x: number, y: number, z: number, tall: number): void {
  const radius = tall > 5 ? 3 : 2;
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const away = dx * dx + dz * dz + dy * dy * 1.6;
        // The outermost leaves are missing here and there, so that no two trees look the same.
        const edge = radius * radius + 0.6;
        if (away > edge || (away > edge - 2 && chance(x + dx * 7, z + dz * 5 + dy, tall) < 0.35)) continue;
        m.grow(x + dx, y + tall + dy, z + dz, leaves);
      }
    }
  }
  m.fill([x, y, z], [x, y + tall, z], wood);
}

/** A slim tree with one layer of branches above the other. */
function fir(m: Mason, tall: number): void {
  for (let y = 2; y <= tall + 1; y++) {
    const wide = y > tall ? 0 : Math.min(3, Math.ceil((tall + 1 - y) / 2)) - (y % 2);
    for (let dx = -wide; dx <= wide; dx++) {
      for (let dz = -wide; dz <= wide; dz++) if (Math.abs(dx) + Math.abs(dz) <= wide + 1) m.grow(dx, y, dz, leaves);
    }
  }
  // The tip is green, so the trunk ends below it.
  m.fill([0, 0, 0], [0, tall - 2, 0], wood);
}

function toadstool(m: Mason, tall: number): void {
  const wide = tall > 4 ? 3 : 2;
  for (let dx = -wide; dx <= wide; dx++) {
    for (let dz = -wide; dz <= wide; dz++) {
      const [far, near] = [Math.max(Math.abs(dx), Math.abs(dz)), Math.min(Math.abs(dx), Math.abs(dz))];
      if (far === wide && near === wide) continue;
      // The rim hangs down.
      m.grow(dx, far === wide ? tall - 1 : tall, dz, mushroom);
      if (far < wide - 1) m.grow(dx, tall + 1, dz, mushroom);
    }
  }
  m.fill([0, 0, 0], [0, tall - 1, 0], stem);
}

function crystals(m: Mason, tall: number, block: number): void {
  m.fill([0, -1, 0], [0, tall, 0], block);
  m.fill([1, -1, 0], [1, Math.floor(tall / 2), 0], block);
  m.fill([0, -1, -1], [0, Math.floor(tall / 3), -1], block);
}

/** A tree with a trunk as thick as a room, for a house between its branches. */
export function giantTree(m: Mason, tall: number): void {
  for (const [x, y, z, radius] of [[0, 1, 0, 5], [-4, -1, 2, 3], [4, 0, -2, 3], [1, -1, -4, 3], [-1, -1, 4, 3]]) {
    for (let a = -radius; a <= radius; a++) {
      for (let b = -radius; b <= radius; b++) {
        const rest = radius * radius + 0.5 - a * a - b * b;
        if (rest < 0) continue;
        const half = Math.floor(Math.sqrt(rest) * 0.7);
        for (let c = -half; c <= half; c++) m.grow(x + a, y + tall + c, z + b, leaves);
      }
    }
  }
  m.fill([-1, -1, -1], [1, tall, 1], wood);
}

/** At most one plant grows in every square of this size. */
export const PLANT_SIDE = 6;
/** So many blocks a plant reaches to every side. */
export const PLANT_REACH = 4;

interface Plant {
  x: number;
  z: number;
  /** Tells whether it can live on ground of this height. */
  likes: (height: number) => boolean;
  grow: (mason: Mason) => void;
}

const onMeadow = (height: number) => height > WATER_TOP && height < BARE;

/** What grows in a square of the cave, if anything does. */
export function plantIn(column: number, row: number): Plant | null {
  const x = column * PLANT_SIDE + 1 + Math.floor(chance(column, row, 21) * 4);
  const z = row * PLANT_SIDE + 1 + Math.floor(chance(column, row, 22) * 4);
  const luck = chance(column, row, 23);
  const size = chance(column, row, 24);
  if (luck > 0.93) {
    const block = [azure, rose, lime][Math.floor(size * 3)];
    return { x, z, likes: (height) => height >= BARE, grow: (mason) => crystals(mason, 2 + Math.floor(chance(column, row, 25) * 3), block) };
  }
  // Groves with meadows between them.
  if (luck > (waves(x, z, 46, 11) > 0.56 ? 0.7 : 0.12)) return null;
  const kind = waves(x, z, 120, 12) + (chance(column, row, 26) - 0.5) * 0.12;
  const grow = (mason: Mason) => {
    if (kind < 0.46) leafTree(mason, 0, 0, 0, 3 + Math.floor(size * 4));
    else if (kind < 0.62) fir(mason, 5 + Math.floor(size * 4));
    else toadstool(mason, 3 + Math.floor(size * 4));
  };
  return { x, z, likes: onMeadow, grow };
}
