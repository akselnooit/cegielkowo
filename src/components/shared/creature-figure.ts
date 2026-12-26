import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FigureBatch, type Pose } from "@/components/shared/part-batch";
import { crystal, cut, turned } from "@/components/theme/shapes";
import { THEME, dyedColor, themed } from "@/components/theme/theme";

const plain = (hex: number) => new THREE.Color(hex);

export const WHITE = plain(0xffffff);
export const DARK = plain(0x1c1b19);
export const CREATURE_COLORS = [0x6fbf73, 0xf2a65a, 0x5fb3d4, 0xe88aa5, 0xf0c94b, 0x9d7fd1].map(dyedColor);

/** One piece of a creature: a shape, its place, and a colour, or null for the colour of the creature itself. */
interface Piece {
  shape: THREE.BufferGeometry;
  at: [number, number, number];
  hue: THREE.Color | null;
  castShadow?: boolean;
  swing?: number;
}

function joined(...shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const whole = mergeGeometries(shapes);
  for (const shape of shapes) shape.dispose();
  return whole;
}

/** A bow with two loops and a knot, as wide as `size`. */
export function bowShape(size: number): THREE.BufferGeometry {
  const loop = (side: number) =>
    new THREE.ConeGeometry(0.3 * size, 0.46 * size, 10).rotateZ(side * (Math.PI / 2)).scale(1, 1, 0.6).translate(side * 0.25 * size, 0, 0);
  return joined(loop(-1), loop(1), new THREE.SphereGeometry(0.13 * size, 10, 8));
}

const body = (): Piece => ({ shape: new THREE.SphereGeometry(0.62, 18, 14).scale(1, 1.05, 0.92), at: [0, 0.74, 0], hue: null });
const feet = (hue: THREE.Color | null): Piece[] =>
  [-1, 1].map((side) => ({ shape: new THREE.SphereGeometry(0.19, 10, 8), at: [side * 0.26, 0.15, 0.1], hue, swing: -side }));
const eyes = (white: THREE.Color, dark: THREE.Color): Piece[] =>
  [-1, 1].flatMap((side): Piece[] => [
    { shape: new THREE.SphereGeometry(0.17, 12, 10), at: [side * 0.21, 0.92, 0.46], hue: white, castShadow: false },
    { shape: new THREE.SphereGeometry(0.08, 8, 8), at: [side * 0.19, 0.91, 0.6], hue: dark, castShadow: false },
  ]);

/** Round, with horns and big eyes. */
function classicPieces(): Piece[] {
  const horn = (side: number): Piece => ({
    shape: new THREE.ConeGeometry(0.13, 0.34, 8).rotateZ(-side * 0.35),
    at: [side * 0.32, 1.38, 0],
    hue: plain(0xf3e3c0),
  });
  return [body(), horn(-1), horn(1), ...eyes(WHITE, DARK), ...feet(null)];
}

/** With a big bow, rosy cheeks, long lashes, a skirt and little shoes. */
function dollPieces(): Piece[] {
  const [rose, blush] = [plain(0xff3f9b), plain(0xff9cc6)];
  const lashes = (side: number) =>
    joined(
      ...[0.1, 0.45, 0.8].map((turn, i) =>
        new THREE.BoxGeometry(0.035, 0.13, 0.03).translate(0, 0.2, 0).rotateZ(-side * turn).translate(0, 0, i * -0.012)
      )
    );
  const cheek = (side: number): Piece => ({
    shape: new THREE.SphereGeometry(0.1, 10, 8).scale(1, 0.7, 0.5),
    at: [side * 0.36, 0.68, 0.45],
    hue: blush,
    castShadow: false,
  });
  return [
    body(),
    { shape: bowShape(0.95), at: [0, 1.42, 0.08], hue: rose },
    ...eyes(WHITE, plain(0x5b1a3f)),
    ...[-1, 1].map((side): Piece => ({ shape: lashes(side), at: [side * 0.23, 0.92, 0.5], hue: plain(0x5b1a3f), castShadow: false })),
    cheek(-1),
    cheek(1),
    { shape: turned([[0.9, -0.1], [0.92, -0.05], [0.78, 0.06], [0.56, 0.16]], 18), at: [0, 0.42, 0], hue: rose },
    ...feet(rose),
  ];
}

/** With a helmet, golden horns and shoulders, a cape, and eyes that glow. */
function heroPieces(): Piece[] {
  const [steel, gold, glow] = [plain(0x5d6f84), plain(0xd3ae62), plain(0x7df3ea)];
  const horn = (side: number): Piece => ({
    shape: cut(new THREE.ConeGeometry(0.13, 0.56, 6).rotateZ(-side * 0.6)),
    at: [side * 0.52, 1.42, -0.02],
    hue: gold,
  });
  const shoulder = (side: number): Piece => ({
    shape: cut(new THREE.IcosahedronGeometry(0.24, 0).scale(1, 0.8, 1)),
    at: [side * 0.6, 0.74, 0.02],
    hue: gold,
  });
  return [
    body(),
    { shape: new THREE.SphereGeometry(0.67, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.4), at: [0, 0.82, -0.04], hue: steel },
    { shape: new THREE.BoxGeometry(0.11, 0.34, 0.1), at: [0, 1.12, 0.52], hue: gold, castShadow: false },
    horn(-1),
    horn(1),
    shoulder(-1),
    shoulder(1),
    { shape: new THREE.SphereGeometry(0.6, 12, 8).scale(1.02, 0.98, 0.22), at: [0, 0.62, -0.58], hue: plain(0x23466f) },
    { shape: crystal(0.2, 0.3), at: [0, 0.4, 0.58], hue: glow, castShadow: false },
    ...eyes(glow, plain(0x12304a)),
    ...feet(steel),
  ];
}

/** The little creatures of all games. They face the camera at turn 0. */
export class CreatureBatch {
  private readonly figures: FigureBatch;
  private readonly hues: (THREE.Color | null)[];
  private readonly colors: THREE.Color[];

  constructor(scene: THREE.Scene, capacity: number) {
    const batch = new FigureBatch(scene, capacity);
    const pieces = themed(classicPieces, dollPieces, heroPieces)();
    for (const { shape, at, castShadow, swing } of pieces) batch.addPart(shape, at, { castShadow, swing });
    this.hues = pieces.map(({ hue }) => hue);
    this.colors = pieces.map(({ hue }) => hue ?? WHITE);
    this.figures = batch;
  }

  begin(): void {
    this.figures.begin();
  }

  add(pose: Pose, body: THREE.Color): void {
    this.hues.forEach((hue, i) => {
      if (hue === null) this.colors[i] = body;
    });
    this.figures.add(pose, this.colors);
  }

  end(): void {
    this.figures.end();
  }

  dispose(): void {
    this.figures.dispose();
  }
}

/** How high something has to sit that is put on the head of a creature, on top of its own hat. */
export const CREATURE_TOP = THEME === "classic" ? 1.52 : 1.66;
