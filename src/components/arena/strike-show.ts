import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";
import { crystal } from "@/components/theme/shapes";
import { ATTACKS, type AttackId } from "@/lib/duel";
import type { Point } from "@/lib/world";

const MOST_SHARDS = 240;
const STEEL = new THREE.Color(0xe9f6ff);
const GLOW = new THREE.Color(0x5ff0e4);
const GOLD = new THREE.Color(0xf6cf6a);
const FIRE = new THREE.Color(0xff9a4d);
const VIOLET = new THREE.Color(0xb58cff);

/** A crystal that flies from one place to another and is gone. */
interface Shard {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Seconds until it appears, and how long it flies. */
  wait: number;
  length: number;
  age: number;
  size: number;
  hue: THREE.Color;
}

/** Where somebody is; in the cave with the height of the ground there. */
type Ground = Point & { y?: number };

/** What the attacks of the heroes look like: slashes, rings, bolts and a storm, all of crystals. */
export class StrikeShow {
  private readonly batch = new PartBatch(crystal(0.3, 1), new THREE.MeshBasicMaterial(), MOST_SHARDS, false);
  private shards: Shard[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly place = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  /** The height of the ground where the attack happens that is being put together. */
  private ground = 0;
  private static readonly UP = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    scene.add(this.batch.mesh);
  }

  private fly(from: [number, number, number], to: [number, number, number], hue: THREE.Color, { wait = 0, length = 0.3, size = 0.5 } = {}): void {
    if (this.shards.length >= MOST_SHARDS) return;
    const up = new THREE.Vector3(0, this.ground, 0);
    this.shards.push({ from: new THREE.Vector3(...from).add(up), to: new THREE.Vector3(...to).add(up), wait, length, age: 0, size, hue });
  }

  private ring({ x, z }: Point, reach: number, count: number, hue: THREE.Color, wait: number, rise: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
      this.fly([x + dx * 0.4, 0.3, z + dz * 0.4], [x + dx * reach, 0.3 + rise, z + dz * reach], hue, { wait, length: 0.38, size: 0.55 });
    }
  }

  /** `targets` are those who were hit; without any the attack goes straight ahead. */
  show(attack: AttackId, from: Ground & { heading: number }, targets: readonly Ground[]): void {
    const { x, y = 0, z, heading } = from;
    this.ground = y;
    const { reach } = ATTACKS[attack];
    if (attack === "sword") {
      for (let i = 0; i < 9; i++) {
        const [a, b] = [heading - 0.9 + i * 0.2, heading - 0.65 + i * 0.2];
        this.fly([x + Math.sin(a) * 1.1, 0.9, z + Math.cos(a) * 1.1], [x + Math.sin(b) * 1.5, 0.55, z + Math.cos(b) * 1.5], STEEL, { wait: 0.14 + i * 0.012, length: 0.16, size: 0.45 });
      }
    } else if (attack === "spin") {
      this.ring(from, reach, 20, GOLD, 0.05, 0.5);
      this.ring(from, reach * 0.75, 14, STEEL, 0.25, 0.7);
    } else if (attack === "bolt") {
      const [target] = targets;
      const end: [number, number, number] = target ? [target.x, 0.7 + (target.y ?? y) - y, target.z] : [x + Math.sin(heading) * reach, 0.7, z + Math.cos(heading) * reach];
      for (let i = 0; i < 6; i++) this.fly([x, 0.8, z], end, i % 2 ? GLOW : STEEL, { wait: 0.12 + i * 0.03, length: 0.24, size: 0.95 - i * 0.11 });
    } else if (attack === "leap") {
      this.ring(from, reach, 22, FIRE, 0.5, 0.15);
      this.ring(from, reach * 0.6, 12, GOLD, 0.5, 1.4);
    } else {
      for (let i = 0; i < 46; i++) {
        const [angle, far] = [i * 2.4, Math.sqrt((i + 1) / 46) * reach];
        const [px, pz] = [x + Math.sin(angle) * far, z + Math.cos(angle) * far];
        this.fly([px + 1.4, 7.5, pz - 0.6], [px, 0.1, pz], i % 3 ? VIOLET : GLOW, { wait: (i % 16) * 0.055, length: 0.3, size: 0.9 });
      }
    }
  }

  draw(dt: number): void {
    this.batch.begin();
    this.shards = this.shards.filter((shard) => {
      shard.age += dt;
      const t = (shard.age - shard.wait) / shard.length;
      if (t >= 1) return false;
      if (t < 0) return true;
      this.place.lerpVectors(shard.from, shard.to, t);
      this.turn.setFromUnitVectors(StrikeShow.UP, this.way.subVectors(shard.to, shard.from).normalize());
      this.size.setScalar(shard.size * (1 - t * 0.5));
      this.batch.add(this.matrix.compose(this.place, this.turn, this.size), shard.hue);
      return true;
    });
    this.batch.end();
  }

  dispose(): void {
    this.batch.dispose();
  }
}
