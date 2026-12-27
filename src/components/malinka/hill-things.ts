import * as THREE from "three";
import {
  COAL,
  DARK_STONE,
  DARK_WOOD,
  GLASS,
  GOLD,
  ICE,
  RED,
  SHADY_SNOW,
  SNOW,
  STEEL,
  STONE,
  TINTS,
  WHITE,
  WOOD,
} from "@/components/malinka/hill-paints";
import { Pile } from "@/components/malinka/pile";
import { Signs, type SignPlan } from "@/components/malinka/signs";
import { color } from "@/components/theme/theme";
import { pl } from "@/i18n/pl";
import { chance } from "@/lib/cave-hills";
import { groundHeight } from "@/lib/malinka-ground";
import { SOLIDS, topAt, type Solid } from "@/lib/malinka-solids";

const CREAM = color(0xf4ead6);
const STRAW = color(0xe2c79a);
const ORANGE = color(0xf28c3a);
const RUBBER = new THREE.Color(0x1f2024);
const LAMP = new THREE.Color(0xfff2c4);
const css = (paint: THREE.Color) => `#${paint.getHexString()}`;

const darker = (paint: THREE.Color, share: number) => paint.clone().multiplyScalar(share);

/** The middle of a solid and its sizes. */
function measures({ left, right, back, front, bottom, top }: Solid) {
  return { x: (left + right) / 2, z: (back + front) / 2, wide: right - left, deep: front - back, bottom, top, tall: top - bottom };
}

/** Everything that stands on the hill, drawn exactly as large as it is for the rules. */
export class HillThings {
  readonly pile = new Pile();
  readonly signs = new Signs();

  constructor() {
    for (const solid of SOLIDS) this.draw(solid);
  }

  private draw(solid: Solid): void {
    switch (solid.is) {
      case "boards":
        return this.boards(solid);
      case "banner":
        return this.banner(solid);
      case "rail":
        return this.rail(solid);
      case "concrete":
        return this.plain(solid, solid.tint ? darker(STONE, 1.12) : STONE, solid.top > -0.5 ? SHADY_SNOW : undefined);
      case "plaster":
        return this.plain(solid, CREAM);
      case "wood":
        return solid.top - solid.bottom > 2.4 ? this.cabin(solid) : this.plain(solid, WOOD);
      case "planks":
        return this.planks(solid);
      case "stairs":
        return this.stairs(solid);
      case "ice":
        return this.track(solid);
      case "deck":
        return this.plain(solid, STONE, SNOW);
      case "roof":
        return this.roof(solid);
      case "metal":
        return this.plain(solid, STEEL);
      case "container":
        return this.container(solid);
      case "crate":
        return this.crate(solid);
      case "van":
        return this.van(solid);
      case "bus":
        return this.bus(solid);
      case "car":
        return this.car(solid);
      case "groomer":
        return this.groomer(solid);
      case "booth":
        return this.booth(solid);
      case "stand":
        return this.stand(solid);
      case "podium":
        return this.podium(solid);
      case "drift":
        return this.drift(solid);
      case "snowman":
        return this.snowman(solid);
      case "log":
        return this.log(solid);
      case "pylon":
        return this.pylon(solid);
      default:
        // Trees and the net around the field are drawn with the scenery.
        return;
    }
  }

  /** The solid itself in one colour. */
  private plain(solid: Solid, paint: THREE.Color, top?: THREE.Color, shade?: number): void {
    const { left, right, back, front, bottom, thick } = solid;
    const high = (x: number, z: number) => topAt(solid, x, z);
    this.pile.at().block([left, right], [back, front], thick > 0 ? (x, z) => high(x, z) - thick : () => bottom, high, paint, { top, shade });
  }

