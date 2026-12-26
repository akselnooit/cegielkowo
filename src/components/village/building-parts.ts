import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";

const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  roof: () => new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4),
  cone: () => new THREE.ConeGeometry(0.5, 1, 14),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  ball: () => new THREE.SphereGeometry(0.5, 12, 9),
  ring: () => new THREE.TorusGeometry(0.5, 0.05, 6, 24),
};
export type Shape = keyof typeof SHAPES;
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

export const PAINTS = Object.fromEntries(
  Object.entries(HUES).map(([hue, hex]) => [hue, new THREE.Color(hex)])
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
  private readonly batches: Record<Shape, PartBatch>;

  constructor(scene: THREE.Scene, capacity: number) {
    this.batches = Object.fromEntries(
      Object.entries(SHAPES).map(([shape, create]) => {
        const batch = new PartBatch(create(), new THREE.MeshLambertMaterial(), capacity);
        batch.mesh.receiveShadow = true;
        scene.add(batch.mesh);
        return [shape, batch];
      })
    ) as Record<Shape, PartBatch>;
  }

  begin(): void {
    for (const batch of Object.values(this.batches)) batch.begin();
  }

  /** Adds all pieces below an object, whose world matrices have to be up to date, except the skipped ones. */
  add(object: THREE.Object3D, skip?: ReadonlySet<THREE.Object3D>): void {
    if (skip?.has(object)) return;
    if (object instanceof Part) this.batches[object.shape].add(object.matrixWorld, PAINTS[object.hue]);
    for (const child of object.children) this.add(child, skip);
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
