import * as THREE from "three";
import { CREATURE_COLORS, type CreatureBatch } from "@/components/shared/creature-figure";
import type { PartBatch } from "@/components/shared/part-batch";
import { color } from "@/components/theme/theme";
import { BuildingField, Part } from "@/components/village/building-parts";
import { createBuilding, createFreePlot, type BuiltHouse } from "@/components/village/village-buildings";
import { VillagePets, type PetShapes } from "@/components/village/village-pets";
import { PLOT_COUNT, floorOf, placeOf, type BuildingId, type Resource, type Village } from "@/lib/village";
import { MOST_VILLAGERS, VillagePeople } from "@/lib/village-people";
import type { Point } from "@/lib/world";

/** The most pieces of one shape that a building is made of. */
export const MOST_PARTS = 40;
/** Other villages are for looking at, so fewer creatures are enough there. */
export const MOST_VISITED = 14;
const RISING_SECONDS = 0.7;
/** For a building that puts itself together: how long each piece flies, and from how high it comes. */
const PIECE = { seconds: 0.55, high: 6.5 };
/** What is this close to the middle of a rocket flies away with it. The rest is the place it starts from. */
const ROCKET = 0.95;

export const LOADS: Record<Resource, THREE.Color> = {
  bricks: color(0xb86443),
  gold: color(0xf0b32e),
};

interface House extends BuiltHouse {
  building: BuildingId;
  floor: number;
  rising: number;
  /** The pieces of a building that puts itself together, from the bottom to the top, and for how long it does so. */
  assembly?: { pieces: Part[]; age: number; seconds: number };
  /** How high the rocket is over the place it starts from. */
  lift?: number;
}

/** One village with everything on it, drawn in full: buildings, free plots, creatures and pets. */
export class VillageModel {
  readonly crowd: VillagePeople;
  /** The village as it is shown now. */
  village: Village = [];
  private readonly still: BuildingField;
  /** What turns or rises is written anew for every picture, everything else only when something is built. */
  private readonly moving: BuildingField;
  private readonly houses = new Map<number, House>();
  private readonly freePlots: THREE.Group[] = [];
  private readonly pets: VillagePets;
  private readonly matrix = new THREE.Matrix4();

  constructor(
    scene: THREE.Scene,
    shapes: PetShapes,
    readonly middle: Point,
    /** The free plots are shown only where the player can build. */
    private readonly own: boolean,
    village: Village
  ) {
    this.crowd = new VillagePeople(Math.random, own ? MOST_VILLAGERS : MOST_VISITED);
    const plots = own ? PLOT_COUNT : village.length;
    this.still = new BuildingField(scene, plots * MOST_PARTS);
    this.moving = new BuildingField(scene, plots * 10 + MOST_PARTS * 4);
    this.pets = new VillagePets(shapes, middle);
    scene.add(this.pets.group);
    for (let plot = 0; own && plot < PLOT_COUNT; plot++) {
      const { x, z } = placeOf(plot);
      const free = createFreePlot();
      free.position.set(middle.x + x, 0, middle.z + z);
      free.updateMatrixWorld(true);
      this.freePlots.push(free);
    }
    this.show(village);
  }

  setVisible(visible: boolean): void {
    this.still.setVisible(visible);
    this.moving.setVisible(visible);
    this.pets.group.visible = visible;
  }

  private writeStill(): void {
    this.still.begin();
    this.freePlots.forEach((free, plot) => {
      if (!this.houses.has(plot)) this.still.add(free);
    });
    for (const house of this.houses.values()) {
      if (house.rising <= 0 && !house.assembly && !house.lift) this.still.add(house.group, new Set(house.spinners.map(({ part }) => part)));
    }
    this.still.end();
  }

  /** Brings the houses, the creatures and the pets in line with the village. */
  show(village: Village): void {
    this.village = village;
    const used = new Set(village.map(({ plot }) => plot));
    for (const plot of this.houses.keys()) if (!used.has(plot)) this.houses.delete(plot);
    for (const site of village) {
      const floor = floorOf(site);
      const before = this.houses.get(site.plot);
      if (before?.floor === floor && before.building === site.building) continue;
      const built = createBuilding(site.building, floor);
      const { x, z } = placeOf(site.plot);
      built.group.position.set(this.middle.x + x, 0, this.middle.z + z);
      built.group.updateMatrixWorld(true);
      this.houses.set(site.plot, { ...built, building: site.building, floor, rising: 0 });
    }
    this.writeStill();
    this.crowd.settle(village);
    this.pets.settle(village);
  }

  /** Lets a building that has reached its next step rise from the ground. */
  raise(plot: number): void {
    const house = this.houses.get(plot);
    if (!house) return;
    house.rising = RISING_SECONDS;
    this.writeStill();
  }

  /** For the film about a building: its pieces fly in one after the other until it stands. */
  assemble(plot: number, seconds: number): void {
    const house = this.houses.get(plot);
    if (!house) return;
    const pieces: Part[] = [];
    house.group.traverse((part) => part instanceof Part && pieces.push(part));
    pieces.sort((a, b) => a.matrixWorld.elements[13] - b.matrixWorld.elements[13]);
    house.rising = 0;
    house.assembly = { pieces, age: 0, seconds };
    this.writeStill();
  }

