import * as THREE from "three";
import { COAL, DARK_WOOD, GOLD, SNOW, STEEL, WHITE } from "@/components/malinka/hill-paints";
import { Pile } from "@/components/malinka/pile";
import { LAUNCHER_PAINTS } from "@/components/skins/skin-paints";
import { color } from "@/components/theme/theme";
import type { ArmId, ThrowId } from "@/lib/malinka-arms";
import type { LauncherSkin } from "@/lib/skins";

export type InHands = ArmId | ThrowId | "cannon";

const GLASS = new THREE.Color(0x9fd8f2);
const GRIP = new THREE.Color(0x2b2e35);
const ORANGE = color(0xf07a18);

/** Where the snow comes out, in metres in front of the grip. */
export const MUZZLE: Record<ArmId, number> = { shovel: 0.9, flake: 0.3, hail: 0.36, flurry: 0.46, avalanche: 0.72, needle: 0.92, gale: 0.72, frost: 0.74, icicle: 1.06 };

/** Paints a long piece in the colours of a skin, one part after the other. */
function coat(pile: Pile, skin: LauncherSkin, [low, high]: readonly [number, number], half: number, [back, front]: readonly [number, number], shift = 0): void {
  const { colors, isStriped } = LAUNCHER_PAINTS[skin];
  const parts = Math.max(1, Math.round((front - back) / (isStriped ? 0.055 : 0.17)));
  for (let i = 0; i < parts; i++) {
    const [a, b] = [back + ((front - back) * i) / parts, back + ((front - back) * (i + 1)) / parts];
    pile.box([-half, half], [low, high], [a, b], new THREE.Color(colors[(i + shift) % colors.length]), { shade: 0.72 });
  }
}

/**
 * Everything one can hold, looking along z with the right hand at the zero point. Launchers have a ball of
 * snow on top that feeds them, so that nobody takes them for something else.
 */
