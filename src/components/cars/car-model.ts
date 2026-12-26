import * as THREE from "three";
import { Part, put, type Hue } from "@/components/village/building-parts";
import { ROAD_HALF } from "@/lib/car-game";

const QUARTER = Math.PI / 2;
/** After so many steps of an upgrade the car or the slingshot looks different. */
const STEPS_PER_LOOK = 4;
const CAR_HUES: readonly Hue[] = ["red", "blue", "gold", "violet", "green", "pink", "orange"];
const SLING_HUES: readonly Hue[] = ["wood", "terracotta", "blue", "violet", "gold"];
const WHEEL = 0.44;

/** From the middle of the car to its back bumper, where the slingshot holds it. */
export const CAR_BACK = 1.95;
/** The slingshot stands a little in front of the waiting car. */
const SLING_Z = -0.4;

function lookOf(owned: number): number {
  return Math.floor(owned / STEPS_PER_LOOK);
}

/** An open car that looks up the road (-z). It gets a stripe, a wing and exhausts as it becomes better. */
export class CarModel {
  readonly group = new THREE.Group();
  /** From the second new look on there is fire behind the car. */
  readonly fiery: boolean;
  private readonly wheels: THREE.Object3D[] = [];

  constructor(owned: number) {
    const look = lookOf(owned);
    const body = CAR_HUES[look % CAR_HUES.length];
    const { group } = this;
    this.fiery = look >= 2;
    put(group, "box", body, [0, 0.66, 0], [1.66, 0.46, 3.1]);
    put(group, "ball", body, [0, 0.66, -1.5], [1.64, 0.6, 1.1]);
    put(group, "ball", body, [0, 0.7, 1.45], [1.64, 0.7, 1.1]);
    put(group, "box", "coal", [0, 0.9, 0.3], [1.2, 0.06, 1.3]);
    put(group, "box", "coal", [0, 1.12, 1], [1.2, 0.62, 0.24], [0.15, 0, 0]);
    put(group, "box", "glass", [0, 1.16, -0.52], [1.42, 0.58, 0.07], [0.45, 0, 0]);
    put(group, "box", "white", [0, 0.48, -1.92], [1.5, 0.18, 0.2]);
    put(group, "box", "white", [0, 0.48, 1.9], [1.5, 0.18, 0.2]);
    for (const side of [-1, 1]) {
      put(group, "ball", "gold", [side * 0.5, 0.76, -1.9], [0.32, 0.32, 0.24]);
      put(group, "ball", "gold", [side * 0.55, 0.78, 1.88], [0.28, 0.28, 0.2]);
      for (const z of [-1.05, 1.05]) this.addWheel(side, z);
    }
    if (look >= 1) {
      put(group, "box", "white", [0, 0.9, -1.05], [0.42, 0.05, 1]);
      put(group, "box", "white", [0, 1.02, 1.5], [0.42, 0.05, 0.5]);
      for (const side of [-0.6, 0.6]) put(group, "box", "coal", [side, 1.2, 1.6], [0.1, 0.5, 0.16]);
      put(group, "box", body, [0, 1.46, 1.68], [1.9, 0.09, 0.55]);
    }
    if (look >= 2) {
      for (const side of [-0.42, 0.42]) {
        put(group, "cylinder", "stone", [side, 0.46, 1.95], [0.26, 0.5, 0.26], [QUARTER, 0, 0]);
      }
    }
  }

  private addWheel(side: number, z: number): void {
    const wheel = new THREE.Object3D();
    wheel.position.set(side * 0.82, WHEEL, z);
    put(wheel, "cylinder", "coal", [0, 0, 0], [WHEEL * 2, 0.36, WHEEL * 2], [0, 0, QUARTER]);
    // A cross on the hub shows that the wheel is turning.
    put(wheel, "box", "white", [side * 0.17, 0, 0], [0.06, 0.5, 0.12]);
    put(wheel, "box", "white", [side * 0.17, 0, 0], [0.06, 0.12, 0.5]);
    this.wheels.push(wheel);
    this.group.add(wheel);
  }