  private boards(solid: Solid): void {
    const { left, right, back, front, thick, tint } = solid;
    const high = (x: number, z: number) => topAt(solid, x, z);
    const isAlongX = right - left > front - back;
    const piece = isAlongX ? Math.floor(left / 2.5) : Math.floor(back / 3);
    const paint = tint === 1 ? WHITE : TINTS[Math.abs(piece * 7 + tint) % TINTS.length];
    const low = thick > 0 ? (x: number, z: number) => high(x, z) - thick : () => solid.bottom;
    this.pile.at();
    this.pile.block([left, right], [back, front], low, (x, z) => high(x, z) - 0.16, tint === 1 ? WHITE : darker(paint, 1), { shade: 0.75 });
    const [px, pz] = isAlongX ? [0, 0.02] : [0.02, 0];
    this.pile.block([left - px, right + px], [back - pz, front + pz], (x, z) => high(x, z) - 0.16, high, tint === 1 ? RED : WHITE, { shade: 0.95 });
  }

  private banner(solid: Solid): void {
    const { x, z, wide, bottom, top } = measures(solid);
    const { pile, signs } = this;
    pile.at();
    for (const side of [solid.left + 0.05, solid.right - 0.05]) pile.bar([side, bottom, z], [side, top + 0.12, z], 0.055, STEEL);
    const paint = TINTS[solid.tint % TINTS.length];
    const ground = Math.min(groundHeight(solid.left, z), groundHeight(solid.right, z));
    pile.box([solid.left, solid.right], [bottom, top], [solid.back, solid.front], darker(paint, 0.85), { top: SNOW });
    const names = pl.malinka.signs.banners;
    const plan: SignPlan = { text: names[solid.tint % names.length], paint: css(paint), letters: "#ffffff", shape: 0.98, motif: (["rings", "stripes", "peaks"] as const)[solid.tint % 3] };
    const [low, tall] = [ground + 0.1, top - ground - 0.16];
    signs.upright(plan, x, low + tall / 2, solid.front + 0.012, wide - 0.1, tall, "south");
    signs.upright(plan, x, low + tall / 2, solid.back - 0.012, wide - 0.1, tall, "north");
  }

  private rail(solid: Solid): void {
    this.plain(solid, color(0xc9d3dc), STEEL, 0.9);
  }

  /** Walls of round beams, a steep roof with snow on it, windows with light in them, and icicles. */
  private cabin(solid: Solid): void {
    const { x, z, wide, deep, bottom, top } = measures(solid);
    const { pile } = this;
    const ground = groundHeight(x, z);
    const paint = [WOOD, DARK_WOOD, color(0x9b6b45)][solid.tint % 3];
    const low = Math.min(bottom, ground);
    pile.at();
    const beam = 0.31;
    const rows = Math.ceil((top - low) / beam);
    for (let row = 0; row < rows; row++) {
      const y = low + row * beam;
      const inside = row % 2 ? 0.035 : 0;
      pile.box([solid.left + inside, solid.right - inside], [y, Math.min(top, y + beam)], [solid.back + inside, solid.front - inside], darker(paint, 0.88 + chance(row, solid.tint, 81) * 0.2), { shade: 0.72 });
    }
    // The roof stands over on all sides. It is higher than anybody can jump, so it is only for the eyes.
    const over = 0.45;
    const rise = Math.min(wide, deep) * 0.42;
    const isLong = wide >= deep;
    const [halfX, halfZ] = [wide / 2 + over, deep / 2 + over];
    pile.at(x, top, z, isLong ? 0 : Math.PI / 2);
    const [long, half] = isLong ? [halfX, halfZ] : [halfZ, halfX];
    for (const side of [1, -1]) {
      const [a, b] = side > 0 ? [-long, long] : [long, -long];
      pile.quad([a, -0.06, side * half], [b, -0.06, side * half], [b, rise, 0], [a, rise, 0], SNOW, 0.93);
      pile.quad([a, -0.24, side * half], [b, -0.24, side * half], [b, -0.06, side * half], [a, -0.06, side * half], DARK_WOOD);
      pile.quad([b, -0.24, side * half], [a, -0.24, side * half], [a, rise - 0.2, 0], [b, rise - 0.2, 0], DARK_WOOD);
      const end = side * (long - over);
      pile.face([end, 0, side * (half - over)], [end, 0, -side * (half - over)], [end, rise - 0.3, 0], darker(paint, 0.95));
      for (let i = 0; i < 9; i++) {
        const at = -long + 0.3 + (i / 8) * (long * 2 - 0.6);
        pile.pillar(at, side * (half - 0.02), [-0.3 - chance(i, solid.tint + side, 82) * 0.3, -0.2], [0.001, 0.035], ICE, { sides: 4, shade: 1 });
      }
    }
    pile.at();
    const door = [x - wide * 0.22, x - wide * 0.22 + 0.95] as const;
    const face = solid.front;
    pile.box(door, [ground, ground + 1.95], [face, face + 0.05], DARK_WOOD);
    pile.box([door[1] - 0.2, door[1] - 0.12], [ground + 0.95, ground + 1.05], [face + 0.05, face + 0.1], GOLD);
    for (const [from, isBack] of [[x + wide * 0.08, false], [x - wide * 0.3, true], [x + wide * 0.18, true]] as const) {
      const [near, far] = isBack ? [solid.back - 0.05, solid.back] : [face, face + 0.05];
      pile.box([from, from + 1.1], [ground + 1, ground + 1.9], [near, far], LAMP, { shade: 1 });
      pile.box([from + 0.52, from + 0.58], [ground + 1, ground + 1.9], [near - 0.01, far + 0.01], DARK_WOOD);
      pile.box([from - 0.08, from + 1.18], [ground + 0.9, ground + 1], [near - 0.04, far + 0.04], SNOW);
    }
    // A chimney.
    pile.box([x + wide * 0.24, x + wide * 0.24 + 0.55], [top + rise * 0.2, top + rise + 0.7], [z - 0.28, z + 0.28], darker(STONE, 0.8), { top: SNOW });
  }

