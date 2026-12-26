import * as THREE from "three";
import { FigureBatch, type Pose } from "@/components/shared/part-batch";

const color = (hex: number) => new THREE.Color(hex);

export const WHITE = color(0xffffff);
export const DARK = color(0x1c1b19);
const HORN = color(0xf3e3c0);
export const CREATURE_COLORS = [0x6fbf73, 0xf2a65a, 0x5fb3d4, 0xe88aa5, 0xf0c94b, 0x9d7fd1].map(color);

/** The little creatures of the family games: round, with horns and big eyes. They face the camera at turn 0. */
export class CreatureBatch {
  private readonly figures: FigureBatch;

  constructor(scene: THREE.Scene, capacity: number) {
    const batch = new FigureBatch(scene, capacity);
    batch.addPart(new THREE.SphereGeometry(0.62, 18, 14).scale(1, 1.05, 0.92), [0, 0.74, 0]);
    batch.addPart(new THREE.ConeGeometry(0.13, 0.34, 8).rotateZ(0.35), [-0.32, 1.38, 0]);
    batch.addPart(new THREE.ConeGeometry(0.13, 0.34, 8).rotateZ(-0.35), [0.32, 1.38, 0]);
    const eye = { castShadow: false };
    batch.addPart(new THREE.SphereGeometry(0.17, 12, 10), [-0.21, 0.92, 0.46], eye);
    batch.addPart(new THREE.SphereGeometry(0.17, 12, 10), [0.21, 0.92, 0.46], eye);
    batch.addPart(new THREE.SphereGeometry(0.08, 8, 8), [-0.19, 0.91, 0.6], eye);
    batch.addPart(new THREE.SphereGeometry(0.08, 8, 8), [0.19, 0.91, 0.6], eye);
    batch.addPart(new THREE.SphereGeometry(0.19, 10, 8), [-0.26, 0.15, 0.1], { swing: 1 });
    batch.addPart(new THREE.SphereGeometry(0.19, 10, 8), [0.26, 0.15, 0.1], { swing: -1 });
    this.figures = batch;
  }

  begin(): void {
    this.figures.begin();
  }

  add(pose: Pose, body: THREE.Color): void {
    this.figures.add(pose, [body, HORN, HORN, WHITE, WHITE, DARK, DARK, body, body]);
  }

  end(): void {
    this.figures.end();
  }

  dispose(): void {
    this.figures.dispose();
  }
}
