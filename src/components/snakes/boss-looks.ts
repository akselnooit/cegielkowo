import * as THREE from "three";
import { dyedColor } from "@/components/theme/theme";

/** How the boss of a level looks. */
export interface BossLook {
  colors: THREE.Color[];
  spikes?: THREE.Color;
  glitter?: THREE.Color;
  /** A round spot on every link. */
  spots?: THREE.Color;
  horns?: THREE.Color;
}

type Extra = Exclude<keyof BossLook, "colors">;

/** Two colours of the body and one for everything that it wears. */
const COLORS: readonly [number, number, number][] = [
  [0x7a4fa3, 0x4f3570, 0xf0b32e],
  [0xe07a2c, 0xa8481c, 0xffe08a],
  [0x2f9e8f, 0x1c5f6b, 0xf28bb0],
  [0xd6453d, 0x7f1f2a, 0x322b26],
  [0x3b7fc4, 0x1f3f7a, 0xffffff],
  [0xe35d9a, 0x9c2f6b, 0xffe08a],
  [0x4f9d4f, 0x24592f, 0xe0533d],
  [0xf0b32e, 0x322b26, 0xe0533d],
  [0xf4f1ea, 0x9aa7b5, 0x3b7fc4],
  [0x3a3438, 0x6b2f86, 0x7fe08a],
  [0x8a5a34, 0x5a3520, 0xf5cf3a],
];

const EXTRAS: readonly Extra[][] = [
  [],
  ["spots"],
  ["spikes"],
  ["horns", "glitter"],
  ["horns", "spots"],
  ["horns", "spikes", "glitter"],
];

/** Another boss on every level: the two lists are of such lengths that a pair comes back only after 66. */
export function bossLook(level: number): BossLook {
  const [first, second, third] = COLORS[(level - 1) % COLORS.length].map(dyedColor);
  const look: BossLook = { colors: [first, second] };
  for (const extra of EXTRAS[(level - 1) % EXTRAS.length]) look[extra] = third;
  return look;
}
