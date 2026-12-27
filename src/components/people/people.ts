import * as THREE from "three";
import { AvatarModel, SIZE, type Tool } from "@/components/people/avatar-model";
import type { Look } from "@/lib/avatar";
import { poseAt, type MoveId } from "@/lib/avatar-moves";
import { WALK_SPEED } from "@/lib/walking";

/** Somebody on foot as they are drawn right now. */
export interface Figure {
  who: number;
  name: string;
  look: Look;
  x: number;
  /** How high the feet are; on the ground of the villages it is always 0. */
  y?: number;
  z: number;
  heading: number;
  speed: number;
  /** What they are doing, and for how many seconds. */
  act: { id: MoveId; seconds: number } | null;
  /** The picture over the head, or null. */
  emote: string | null;
  /** In the same realm as the player, and what everybody there holds in the hand. */
  kin?: boolean;
  tool?: Tool | null;
  /** The life that only heroes see; 0 is a ghost. */
  life?: number | null;
  /** Somebody who hops to the music without doing anything special. */
  bounce?: number;
}

/** Beyond this many the rest is not drawn; no village is ever that full. */
const MOST_FIGURES = 24;

/** All figures in the world, the one of the player too. */
export class People {
  private readonly models = new Map<
    number,
    { model: AvatarModel; look: Look; tool: Tool | null; stride: number; lift: number; isGhost: boolean }
  >();
  private readonly coat = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** For ghosts: pale, and one can see through it. */
  private readonly shroud = new THREE.MeshLambertMaterial({
    vertexColors: true,
    color: 0xbfe9ff,
    emissive: 0x2f5c78,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  constructor(private readonly scene: THREE.Scene) {}

  draw(figures: readonly Figure[], dt: number, clock: number, size: number): void {
    const shown = figures.slice(0, MOST_FIGURES);
    for (const [who, { model, look, tool }] of this.models) {
      if (shown.some((figure) => figure.who === who && figure.look === look && (figure.tool ?? null) === tool)) continue;
      model.dispose();
      this.models.delete(who);
    }
    for (const { who, look, x, y = 0, z, heading, speed, act, tool = null, life, bounce = 0 } of shown) {
      let known = this.models.get(who);
      if (!known) {
        known = { model: new AvatarModel(look, this.coat, tool), look, tool, stride: 0, lift: 0, isGhost: false };
        this.scene.add(known.model.root);
        this.models.set(who, known);
      }
      known.stride += speed * dt * 2.6;
      const pace = Math.min(1, speed / WALK_SPEED);
      const pose = poseAt(known.stride, pace, act?.id ?? null, act?.seconds ?? 0, clock + who);
      const isGhost = life === 0;
      if (isGhost !== known.isGhost) {
        known.isGhost = isGhost;
        known.model.wear(isGhost ? this.shroud : this.coat, !isGhost);
      }
      // Ghosts float.
      pose.lift += bounce + (isGhost ? 0.5 + Math.sin(clock * 2.4 + who) * 0.12 : 0);
      known.lift = pose.lift * SIZE;
      known.model.place(x, z, heading, pose, size, y);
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
    this.shroud.dispose();
  }
}
