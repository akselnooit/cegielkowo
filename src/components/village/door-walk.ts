import type { Walker } from "@/components/people/walker";
import { floorOf, placeOf, type Village } from "@/lib/village";
import { turnBetween } from "@/lib/walking";
import type { Point } from "@/lib/world";

/** Buildings that lead to another place: the mine down into the cave, the shooting range up to the ski jump. */
export type DoorId = "mine" | "range";
/** From the middle of the building to its door. */
const DOORS: Record<DoorId, Point> = { mine: { x: 0, z: 0.85 }, range: { x: -0.9, z: 0.4 } };
export const DOOR_IDS = Object.keys(DOORS) as DoorId[];
/** Close enough to a door to be asked whether one wants to go in. */
const NEAR = 2.6;
const PACE = 2.3;
/** Seconds the eye needs to come down from the sky. */
const FLIGHT = 0.8;

/** The door of such a building in a village, or null when there is none yet. All mines lead down into the same cave. */
export function doorOf(building: DoorId, village: Village, middle: Point): Point | null {
  const site = village.find((other) => other.building === building && floorOf(other) > 0);
  if (!site) return null;
  const { x, z } = placeOf(site.plot);
  return { x: middle.x + x + DOORS[building].x, z: middle.z + z + DOORS[building].z };
}

export function isNearDoor(walker: Point, door: Point): boolean {
  return Math.hypot(door.x - walker.x, door.z - walker.z) < NEAR;
}

/** Where a figure stands that comes out of nowhere to go through a door. */
export function frontOf({ x, z }: Point): Point & { heading: number } {
  return { x, z: z + 2.7, heading: Math.PI };
}

/** The walk of a figure through a door and out of sight. */
export class DoorWalk {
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