function build(what: InHands, skin: LauncherSkin): THREE.BufferGeometry {
  const pile = new Pile();
  const trim = new THREE.Color(LAUNCHER_PAINTS[skin].trim);
  const grip = (z = 0, tall = 0.13) => pile.block([-0.022, 0.022], [z - 0.03, z + 0.035], (_, at) => -tall - (at - z) * 0.25, () => 0.005, GRIP);
  const barrel = (from: number, to: number, radius: number, y = 0.045) => {
    pile.bar([0, y, from], [0, y, to], radius, STEEL, 10);
    pile.bar([0, y, to - 0.05], [0, y, to], radius * 1.5, trim, 10);
    pile.ball(0, y, to - 0.004, [radius * 0.9, radius * 0.9, 0.012], COAL, 5, 10);
  };
  const hopper = (z: number, radius: number, y: number) => {
    pile.ball(0, y + radius * 0.8, z, [radius, radius * 0.95, radius], SNOW, 8, 12);
    pile.pillar(0, z, [y - 0.01, y + radius * 0.35], [radius * 0.62, radius * 0.72], trim, { sides: 10 });
  };
  const stock = (from: number, tall: number) => pile.block([-0.022, 0.022], [from, -0.03], (_, z) => 0.0 - ((-0.03 - z) / (-0.03 - from)) * tall, () => 0.062, new THREE.Color(LAUNCHER_PAINTS[skin].colors[0]));
  const magazine = (z: number, long: number) => pile.block([-0.02, 0.02], [z, z + 0.075], () => -long, () => 0, trim);
  const scope = (z: number, radius: number, long: number, y: number) => {
    pile.bar([0, y, z], [0, y, z + long], radius * 0.7, GRIP, 10);
    for (const [at, way] of [[z, -1], [z + long, 1]] as const) {
      pile.bar([0, y, at - 0.03], [0, y, at + 0.03], radius, GRIP, 12);
      pile.ball(0, y, at + way * 0.03, [radius * 0.85, radius * 0.85, 0.008], GLASS, 4, 10);
    }
    for (const at of [z + long * 0.3, z + long * 0.7]) pile.box([-0.012, 0.012], [0.08, y], [at - 0.015, at + 0.015], GRIP);
  };

  switch (what) {
    case "flake":
      coat(pile, skin, [0, 0.075], 0.022, [-0.045, 0.2]);
      barrel(0.2, 0.3, 0.017);
      hopper(0.115, 0.036, 0.075);
      // A notch at the back and a pin in front to aim over.
      for (const side of [-1, 1]) pile.box([side * 0.013 - 0.004, side * 0.013 + 0.004], [0.075, 0.088], [-0.04, -0.028], GRIP);
      pile.box([-0.003, 0.003], [0.075, 0.088], [0.185, 0.195], trim);
      grip();
      break;
    case "hail":
      coat(pile, skin, [-0.005, 0.085], 0.028, [-0.06, 0.24]);
      barrel(0.24, 0.36, 0.025);
      hopper(0.125, 0.046, 0.085);
      grip(0, 0.145);
      for (const side of [-1, 1]) pile.box([side * 0.016 - 0.005, side * 0.016 + 0.005], [0.085, 0.102], [-0.052, -0.036], GRIP);
      pile.box([-0.004, 0.004], [0.085, 0.108], [0.215, 0.232], trim);
      pile.box([-0.03, 0.03], [0.02, 0.03], [0.02, 0.2], trim);
      break;
    case "flurry":
      coat(pile, skin, [-0.01, 0.085], 0.028, [-0.09, 0.27]);
      barrel(0.27, 0.46, 0.02);
      hopper(0.185, 0.056, 0.085);
      pile.box([-0.03, 0.03], [0.028, 0.04], [-0.06, 0.24], trim);
      for (const side of [-1, 1]) pile.box([side * 0.016 - 0.004, side * 0.016 + 0.004], [0.085, 0.108], [-0.07, -0.05], GRIP);
      grip();
      magazine(0.12, 0.17);
      pile.bar([0, 0.06, -0.09], [0, 0.05, -0.26], 0.012, STEEL);
      pile.box([-0.02, 0.02], [-0.03, 0.075], [-0.28, -0.26], GRIP);
      break;
    case "avalanche":
      stock(-0.3, 0.09);
      coat(pile, skin, [-0.015, 0.09], 0.032, [-0.05, 0.26]);
      barrel(0.26, 0.72, 0.034, 0.05);
      pile.bar([0, -0.005, 0.26], [0, -0.005, 0.6], 0.022, STEEL, 8);
      pile.box([-0.035, 0.035], [-0.04, 0.02], [0.36, 0.52], DARK_WOOD);
      hopper(0.19, 0.066, 0.09);
      for (let i = 0; i < 4; i++) pile.bar([0.036, 0.055 - i * 0.021, 0.02], [0.036, 0.055 - i * 0.021, 0.09], 0.009, trim, 6);
      pile.ball(0, 0.092, 0.69, [0.008, 0.008, 0.008], GOLD, 5, 6);
      grip();
      break;
    case "needle":
      stock(-0.32, 0.08);
      coat(pile, skin, [0, 0.078], 0.024, [-0.05, 0.36]);
      barrel(0.36, 0.92, 0.014);
      scope(0.02, 0.026, 0.2, 0.125);
      hopper(0.3, 0.04, 0.078);
      pile.bar([0.024, 0.05, 0.02], [0.062, 0.038, 0.012], 0.006, STEEL, 5);
      pile.ball(0.066, 0.037, 0.011, [0.011, 0.011, 0.011], COAL, 5, 6);
      grip();
      magazine(0.1, 0.07);
      break;
    case "gale":
      stock(-0.3, 0.1);
      coat(pile, skin, [-0.012, 0.085], 0.029, [-0.06, 0.3]);
      pile.box([-0.031, 0.031], [-0.005, 0.075], [0.3, 0.5], DARK_WOOD);
      barrel(0.5, 0.72, 0.019);
      hopper(0.235, 0.056, 0.085);
      pile.box([-0.012, 0.012], [0.085, 0.1], [-0.045, 0.06], GRIP);
      for (const side of [-1, 1]) pile.box([side * 0.01 - 0.003, side * 0.01 + 0.003], [0.1, 0.112], [0.045, 0.058], GRIP);
      pile.bar([-0.03, 0.05, 0.1], [-0.052, 0.05, 0.1], 0.006, STEEL, 5);
      grip();
      // The curved magazine is how one knows it from afar.
      for (let i = 0; i < 4; i++) pile.box([-0.02, 0.02], [-0.05 - i * 0.045, -0.005 - i * 0.045], [0.12 + i * i * 0.007, 0.19 + i * i * 0.007], trim);
      pile.box([-0.005, 0.005], [0.06, 0.115], [0.66, 0.68], COAL);
      break;
    case "frost":
      stock(-0.28, 0.07);
      coat(pile, skin, [-0.01, 0.082], 0.027, [-0.06, 0.28]);
      coat(pile, skin, [0, 0.075], 0.031, [0.28, 0.52], 1);
      barrel(0.52, 0.74, 0.016);
      pile.box([-0.01, 0.01], [0.082, 0.118], [-0.04, 0.2], GRIP);
      hopper(0.25, 0.05, 0.08);
      pile.box([-0.0025, 0.0025], [0.075, 0.12], [0.49, 0.505], GRIP);
      grip();
      magazine(0.1, 0.15);
      break;
    case "icicle":
      stock(-0.36, 0.1);
      coat(pile, skin, [-0.012, 0.085], 0.031, [-0.06, 0.42]);
      barrel(0.42, 1.06, 0.021);
      scope(0, 0.038, 0.3, 0.15);
      hopper(0.36, 0.06, 0.085);
      grip();
      magazine(0.12, 0.1);
      for (const side of [-1, 1]) pile.bar([side * 0.02, 0.02, 0.62], [side * 0.075, -0.1, 0.7], 0.008, STEEL, 5);
      break;
    case "shovel":
      pile.bar([0, 0, -0.34], [0, 0, 0.56], 0.018, DARK_WOOD, 8);
      pile.bar([-0.07, 0, -0.34], [0.07, 0, -0.34], 0.018, trim, 8);
      pile.block([-0.15, 0.15], [0.54, 0.9], (_, z) => -0.02 + (z - 0.54) * 0.08, (_, z) => 0.0 + (z - 0.54) * 0.08, new THREE.Color(LAUNCHER_PAINTS[skin].colors[1 % LAUNCHER_PAINTS[skin].colors.length]), { shade: 0.9 });
      for (const side of [-0.15, 0.135]) pile.box([side, side + 0.015], [-0.02, 0.05], [0.54, 0.9], trim);
      break;
    case "burst":
      pile.ball(0, 0.05, 0.06, [0.088, 0.085, 0.088], SNOW, 8, 12);
      for (let i = 0; i < 6; i++) pile.ball(Math.sin(i * 2.4) * 0.07, 0.05 + Math.cos(i * 1.7) * 0.06, 0.06 + Math.cos(i * 2.4) * 0.07, [0.022, 0.022, 0.022], WHITE, 4, 6);
      break;
    case "flash":
      pile.pillar(0, 0.05, [-0.04, 0.1], [0.036, 0.036], GOLD, { sides: 10 });
      pile.pillar(0, 0.05, [0.1, 0.13], [0.024, 0.016], STEEL, { sides: 8 });
      for (const y of [0, 0.06]) pile.pillar(0, 0.05, [y, y + 0.02], [0.038, 0.038], WHITE, { sides: 10, shade: 1 });
      break;
    case "smoke":
      pile.pillar(0, 0.05, [-0.05, 0.1], [0.04, 0.04], color(0x9fb4c6), { sides: 10 });
      pile.pillar(0, 0.05, [0.1, 0.13], [0.026, 0.016], STEEL, { sides: 8 });
      pile.pillar(0, 0.05, [0.01, 0.05], [0.042, 0.042], WHITE, { sides: 10, shade: 1 });
      break;
    case "cannon":
      cannon(pile, 0.34);
      break;
  }
  return pile.build();
}

