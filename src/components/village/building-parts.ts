import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";
import { BUILDING_SHAPES } from "@/components/theme/shapes";
import { THEME } from "@/components/theme/theme";
import type { ThemeId } from "@/lib/themes";

export type Shape = keyof typeof BUILDING_SHAPES;
/** The usual style does without the shapes of the others, and without the calls to draw them. */
const SHAPES = (Object.keys(BUILDING_SHAPES) as Shape[]).filter(
  (shape) => THEME !== "classic" || (shape !== "heart" && shape !== "crystal")
);
export type Triple = [number, number, number];

const HUES = {
  wall: 0xf3e6cd,
  wood: 0x8a5f3c,
  stone: 0xb9b0a2,
  darkStone: 0x8f877b,
  red: 0xb8443f,
  terracotta: 0xc8643c,
  blue: 0x4f86b8,
  green: 0x5f8f5b,
  leaf: 0x7fb06a,
  gold: 0xf0b32e,
  water: 0x6db7d6,
  soil: 0xa9825a,
  wheat: 0xe8c65a,
  pink: 0xe88aa5,
  white: 0xffffff,
  door: 0x5a3f2a,
  coal: 0x3b3835,
  grass: 0xa3c47f,
  bed: 0xc2d9a2,
  pine: 0x3f8558,
  glass: 0xa9dcee,
  violet: 0x9d7fd1,
  moon: 0xcdbfe8,
  orange: 0xf2a65a,
} as const;
export type Hue = keyof typeof HUES;

/** The same paints in the other styles. */
const OTHER_HUES: Record<Exclude<ThemeId, "classic">, Record<Hue, number>> = {
  doll: {
    wall: 0xfff4fa, wood: 0xe3a6bf, stone: 0xfbdcea, darkStone: 0xe2a9c8, red: 0xff3f9b, terracotta: 0xff7fbb,
    blue: 0xb794f6, green: 0xff94c4, leaf: 0xffbadb, gold: 0xffc845, water: 0x84dcf0, soil: 0xf2b9cd,
    wheat: 0xffe3a6, pink: 0xff5fae, white: 0xffffff, door: 0xc2377f, coal: 0x8e3f72, grass: 0xffb4d4,
    bed: 0xffe2ef, pine: 0xd98be6, glass: 0xc2f1ff, violet: 0xbf7cf0, moon: 0xffdcf2, orange: 0xffa6bd,
  },
  heroes: {
    wall: 0x8793a3, wood: 0x5f4a38, stone: 0x74818f, darkStone: 0x434f60, red: 0x8f3040, terracotta: 0xa3603f,
    blue: 0x2b6fae, green: 0x2c7263, leaf: 0x3f9180, gold: 0xd3ae62, water: 0x27d3c6, soil: 0x4a4238,
    wheat: 0xb39a5c, pink: 0xa8507e, white: 0xc9d3dc, door: 0x2b3542, coal: 0x222a35, grass: 0x3c6b5a,
    bed: 0x4f8570, pine: 0x235a58, glass: 0x7fe6ee, violet: 0x7a55c0, moon: 0x8f86b8, orange: 0xc98240,
  },
};

export const PAINTS = Object.fromEntries(
  Object.entries(THEME === "classic" ? HUES : OTHER_HUES[THEME]).map(([hue, hex]) => [hue, new THREE.Color(hex)])
) as Record<Hue, THREE.Color>;

/** One piece of a building. It only holds a place; a `BuildingField` draws the pieces of all buildings. */
export class Part extends THREE.Object3D {
  constructor(
    readonly shape: Shape,
    readonly hue: Hue
  ) {
    super();
  }
}

export function put(
  group: THREE.Object3D,
  shape: Shape,
  hue: Hue,
  [x, y, z]: Triple,
  [width, height, depth]: Triple,
  turn: Triple = [0, 0, 0]
): void {
  const part = new Part(shape, hue);
  part.position.set(x, y, z);
  part.scale.set(width, height, depth);
  part.rotation.set(...turn);
  group.add(part);
}

export function flag(group: THREE.Object3D, x: number, y: number, z: number, hue: Hue): void {
  put(group, "cylinder", "wood", [x, y + 0.45, z], [0.07, 0.9, 0.07]);
  put(group, "box", hue, [x + 0.28, y + 0.72, z], [0.5, 0.3, 0.04]);
}

export function tree(group: THREE.Object3D, x: number, z: number, size: number): void {
  put(group, "cylinder", "wood", [x, 0.25 * size, z], [0.2 * size, 0.5 * size, 0.2 * size]);
  put(group, "ball", "leaf", [x, 0.85 * size, z], [size, size, size]);
}

/** A part that turns by itself: the sails of the mill, the merry-go-round. */
export interface Spinner {
  part: THREE.Object3D;
  axis: "y" | "z";
  speed: number;
}

export type Builder = (group: THREE.Group, floor: number, spinners: Spinner[]) => void;

/** Draws any number of buildings with one call for every shape, so that a full village runs on a phone. */
export class BuildingField {
  private readonly batches: Partial<Record<Shape, PartBatch>>;

  constructor(scene: THREE.Scene, capacity: number) {
    this.batches = Object.fromEntries(
      SHAPES.map((shape) => {
        const batch = new PartBatch(BUILDING_SHAPES[shape](), new THREE.MeshLambertMaterial(), capacity);
        batch.mesh.receiveShadow = true;
        scene.add(batch.mesh);
        return [shape, batch];
      })
    );
  }

  begin(): void {
    for (const batch of Object.values(this.batches)) batch.begin();
  }

  /** Adds all pieces below an object, whose world matrices have to be up to date, except the skipped ones. */
  add(object: THREE.Object3D, skip?: ReadonlySet<THREE.Object3D>): void {
    if (skip?.has(object)) return;
    if (object instanceof Part) this.batches[object.shape]?.add(object.matrixWorld, PAINTS[object.hue]);
    for (const child of object.children) this.add(child, skip);
  }

  /** One piece alone, wherever it is right now. */
  addPiece({ shape, hue }: Part, matrix: THREE.Matrix4): void {
    this.batches[shape]?.add(matrix, PAINTS[hue]);
  }

  end(): void {
    for (const batch of Object.values(this.batches)) batch.end();
  }

  setVisible(visible: boolean): void {
    for (const { mesh } of Object.values(this.batches)) mesh.visible = visible;
  }

  dispose(): void {
    for (const { mesh } of Object.values(this.batches)) mesh.removeFromParent();
    for (const batch of Object.values(this.batches)) batch.dispose();
  }
}
