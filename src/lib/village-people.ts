/** The creatures of the village: they come with the buildings and walk the paths from one to another. */

import {
  PLOT_GAP,
  SIDE,
  floorOf,
  placeOf,
  resourceOf,
  type BuildingId,
  type Resource,
  type Village,
} from "@/lib/village";

export const MOST_VILLAGERS = 60;
const SPEED = 1.1;

export interface Point {
  x: number;
  z: number;
}

export interface Villager extends Point {
  /** The way still to go; empty while standing in front of a building. */
  route: Point[];
  /** Where the creature is, or is going to. */
  plot: number;
  building: BuildingId;
  /** What it carries away from a building that gathers something. */
  load: Resource | null;
  /** Seconds left in front of the building. */
  rest: number;
  /** Where it looks; 0 is towards the player. */
  heading: number;
}

/** In front of a building, on the path that runs there; `side` from -1 to 1 spreads the visitors. */
export function doorOf(plot: number, side: number): Point {
  const { x, z } = placeOf(plot);
  return { x: x + side * 1.6, z: z + PLOT_GAP / 2 };
}

/** The way along the paths between two doors, never across a plot. */
export function routeBetween(from: Point, to: Point): Point[] {
  if (Math.abs(from.z - to.z) < 0.01) return [to];
  // Paths up and down lie half a plot beside the middles of the plots.
  const half = SIDE / 2;
  const crossing = (Math.min(SIDE, Math.max(0, Math.round(from.x / PLOT_GAP + half))) - half) * PLOT_GAP;
  return [{ x: crossing, z: from.z }, { x: crossing, z: to.z }, to];
}

/** Every finished step brings one more creature, until the village is lively enough. */
export function villagersFor(village: Village, most = MOST_VILLAGERS): number {
  return Math.min(most, village.reduce((sum, site) => sum + floorOf(site), 0));
}

export class VillagePeople {
  readonly people: Villager[] = [];
  private homes: { plot: number; building: BuildingId }[] = [];

  constructor(
    private readonly random: () => number,
    private readonly most = MOST_VILLAGERS
  ) {}

  /** Brings the creatures in line with what is built. */
  settle(village: Village): void {
    this.homes = village
      .filter((site) => floorOf(site) > 0)
      .map(({ plot, building }) => ({ plot, building }));
    const count = villagersFor(village, this.most);
    this.people.length = Math.min(this.people.length, count);
    while (this.people.length < count) {
      const home = this.homes[this.people.length % this.homes.length];
      const door = doorOf(home.plot, this.random() * 2 - 1);
      this.people.push({ ...door, ...home, route: [], load: null, rest: this.random() * 5, heading: 0 });
    }
  }

  private leave(person: Villager): void {
    const next = this.homes[Math.floor(this.random() * this.homes.length)];
    person.load = next.plot === person.plot ? null : resourceOf(person.building);
    person.route = routeBetween(person, doorOf(next.plot, this.random() * 2 - 1));
    person.plot = next.plot;
    person.building = next.building;
  }

  step(dt: number): void {
    this.people.forEach((person, i) => {
      if (person.route.length === 0) {
        person.rest -= dt;
        if (person.rest <= 0) this.leave(person);
        return;
      }
      const goal = person.route[0];
      const dx = goal.x - person.x;
      const dz = goal.z - person.z;
      const left = Math.hypot(dx, dz);
      const step = SPEED * (1 + (i % 4) * 0.2) * dt;
      if (left > step) {
        person.x += (dx / left) * step;
        person.z += (dz / left) * step;
        person.heading = Math.atan2(dx, dz);
        return;
      }
      person.x = goal.x;
      person.z = goal.z;
      person.route.shift();
      if (person.route.length > 0) return;
      person.load = null;
      person.heading = 0;
      person.rest = 4 + this.random() * 7;
    });
  }
}
