import * as THREE from "three";
import { themed } from "@/components/theme/theme";
import type { LumpKind } from "@/lib/brickworks";

/**
 * Colours that say what to do: which lump to press, what to collect. They are chosen by hand for every
 * style, because here a pretty colour is not enough. A child has to see the difference at once.
 */

const paint = (classic: number, doll: number, heroes: number) => new THREE.Color(themed(classic, doll, heroes));

/** Clay and gold are pressed into bricks, stones are not. */
export const LUMPS: Record<LumpKind, THREE.Color> = {
  clay: paint(0xb5764f, 0xff86bd, 0xb8683f),
  gold: paint(0xf0b32e, 0xffcf3a, 0xf0c04a),
  stone: paint(0x8f8b85, 0x7d6c9c, 0x4c6480),
};
/** Banknotes on the road. */
export const NOTE = paint(0x4fae6b, 0x1fae83, 0x2fcf96);
/** The boards that bring new soldiers. */
export const BOARD = paint(0x6fae7b, 0xe0218a, 0x18a08f);