  private planks(solid: Solid): void {
    const { left, right, back, front } = solid;
    this.plain(solid, WOOD, darker(STRAW, 0.8));
    const isAlongX = right - left > front - back;
    const { pile } = this;
    pile.at();
    const [from, to] = isAlongX ? [left, right] : [back, front];
    for (let at = from + 0.4; at < to; at += 0.4) {
      const [x, z] = isAlongX ? [[at, at + 0.025] as const, [back, front] as const] : [[left, right] as const, [at, at + 0.025] as const];
      pile.quad([x[0], topAt(solid, x[0], z[1]) + 0.006, z[1]], [x[1], topAt(solid, x[1], z[1]) + 0.006, z[1]], [x[1], topAt(solid, x[1], z[0]) + 0.006, z[0]], [x[0], topAt(solid, x[0], z[0]) + 0.006, z[0]], DARK_WOOD);
    }
  }

  /** For the rules stairs are a slope; the steps are only drawn. */
  private stairs(solid: Solid): void {
    const { left, right, back, front, bottom, riseX } = solid;
    const isAcross = riseX !== 0;
    const [from, to] = isAcross ? [left, right] : [back, front];
    const steps = Math.max(2, Math.round((to - from) / 0.34));
    const isOutside = bottom < 15 && solid.top !== 0;
    this.pile.at();
    for (let i = 0; i < steps; i++) {
      const [a, b] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
      const middle = (a + b) / 2;
      const high = isAcross ? topAt(solid, middle, back) : topAt(solid, left, middle);
      const low = Math.max(bottom, high - 1.4);
      const look = { top: i % 2 && isOutside ? SHADY_SNOW : darker(STRAW, 0.86), shade: 0.7 };
      if (isAcross) this.pile.box([a, b], [low, high], [back, front], STONE, look);
      else this.pile.box([left, right], [low, high], [a, b], WOOD, look);
    }
    // What is below the steps is closed.
    this.pile.block([left, right], [back, front], () => bottom, (x, z) => Math.max(bottom + 0.01, topAt(solid, x, z) - 0.5), isAcross ? STONE : DARK_WOOD);
  }

