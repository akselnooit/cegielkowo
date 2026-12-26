import * as THREE from "three";
import { CarModel } from "@/components/cars/car-model";
import type { Fellow } from "@/components/shared/together-link";
import { drawnBeside, type CarPlace } from "@/lib/car-company";
import { flag } from "@/components/village/building-parts";

/** Friends are drawn a little ahead of their last sign, but never further than this many seconds. */
const LONGEST_GUESS = 0.4;
/** A bigger gap is jumped: they are back at the slingshot. */
const JUMP = 40;

export interface FriendCar extends CarPlace {
  friend: Fellow<"cars">;
  model: CarModel;
  heading: number;
  isOver: boolean;
  /** Where the last ride ended, or null before the first one. */
  finish: number | null;
}

interface Known {
  model: CarModel;
  /** What the model was built from. */
  look: string;
  at: number;
  x: number;
  finish: number | null;
}

/** The cars of the others on the same road. */
export class FriendCars {
  /** Stands where a friend came to a stop. */
  readonly flag = new THREE.Group();
  private readonly known = new Map<number, Known>();

  constructor() {
    flag(this.flag, 0, 0, 0, "blue");
    this.flag.scale.setScalar(2.4);
  }

  update(friends: readonly Fellow<"cars">[], own: CarPlace, dt: number, now: number): FriendCar[] {
    for (const who of this.known.keys()) if (!friends.some((friend) => friend.who === who)) this.known.delete(who);
    return friends.flatMap((friend, i): FriendCar[] => {
      const { who, sight, worn } = friend;
      if (!sight) return [];
      const ahead = Math.min(LONGEST_GUESS, (now - friend.heardAt) / 1000) * sight.speed;
      const goal = sight.at + ahead;
      const look = `${sight.car} ${worn.car}`;
      let known = this.known.get(who);
      if (!known || known.look !== look) {
        const { at = goal, x = sight.x, finish = null } = known ?? {};
        known = { model: new CarModel(sight.car, worn.car), look, at, x, finish };
        this.known.set(who, known);
      }
      const share = Math.abs(goal - known.at) > JUMP ? 1 : Math.min(1, dt * 8);
      known.at += (goal - known.at) * share;
      known.x += (sight.x - known.x) * share;
      const isOver = sight.state === "over";
      if (isOver) known.finish = Math.floor(sight.at);
      known.model.roll(known.at - sight.pull);
      const place = drawnBeside(own, known, i % 2 === 0 ? -1 : 1);
      // The stretched slingshot pulls it back a little.
      const at = place.at - sight.pull * 1.6;
      return [{ friend, model: known.model, x: place.x, at, heading: -sight.slide * 0.05, isOver, finish: known.finish }];
    });
  }
}
