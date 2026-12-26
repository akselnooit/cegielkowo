import * as THREE from "three";
import { AvatarModel, HEAD_TOP } from "@/components/people/avatar-model";
import type { Look } from "@/lib/avatar";
import { poseAt } from "@/lib/avatar-moves";
import type { PetSight } from "@/lib/together";
import { WALK_SPEED, turnBetween } from "@/lib/walking";

/** Beside the big round pets everybody is a little bigger than in the village. */
const TALL = 1.75;
const PACE = 6;
/** Where they stand around a pet, one place for everybody in the group: left, right and behind. */
const AROUND: [number, number][] = [
  [-1.28, 0.62],
  [1.28, 0.62],
  [-1.2, -0.85],
];

/** Somebody who looks after the pets, the player or a friend. */
export interface Carer {
  who: number;
  /** From 0 to 2. */
  place: number;
  name: string;
  look: Look;
  sight: PetSight | null;
}

export interface CarerView {
  who: number;
  name: string;
  /** Where the name goes. */
  x: number;
  y: number;
  z: number;
  pet: number | null;
  /** Whether they are touching the pet with a tool right now. */
  isBusy: boolean;
}

interface Known {
  model: AvatarModel;
  look: string;
  x: number;
  z: number;
  heading: number;
  stride: number;
  pet: number | null;
}

/** The figures on the meadow. Each stands at the pet it looks after, and walks when it chooses another one. */
export class Carers {
  private readonly known = new Map<number, Known>();
  private readonly coat = new THREE.MeshLambertMaterial({ vertexColors: true });

  constructor(private readonly scene: THREE.Scene) {}

  /**
   * `petAt` tells where a pet stands and `idleAt` where to wait without one. In the close view of a pet only
   * those who look after the same one are shown.
   */
  draw(
    carers: readonly Carer[],
    close: number | null,
    petAt: (pet: number) => THREE.Vector3,
    idleAt: (place: number) => { x: number; z: number },
    clock: number,
    dt: number
  ): CarerView[] {
    for (const [who, { model, look }] of this.known) {
      if (carers.some((carer) => carer.who === who && JSON.stringify(carer.look) === look)) continue;
      model.dispose();
      this.known.delete(who);
    }
    return carers.flatMap((carer): CarerView[] => {
      const { who, place, name, look, sight } = carer;
      const pet = sight?.pet ?? null;
      const goal = pet === null ? idleAt(place) : petAt(pet);
      const [dx, dz] = pet === null ? [0, 0] : AROUND[place];
      const [x, z] = [goal.x + dx, goal.z + dz];
      let known = this.known.get(who);
      if (!known) {
        known = { model: new AvatarModel(look, this.coat), look: JSON.stringify(look), x, z, heading: 0, stride: 0, pet };
        this.scene.add(known.model.root);
        this.known.set(who, known);
      }
      // From close up nobody waits until a figure has walked across the whole meadow.
      if (close !== null && known.pet !== pet) [known.x, known.z] = [x, z];
      known.pet = pet;
      const [wayX, wayZ] = [x - known.x, z - known.z];
      const left = Math.hypot(wayX, wayZ);
      const step = Math.min(left, PACE * dt);
      if (left > 0.01) {
        known.x += (wayX / left) * step;
        known.z += (wayZ / left) * step;
      }
      const isWalking = left > 0.1;
      const facing = isWalking ? Math.atan2(wayX, wayZ) : pet === null ? 0 : Math.atan2(-dx, 0.9 - dz);
      known.heading += turnBetween(known.heading, facing) * Math.min(1, dt * 10);
      known.stride += (isWalking ? PACE : 0) * dt * 2;
      const pose = poseAt(known.stride, isWalking ? PACE / WALK_SPEED : 0, null, 0, clock + who);
      const isBusy = !isWalking && pet !== null && (sight?.tool ?? null) !== null;
      if (isBusy) {
        // Both hands reach out to the pet and move to and fro.
        const rub = Math.sin(clock * 9) * 0.28;
        pose.arms = [
          { front: 1.35 + rub, side: 0.1 },
          { front: 1.35 - rub, side: 0.1 },
        ];
      }
      known.model.place(known.x, known.z, known.heading, pose, TALL);
      const isShown = close === null || pet === close;
      known.model.root.visible = isShown;
      return isShown ? [{ who, name, x: known.x, y: HEAD_TOP * TALL + 0.3, z: known.z, pet, isBusy }] : [];
    });
  }

  dispose(): void {
    for (const { model } of this.known.values()) model.dispose();
    this.known.clear();
    this.coat.dispose();
  }
}