  /** The track with its two grooves and a line of lights on both sides. */
  private track(solid: Solid): void {
    const { left, right, back, front } = solid;
    this.plain(solid, darker(STONE, 1.05), ICE, 0.7);
    const { pile } = this;
    pile.at();
    const strip = (x: number, wide: number, paint: THREE.Color, up: number) => {
      const y = (z: number) => topAt(solid, x, z) + up;
      pile.quad([x, y(front), front], [x + wide, y(front), front], [x + wide, y(back), back], [x, y(back), back], paint);
    };
    for (const x of [-0.42, 0.2]) strip(x, 0.22, color(0x6fb2d6), 0.012);
    for (const x of [left + 0.12, right - 0.24]) strip(x, 0.12, color(0x3f8f5c), 0.012);
    for (let z = back + 0.5; z < front; z += 1.5) {
      for (const x of [left - 0.26, right + 0.14]) {
        const y = topAt(solid, left, z) + 0.72;
        pile.box([x, x + 0.12], [y, y + 0.1], [z - 0.1, z + 0.1], LAMP, { shade: 1 });
      }
    }
  }

  /** Snow lies thick on every roof. */
  private roof(solid: Solid): void {
    const { left, right, back, front, bottom, top } = solid;
    const { pile } = this;
    pile.at().box([left, right], [bottom, top], [back, front], solid.tint ? RED : DARK_WOOD, { top: SNOW });
    pile.box([left + 0.12, right - 0.12], [top, top + 0.24], [back + 0.12, front - 0.12], SNOW, { shade: 0.9 });
    for (let i = 0; i < 12; i++) {
      const x = left + ((i + 0.5) / 12) * (right - left);
      pile.pillar(x, front - 0.03, [bottom - 0.12 - chance(i, solid.tint, 83) * 0.32, bottom], [0.001, 0.04], ICE, { sides: 4, shade: 1 });
    }
  }

  private container(solid: Solid): void {
    const { left, right, back, front, bottom, top } = solid;
    const paint = [TINTS[0], TINTS[1], TINTS[3]][solid.tint % 3];
    const { pile } = this;
    pile.at().box([left + 0.05, right - 0.05], [bottom, top], [back + 0.05, front - 0.05], darker(paint, 0.86), { top: SNOW });
    const isAlongX = right - left > front - back;
    const [from, to] = isAlongX ? [left, right] : [back, front];
    for (let at = from + 0.12; at < to - 0.14; at += 0.36) {
      if (isAlongX) for (const z of [back, front - 0.05]) pile.box([at, at + 0.17], [bottom, top - 0.12], [z, z + 0.05], paint);
      else for (const x of [left, right - 0.05]) pile.box([x, x + 0.05], [bottom, top - 0.12], [at, at + 0.17], paint);
    }
    for (const y of [bottom, top - 0.14]) pile.box([left, right], [y, y + 0.14], [back, front], darker(paint, 0.7), { top: SNOW });
    pile.box([left + 0.1, right - 0.1], [top, top + 0.14], [back + 0.1, front - 0.1], SNOW, { shade: 0.92 });
  }

  private crate(solid: Solid): void {
    const { left, right, back, front, bottom, top } = solid;
    const { pile } = this;
    const paint = solid.tint ? color(0xb98a56) : WOOD;
    pile.at().box([left + 0.05, right - 0.05], [bottom, top - 0.03], [back + 0.05, front - 0.05], paint);
    const edge = 0.12;
    const dark = darker(paint, 0.72);
    for (const x of [left, right - edge]) for (const z of [back, front - edge]) pile.box([x, x + edge], [bottom, top], [z, z + edge], dark);
    for (const y of [Math.max(bottom, top - 1.2), top - edge]) {
      for (const z of [back, front - 0.06]) pile.box([left, right], [y, y + edge], [z, z + 0.06], dark);
      for (const x of [left, right - 0.06]) pile.box([x, x + 0.06], [y, y + edge], [back, front], dark);
    }
    pile.box([left + 0.12, right - 0.12], [top - 0.04, top + 0.03], [back + 0.12, front - 0.12], SNOW, { shade: 1 });
  }

