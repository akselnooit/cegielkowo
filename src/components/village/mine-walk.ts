import type { Walker } from "@/components/people/walker";
import { floorOf, placeOf, type Village } from "@/lib/village";
import { turnBetween } from "@/lib/walking";
import type { Point } from "@/lib/world";

/** From the middle of a mine to its door. */
const DOOR = 0.85;
/** Close enough to a door to be asked whether one wants to go in. */
const NEAR = 2.6;
const PACE = 2.3;
/** Seconds the eye needs to come down from the sky. */
const FLIGHT = 0.8;

/** The door of the mine in a village, or null when there is none yet. All mines lead down into the same cave. */
export function mineDoor(village: Village, middle: Point): Point | null {
  const mine = village.find((site) => site.building === "mine" && floorOf(site) > 0);
  if (!mine) return null;
  const { x, z } = placeOf(mine.plot);
  return { x: middle.x + x, z: middle.z + z + DOOR };
}

export function isNearDoor(walker: Point, door: Point): boolean {
  return Math.hypot(door.x - walker.x, door.z - walker.z) < NEAR;
}

/** Where a figure stands that comes out of nowhere to go into a mine. */
export function frontOf({ x, z }: Point): Point & { heading: number } {
  return { x, z: z + 2.7, heading: Math.PI };
}

/** The walk of a figure through the door of a mine and into the dark. */
export class MineWalk {
  private readonly way: Point[];
  private wait: number;

  constructor(
    { x, z }: Point,
    private readonly onInside: () => void,
    /** Whether the eye still has to come down from above. */
    isSudden: boolean
  ) {
    this.way = [{ x, z: z + 0.9 }, { x, z: z - 0.55 }];
    this.wait = isSudden ? FLIGHT : 0;
  }

  move(walker: Walker, dt: number): void {
    this.wait -= dt;
    const [goal] = this.way;
    if (this.wait > 0 || !goal) {
      walker.speed = 0;
      return;
    }
    const [dx, dz] = [goal.x - walker.x, goal.z - walker.z];
    const [left, step] = [Math.hypot(dx, dz), PACE * dt];
    walker.speed = PACE;
    walker.heading += turnBetween(walker.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
    walker.turn += turnBetween(walker.turn, Math.PI) * Math.min(1, dt * 4);
    if (left > step) {
      walker.x += (dx / left) * step;
      walker.z += (dz / left) * step;
      return;
    }
    walker.x = goal.x;
    walker.z = goal.z;
    this.way.shift();
    if (this.way.length === 0) this.onInside();
  }
}