  roll(metres: number): void {
    for (const wheel of this.wheels) wheel.rotation.x = -metres / WHEEL;
  }
}

/** Two posts on both sides of the car with a band between them; it grows with its upgrades. */
export class SlingModel {
  readonly group = new THREE.Group();
  private readonly bands = [0, 1, 2].map(() => new Part("cylinder", "door"));
  private readonly tips: THREE.Vector3[];
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private static readonly UP = new THREE.Vector3(0, 1, 0);

  constructor(owned: number) {
    const hue = SLING_HUES[Math.min(SLING_HUES.length - 1, lookOf(owned))];
    const thick = 0.42 + Math.min(0.3, owned * 0.02);
    const tall = 2 + Math.min(1.2, owned * 0.06);
    const reach = ROAD_HALF - 1.7;
    this.tips = [-1, 1].map((side) => new THREE.Vector3(side * reach, tall, SLING_Z));
    for (const side of [-1, 1]) {
      const x = side * reach;
      put(this.group, "cylinder", hue, [x, tall / 2, SLING_Z], [thick, tall, thick]);
      put(this.group, "cylinder", hue, [x, 0.12, SLING_Z], [thick * 2.6, 0.24, thick * 2.6]);
      put(this.group, "ball", "gold", [x, tall, SLING_Z], [thick * 1.5, thick * 1.5, thick * 1.5]);
    }
    this.group.add(...this.bands);
  }

  /** The band runs from the posts around a point behind the car. */
  stretch(x: number, z: number, y: number): void {
    const half = 0.75;
    this.lay(this.bands[0], this.tips[0], this.from.set(x - half, y, z));
    this.lay(this.bands[1], this.tips[1], this.from.set(x + half, y, z));
    this.lay(this.bands[2], this.from.set(x - half, y, z), this.to.set(x + half, y, z));
  }

  /** The empty band between the posts, still shaking for a while after the shot. */
  release(seconds: number): void {
    const shake = Math.cos(seconds * 34) * Math.exp(-seconds * 3.5);
    this.stretch(0, SLING_Z - shake * 1.3, this.tips[0].y - 0.1);
  }

  private lay(band: Part, from: THREE.Vector3, to: THREE.Vector3): void {
    this.along.subVectors(to, from);
    const length = Math.max(0.01, this.along.length());
    band.position.addVectors(from, to).multiplyScalar(0.5);
    band.scale.set(0.16, length, 0.16);
    band.quaternion.setFromUnitVectors(SlingModel.UP, this.along.divideScalar(length));
  }
}

/** The gate that comes down where the car stops. */
export function createFinishGate(): THREE.Group {
  const group = new THREE.Group();
  const size = 0.88;
  const columns = Math.round((ROAD_HALF * 2) / size);
  for (const side of [-1, 1]) put(group, "cylinder", "white", [side * (ROAD_HALF + 0.1), 2.6, 0], [0.3, 5.2, 0.3]);
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < 2; row++) {
      const hue = (column + row) % 2 === 0 ? "coal" : "white";
      put(group, "box", hue, [(column + 0.5) * size - ROAD_HALF, 4.4 + row * size, 0], [size, size, 0.16]);
    }
  }
  return group;
}

/** The golden gate at the longest ride so far. */
export function createRecordGate(): THREE.Group {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    put(group, "cylinder", "gold", [side * (ROAD_HALF + 0.3), 2.2, 0], [0.4, 4.4, 0.4]);
    put(group, "ball", "gold", [side * (ROAD_HALF + 0.3), 4.5, 0], [0.9, 0.9, 0.9]);
  }
  put(group, "box", "gold", [0, 4.4, 0], [ROAD_HALF * 2 + 0.6, 0.35, 0.3]);
  return group;
}