  /** Puts a car of any kind down lengthwise; its front looks along its own z. */
  private park(solid: Solid): { long: number; half: number; low: number; high: number } {
    const { x, z, wide, deep, bottom, top } = measures(solid);
    const isAlongX = wide > deep;
    this.pile.at(x, 0, z, isAlongX ? Math.PI / 2 : 0);
    const low = Math.max(bottom, bottom < -1 ? bottom : groundHeight(x, z) - 0.05);
    return { long: Math.max(wide, deep) / 2, half: Math.min(wide, deep) / 2, low, high: top };
  }

  private wheels(long: number, half: number, low: number, radius: number, places: readonly number[]): void {
    for (const z of places) {
      for (const side of [-1, 1]) {
        this.pile.bar([side * (half - 0.26), low + radius, z * long], [side * (half + 0.01), low + radius, z * long], radius, RUBBER, 12);
        this.pile.bar([side * (half - 0.02), low + radius, z * long], [side * (half + 0.03), low + radius, z * long], radius * 0.5, STEEL, 8);
      }
    }
  }

  /** For television it is white with a dish on its roof, and the one in the tunnel delivers parcels. */
  private van(solid: Solid): void {
    const { long, half, low, high } = this.park(solid);
    const { pile } = this;
    const [body, stripe] = solid.tint ? [TINTS[1], WHITE] : [WHITE, RED];
    pile.box([-half, half], [low + 0.35, high], [-long, long * 0.52], body, { top: SNOW });
    pile.block([-half, half], [long * 0.52, long], () => low + 0.35, (_, z) => (z > long * 0.9 ? low + 1.25 : high - 0.1), body, { top: GLASS });
    pile.box([-half - 0.015, half + 0.015], [low + 0.95, low + 1.2], [-long + 0.02, long * 0.5], stripe, { shade: 1 });
    pile.box([-half - 0.02, half + 0.02], [low + 1.35, high - 0.5], [long * 0.36, long * 0.6], GLASS, { shade: 1 });
    for (const side of [-1, 1]) {
      pile.box([side * half * 0.72 - 0.16, side * half * 0.72 + 0.16], [low + 0.7, low + 0.95], [long, long + 0.03], LAMP, { shade: 1 });
      pile.box([side * half * 0.8 - 0.1, side * half * 0.8 + 0.1], [low + 0.7, low + 1], [-long - 0.03, -long], RED, { shade: 1 });
    }
    this.wheels(long, half, low, 0.36, [-0.62, 0.62]);
    if (solid.tint) return;
    pile.bar([0, high, -long * 0.4], [0, high + 0.55, -long * 0.4], 0.05, STEEL);
    pile.ball(0, high + 0.75, -long * 0.4, [0.62, 0.62, 0.16], WHITE);
    pile.bar([0, high + 0.75, -long * 0.4 + 0.1], [0, high + 0.75, -long * 0.4 + 0.5], 0.03, COAL);
  }

  private bus(solid: Solid): void {
    const { long, half, low, high } = this.park(solid);
    const { pile } = this;
    const body = TINTS[0];
    pile.box([-half, half], [low + 0.32, high], [-long, long], body, { top: SNOW });
    pile.box([-half - 0.015, half + 0.015], [low + 0.7, low + 1.05], [-long - 0.01, long + 0.01], WHITE, { shade: 1 });
    for (let i = 0; i < 9; i++) {
      const z = -long + 0.4 + (i * (long * 2 - 0.8)) / 9;
      pile.box([-half - 0.02, half + 0.02], [low + 1.35, high - 0.45], [z, z + ((long * 2 - 0.8) / 9) * 0.84], GLASS, { shade: 1 });
    }
    for (const z of [-long - 0.02, long]) pile.box([-half + 0.15, half - 0.15], [low + 1.3, high - 0.4], [z, z + 0.02], GLASS, { shade: 1 });
    pile.box([-half + 0.1, half - 0.1], [high, high + 0.2], [-long + 0.1, long - 0.1], SNOW, { shade: 0.92 });
    this.wheels(long, half, low, 0.46, [-0.66, 0.6]);
  }