/** A small snow cannon: a barrel with a grille in front, on a stand. The zero point is its foot. */
export function cannon(pile: Pile, size: number): void {
  const s = (value: number) => value * size;
  pile.at(0, 0, 0);
  const ring = 12;
  for (let i = 0; i < ring; i++) {
    const [a, b] = [(i / ring) * Math.PI * 2, ((i + 1) / ring) * Math.PI * 2];
    for (const [from, to, radius, paint] of [[-0.5, 0.35, 0.4, ORANGE], [0.35, 0.55, 0.46, WHITE]] as const) {
      const at = (angle: number, share: number, z: number) => [s(Math.cos(angle) * radius * share), s(0.75 + Math.sin(angle) * radius * share), s(z)] as const;
      pile.quad(at(a, 1, from), at(b, 1, from), at(b, 1, to), at(a, 1, to), paint);
      pile.quad(at(b, 0.96, from), at(a, 0.96, from), at(a, 0.96, to), at(b, 0.96, to), COAL);
      pile.quad(at(a, 1, to), at(b, 1, to), at(b, 0.96, to), at(a, 0.96, to), paint);
    }
    pile.face([0, s(0.75), s(-0.5)], [s(Math.cos(b) * 0.4), s(0.75 + Math.sin(b) * 0.4), s(-0.5)], [s(Math.cos(a) * 0.4), s(0.75 + Math.sin(a) * 0.4), s(-0.5)], COAL);
    pile.face([0, s(0.75), s(-0.2)], [s(Math.cos(a) * 0.4), s(0.75 + Math.sin(a) * 0.4), s(-0.2)], [s(Math.cos(b) * 0.4), s(0.75 + Math.sin(b) * 0.4), s(-0.2)], COAL);
  }
  pile.bar([0, s(0.75), s(-0.1)], [0, s(0.75), s(0.42)], s(0.09), STEEL, 8);
  for (const side of [-1, 1]) {
    pile.bar([s(side * 0.4), s(0.75), 0], [s(side * 0.42), 0, s(0.32)], s(0.045), STEEL, 6);
    pile.bar([s(side * 0.4), s(0.75), 0], [s(side * 0.42), 0, s(-0.36)], s(0.045), STEEL, 6);
  }
  pile.box([s(-0.16), s(0.16)], [s(1.12), s(1.3)], [s(-0.3), s(0)], COAL);
}

const known = new Map<string, THREE.BufferGeometry>();

/** The shape of something in a paint. Every one is made once and shared by everybody who holds it. */
export function launcherShape(what: InHands, skin: LauncherSkin): THREE.BufferGeometry {
  const key = `${what}/${skin}`;
  let shape = known.get(key);
  if (!shape) {
    shape = build(what, skin);
    known.set(key, shape);
  }
  return shape;
}

export function forgetLaunchers(): void {
  for (const shape of known.values()) shape.dispose();
  known.clear();
}