  /** For the film about a rocket: how high it is. */
  lift(plot: number, high: number): void {
    const house = this.houses.get(plot);
    if (!house || (house.lift ?? 0) === high) return;
    house.lift = high;
    this.writeStill();
  }

  /** After a film every building stands where it belongs, however far the film has come. */
  settle(): void {
    for (const house of this.houses.values()) {
      house.assembly = undefined;
      house.lift = 0;
    }
    this.writeStill();
  }

  /** The plot whose building lies on a line of sight, and how far away it is. */
  hit(sight: THREE.Ray): { plot: number; gap: number } | null {
    const box = new THREE.Box3();
    const point = new THREE.Vector3();
    let best: { plot: number; gap: number } | null = null;
    // Children touch the roof or the wall, not the place a building stands on.
    for (const [plot, { floor }] of this.houses) {
      const place = placeOf(plot);
      const [x, z] = [this.middle.x + place.x, this.middle.z + place.z];
      box.min.set(x - 1.9, 0, z - 1.7);
      box.max.set(x + 1.9, floor > 0 ? 2.4 : 0.6, z + 1.7);
      if (!sight.intersectBox(box, point)) continue;
      const gap = point.distanceTo(sight.origin);
      if (!best || gap < best.gap) best = { plot, gap };
    }
    return best;
  }

  /** Moves everything on and adds the creatures to those of the whole world, except where they would be in the way. */
  draw(dt: number, clock: number, creatures: CreatureBatch, loads: PartBatch, isInTheWay: (place: Point) => boolean): void {
    this.moveHouses(dt);
    this.pets.draw(clock);
    this.crowd.step(dt);
    this.crowd.people.forEach((person, i) => {
      const walking = person.route.length > 0;
      const stride = walking ? clock * 9 + i * 1.7 : 0;
      const scale = 0.55 + (i % 3) * 0.1;
      const lane = ((i % 3) - 1) * 0.32;
      // Whoever stands in front of a building hops for joy now and then.
      const joy = !walking && (clock * 0.4 + i * 0.37) % 1 < 0.3;
      const y = walking ? Math.abs(Math.sin(stride)) * 0.12 : joy ? Math.abs(Math.sin(clock * 9)) * 0.3 : 0;
      const [x, z] = [this.middle.x + person.x + lane, this.middle.z + person.z + lane];
      if (isInTheWay({ x, z })) return;
      creatures.add(
        { x, y, z, scale, turn: walking ? person.heading : Math.sin(clock * 0.8 + i) * 0.7, stride },
        CREATURE_COLORS[i % CREATURE_COLORS.length]
      );
      if (person.load) {
        this.matrix.makeRotationY(person.heading).setPosition(x, y + scale * 1.62 + 0.12, z);
        loads.add(this.matrix, LOADS[person.load]);
      }
    });
  }

  private moveHouses(dt: number): void {
    this.moving.begin();
    let landed = false;
    for (const house of this.houses.values()) {
      for (const { part, axis, speed } of house.spinners) part.rotation[axis] += speed * dt;
      if (house.rising > 0) {
        house.rising -= dt;
        const t = Math.min(1, 1 - house.rising / RISING_SECONDS);
        house.group.scale.y = 1 - Math.cos(t * Math.PI * 2.5) * (1 - t) * 0.7;
        house.group.updateMatrixWorld(true);
        landed ||= house.rising <= 0;
        this.moving.add(house.group);
        continue;
      }
      if (house.assembly) {
        landed ||= this.putTogether(house, dt);
        continue;
      }
      if (house.lift) {
        this.flyUp(house, house.lift);
        continue;
      }
      for (const { part } of house.spinners) {
        part.updateMatrixWorld(true);
        this.moving.add(part);
      }
    }
    this.moving.end();
    if (landed) this.writeStill();
  }

  /** Moves the pieces of a building closer to their places. True when all of them are there. */
  private putTogether(house: House, dt: number): boolean {
    const assembly = house.assembly!;
    assembly.age += dt;
    const { pieces, age, seconds } = assembly;
    pieces.forEach((piece, i) => {
      const t = Math.min(1, (age - (i / pieces.length) * (seconds - PIECE.seconds)) / PIECE.seconds);
      if (t <= 0) return;
      const left = 1 - t;
      this.matrix.copy(piece.matrixWorld);
      this.matrix.elements[13] += left * left * PIECE.high;
      this.moving.addPiece(piece, this.matrix);
    });
    if (age < seconds) return false;
    house.assembly = undefined;
    return true;
  }

  private flyUp({ group }: House, high: number): void {
    const { x, z } = group.position;
    group.traverse((piece) => {
      if (!(piece instanceof Part)) return;
      const { elements } = piece.matrixWorld;
      const flies = Math.hypot(elements[12] - x, elements[14] - z) < ROCKET && piece.hue !== "darkStone" && piece.hue !== "terracotta";
      this.matrix.copy(piece.matrixWorld);
      if (flies) this.matrix.elements[13] += high;
      this.moving.addPiece(piece, this.matrix);
    });
  }

  dispose(): void {
    this.still.dispose();
    this.moving.dispose();
    this.pets.group.removeFromParent();
  }
}