  private car(solid: Solid): void {
    const { long, half, low, high } = this.park(solid);
    const { pile } = this;
    const body = TINTS[(solid.tint * 2 + 2) % TINTS.length];
    pile.box([-half, half], [low + 0.28, low + 0.86], [-long, long], body);
    pile.block([-half + 0.1, half - 0.1], [-long * 0.62, long * 0.4], () => low + 0.86, () => high - 0.02, GLASS, { top: SNOW });
    for (const z of [-long * 0.62, -long * 0.1, long * 0.36]) pile.box([-half + 0.08, half - 0.08], [low + 0.86, high - 0.02], [z, z + 0.08], body);
    pile.box([-half + 0.06, half - 0.06], [high - 0.06, high + 0.1], [-long * 0.62, long * 0.4], SNOW, { shade: 0.92 });
    for (const side of [-1, 1]) {
      pile.box([side * half * 0.68 - 0.14, side * half * 0.68 + 0.14], [low + 0.52, low + 0.7], [long, long + 0.03], LAMP, { shade: 1 });
      pile.box([side * half * 0.7 - 0.12, side * half * 0.7 + 0.12], [low + 0.52, low + 0.7], [-long - 0.03, -long], RED, { shade: 1 });
    }
    this.wheels(long, half, low, 0.33, [-0.6, 0.62]);
  }

  /** The snow groomer that rolls the slope at night, with its blade in front. */
  private groomer(solid: Solid): void {
    const { long, half, low, high } = this.park(solid);
    const { pile } = this;
    for (const side of [-1, 1]) {
      pile.box([side * half - (side > 0 ? 0.62 : 0), side * half + (side > 0 ? 0 : 0.62)], [low, low + 0.78], [-long * 0.86, long * 0.7], RUBBER);
      for (let i = 0; i < 9; i++) {
        const z = -long * 0.84 + i * ((long * 1.52) / 9);
        pile.box([side * half - (side > 0 ? 0.64 : -0.02), side * half + (side > 0 ? -0.02 : 0.64)], [low + 0.02, low + 0.84], [z, z + 0.09], STEEL);
      }
    }
    pile.box([-half + 0.5, half - 0.5], [low + 0.5, low + 1.25], [-long, long * 0.72], RED, { top: SNOW });
    pile.block([-half + 0.55, half - 0.55], [-long * 0.1, long * 0.6], () => low + 1.25, (_, z) => (z > 0 ? high - 0.1 : high), GLASS, { top: RED });
    for (const x of [-half + 0.55, half - 0.63]) for (const z of [-long * 0.1, long * 0.6 - 0.08]) pile.box([x, x + 0.08], [low + 1.25, high - 0.05], [z, z + 0.08], RED);
    pile.box([-half, half], [low + 0.12, low + 0.95], [long * 0.84, long], ORANGE);
    for (const x of [-0.7, 0.7]) pile.bar([x, low + 0.6, long * 0.7], [x, low + 0.55, long * 0.86], 0.07, STEEL);
    pile.bar([0, high, 0], [0, high + 0.2, 0], 0.1, ORANGE, 8);
    // The roller behind it leaves the fine lines in the snow.
    pile.bar([-half + 0.1, low + 0.25, -long + 0.06], [half - 0.1, low + 0.25, -long + 0.06], 0.22, DARK_STONE, 8);
  }

