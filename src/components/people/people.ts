import * as THREE from "three";
import { AvatarModel, SIZE } from "@/components/people/avatar-model";
import type { Look } from "@/lib/avatar";
import { poseAt, type ActId } from "@/lib/avatar-moves";
import { WALK_SPEED } from "@/lib/walking";

/** Somebody on foot as they are drawn right now. */
export interface Figure {
  who: number;
  name: string;
  look: Look;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** What they are doing, and for how many seconds. */
  act: { id: ActId; seconds: number } | null;
  /** The picture over the head, or null. */
  emote: string | null;
}

/** Beyond this many the rest is not drawn; no village is ever that full. */
const MOST_FIGURES = 24;

/** All figures in the world, the one of the player too. */
export class People {
  private readonly models = new Map<number, { model: AvatarModel; look: Look; stride: number; lift: number }>();
  private readonly coat = new THREE.MeshLambertMaterial({ vertexColors: true });

  constructor(private readonly scene: THREE.Scene) {}

  draw(figures: readonly Figure[], dt: number, clock: number, size: number): void {
    const shown = figures.slice(0, MOST_FIGURES);
    for (const [who, { model, look }] of this.models) {
      if (shown.some((figure) => figure.who === who && figure.look === look)) continue;
      model.dispose();
      this.models.delete(who);
    }
    for (const { who, look, x, z, heading, speed, act } of shown) {
      let known = this.models.get(who);
      if (!known) {
        known = { model: new AvatarModel(look, this.coat), look, stride: 0, lift: 0 };
        this.scene.add(known.model.root);
        this.models.set(who, known);
      }
      known.stride += speed * dt * 2.6;
      const pace = Math.min(1, speed / WALK_SPEED);
      const pose = poseAt(known.stride, pace, act?.id ?? null, act?.seconds ?? 0, clock + who);
      known.lift = pose.lift * SIZE;
      known.model.place(x, z, heading, pose, size);
    }
  }

  /** How far above the ground somebody is right now. */
  liftOf(who: number): number {
    return this.models.get(who)?.lift ?? 0;
  }

  dispose(): void {
    for (const { model } of this.models.values()) model.dispose();
    this.models.clear();
    this.coat.dispose();
  }
}