  private booth(solid: Solid): void {
    const { x, z, wide, bottom, top } = measures(solid);
    const { pile, signs } = this;
    const paint = [TINTS[2], TINTS[1], TINTS[0]][solid.tint % 3];
    const ground = groundHeight(x, z);
    pile.at().box([solid.left, solid.right], [bottom, top], [solid.back, solid.front], CREAM, { top: SNOW });
    const face = solid.front;
    pile.box([solid.left - 0.02, solid.right + 0.02], [bottom, ground + 0.95], [solid.back - 0.02, face + 0.02], paint);
    pile.box([x - wide * 0.36, x + wide * 0.36], [ground + 1.05, ground + 1.9], [face, face + 0.02], COAL, { shade: 1 });
    pile.box([x - wide * 0.4, x + wide * 0.4], [ground + 0.95, ground + 1.05], [face, face + 0.3], WOOD);
    const stripes = 7;
    for (let i = 0; i < stripes; i++) {
      const [a, b] = [solid.left + (wide * i) / stripes, solid.left + (wide * (i + 1)) / stripes];
      pile.quad([a, ground + 1.92, face + 0.62], [b, ground + 1.92, face + 0.62], [b, ground + 2.25, face], [a, ground + 2.25, face], i % 2 ? WHITE : paint);
      pile.quad([b, ground + 1.9, face + 0.62], [a, ground + 1.9, face + 0.62], [a, ground + 2.23, face], [b, ground + 2.23, face], darker(paint, 0.6));
    }
    pile.box([solid.left - 0.15, solid.right + 0.15], [top, top + 0.22], [solid.back - 0.15, face + 0.15], SNOW, { shade: 0.9 });
    const text = [pl.malinka.signs.tickets, pl.malinka.signs.ski, pl.malinka.signs.tea][solid.tint % 3];
    const plan: SignPlan = { text, paint: css(paint), letters: "#ffffff", shape: 5 };
    signs.upright(plan, x, ground + 2.4, face + 0.03, wide * 0.92, wide * 0.18, "south");
    signs.upright(plan, x, ground + 1.7, solid.back - 0.03, wide * 0.92, wide * 0.18, "north");
  }

  private stand(solid: Solid): void {
    const { left, right, back, front, top } = solid;
    this.plain(solid, darker(STONE, 0.95), SHADY_SNOW);
    const paint = TINTS[(solid.tint * 2 + 1) % TINTS.length];
    const isWest = right < 0;
    const [from, to] = isWest ? [left + 0.15, left + 0.75] : [right - 0.75, right - 0.15];
    this.pile.at();
    for (let z = back + 0.15; z < front - 0.5; z += 0.72) this.pile.box([from, to], [top, top + 0.045], [z, z + 0.56], paint, { shade: 1 });
  }

  private podium(solid: Solid): void {
    const { x, wide, top } = measures(solid);
    this.plain(solid, WHITE, [GOLD, STEEL, color(0xc98a4b)][solid.tint % 3]);
    const plan: SignPlan = { text: String(solid.tint + 1), paint: "#ffffff", letters: "#d9443f", shape: 1 };
    const size = Math.min(wide, top) * 0.8;
    this.signs.upright(plan, x, top / 2, solid.front + 0.01, size, size, "south");
    this.signs.upright(plan, x, top / 2, solid.back - 0.01, size, size, "north");
  }

  private drift(solid: Solid): void {
    const { x, z, wide, top } = measures(solid);
    const ground = groundHeight(x, z);
    const [radius, tall] = [wide / 2, top - ground];
    const low = Math.min(solid.bottom, ground - 0.3);
    this.pile.at().turned(x, z, [[radius * 1.16, low], [radius * 1.08, ground + 0.05], [radius * 0.99, ground + tall * 0.4], [radius * 0.86, ground + tall * 0.74], [radius * 0.55, ground + tall * 0.95], [0, ground + tall]], SNOW, { shade: 0.86, sides: 18 });
  }

  /** The last one who has stood here was a figure of snow all along. */
  private snowman(solid: Solid): void {
    const { x, z } = measures(solid);
    snowman(this.pile, x, groundHeight(x, z), z, chance(Math.round(x), Math.round(z), 84) * 6, TINTS[Math.abs(Math.round(x)) % TINTS.length]);
  }

  private log(solid: Solid): void {
    const { x, z, wide, deep, bottom, top } = measures(solid);
    const isAlongX = wide > deep;
    const [long, radius] = [Math.max(wide, deep) / 2, Math.min(wide, deep) / 2];
    const y = top - radius;
    const [a, b] = isAlongX ? [[x - long, y, z] as const, [x + long, y, z] as const] : [[x, y, z - long] as const, [x, y, z + long] as const];
    this.pile.at().bar(a, b, radius, DARK_WOOD, 10);
    this.pile.bar([a[0], y + radius * 0.4, a[2]], [b[0], y + radius * 0.4, b[2]], radius * 0.72, SNOW, 8);
    for (const end of [a, b]) this.pile.ball(end[0], y, end[2], isAlongX ? [0.02, radius * 0.92, radius * 0.92] : [radius * 0.92, radius * 0.92, 0.02], STRAW, 5, 10);
    this.plain({ ...solid, top: Math.max(bottom + 0.05, y - radius * 0.6) }, DARK_WOOD);
  }

  /** A mast of the lift with its rollers, or a leg of the gate at the end of the outrun. */
  private pylon(solid: Solid): void {
    const { x, z, bottom, top, wide } = measures(solid);
    const { pile } = this;
    pile.at();
    if (solid.tint) {
      const rings = 8;
      for (let i = 0; i < rings; i++) {
        const [low, high] = [bottom + ((top - bottom) * i) / rings, bottom + ((top - bottom) * (i + 1)) / rings];
        pile.pillar(x, z, [low, high], [wide / 2, wide / 2], i % 2 ? WHITE : RED, { sides: 14, shade: 1 });
      }
      return;
    }
    pile.pillar(x, z, [bottom, bottom + 0.7], [wide * 0.75, wide * 0.68], STONE, { sides: 10 });
    pile.pillar(x, z, [bottom + 0.6, top], [wide / 2, wide * 0.32], STEEL, { sides: 12 });
    pile.bar([x - 1.75, top, z], [x + 1.75, top, z], 0.13, STEEL, 8);
    for (const side of [-1.3, 1.3]) {
      pile.bar([x + side, top - 0.16, z - 0.8], [x + side, top - 0.16, z + 0.8], 0.06, DARK_STONE);
      for (const at of [-0.7, -0.25, 0.25, 0.7]) pile.bar([x + side - 0.08, top - 0.05, z + at], [x + side + 0.08, top - 0.05, z + at], 0.15, COAL, 10);
    }
    for (let y = bottom + 1.2; y < top - 0.4; y += 0.5) pile.bar([x - 0.22, y, z + wide * 0.44], [x + 0.22, y, z + wide * 0.44], 0.025, COAL, 4);
  }
}

/** Three balls of snow with a carrot, eyes and buttons of coal, and a scarf in some colour. */
export function snowman(pile: Pile, x: number, y: number, z: number, turn: number, scarf: THREE.Color, withHat = true): void {
  pile.at(x, y, z, turn);
  pile.ball(0, 0.38, 0, [0.52, 0.47, 0.52], SNOW, 8, 14);
  pile.ball(0, 0.96, 0, [0.39, 0.36, 0.39], SNOW, 8, 14);
  pile.ball(0, 1.42, 0, [0.27, 0.27, 0.27], SNOW, 8, 12);
  pile.bar([0, 1.41, 0.22], [0, 1.37, 0.55], 0.045, ORANGE, 6);
  for (const side of [-1, 1]) {
    pile.ball(side * 0.1, 1.5, 0.23, [0.035, 0.035, 0.03], COAL, 4, 6);
    pile.bar([side * 0.3, 1.05, 0], [side * 0.78, 1.32, 0.1], 0.026, DARK_WOOD, 5);
    pile.bar([side * 0.62, 1.23, 0.06], [side * 0.74, 1.44, 0.02], 0.018, DARK_WOOD, 4);
  }
  for (const height of [0.82, 0.98, 1.12]) pile.ball(0, height, 0.36 - Math.abs(height - 0.96) * 0.3, [0.035, 0.035, 0.03], COAL, 4, 6);
  pile.pillar(0, 0, [1.17, 1.27], [0.27, 0.25], scarf, { sides: 12, shade: 0.85 });
  pile.box([0.08, 0.2], [0.86, 1.2], [0.24, 0.31], scarf);
  if (!withHat) return;
  pile.pillar(0, 0, [1.6, 1.63], [0.3, 0.3], COAL, { sides: 12 });
  pile.pillar(0, 0, [1.63, 1.86], [0.2, 0.19], COAL, { sides: 12 });
}
