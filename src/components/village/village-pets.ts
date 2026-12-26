import * as THREE from "three";
import { PetKit, PetModel } from "@/components/pets/pet-model";
import { KINDS } from "@/lib/pet-care";
import { floorOf, placeOf, type Village } from "@/lib/village";
import type { Point } from "@/lib/world";

const SIZE = 0.36;

/** Which pet lives on which plot: every step of a farm takes in one, until all eight have a home. */
export function homesOfPets(village: Village): number[] {
  const farms = village.filter((site) => site.building === "petfarm");
  const homes: number[] = [];
  for (let step = 1; homes.length < KINDS.length; step++) {
    const open = farms.filter((site) => floorOf(site) >= step);
    if (open.length === 0) break;
    homes.push(...open.map((site) => site.plot));
  }
  return homes.slice(0, KINDS.length);
}

type BakedPet = ReturnType<PetModel["bake"]>;

/** The shapes of the pets, made once for all villages and only when somebody has a farm. */
export class PetShapes {
  readonly coat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly baked = new Map<number, BakedPet>();

  of(id: number): BakedPet {
    let shape = this.baked.get(id);
    if (!shape) {
      const kit = new PetKit();
      shape = new PetModel(kit, id, KINDS[id]).bake();
      kit.dispose();
      this.baked.set(id, shape);
    }
    return shape;
  }

  dispose(): void {
    for (const { body, tail } of this.baked.values()) {
      body.dispose();
      tail.dispose();
    }
    this.coat.dispose();
  }
}

/** The dogs and cats of the pet game, running about in the farms of a village. */
export class VillagePets {
  readonly group = new THREE.Group();
  private readonly pets: { root: THREE.Group; tail: THREE.Mesh }[] = [];
  private homes: number[] = [];

  constructor(
    private readonly shapes: PetShapes,
    private readonly middle: Point
  ) {}

  private create(id: number): { root: THREE.Group; tail: THREE.Mesh } {
    const { body, tail, tailAt } = this.shapes.of(id);
    const root = new THREE.Group();
    const wagging = new THREE.Mesh(tail, this.shapes.coat);
    wagging.position.copy(tailAt);
    root.add(new THREE.Mesh(body, this.shapes.coat), wagging);
    root.scale.setScalar(SIZE);
    root.traverse((part) => {
      part.castShadow = true;
    });
    this.group.add(root);
    return { root, tail: wagging };
  }

  settle(village: Village): void {
    this.homes = homesOfPets(village);
    while (this.pets.length < this.homes.length) this.pets.push(this.create(this.pets.length));
    this.pets.forEach(({ root }, id) => {
      root.visible = id < this.homes.length;
    });
  }

  draw(clock: number): void {
    this.homes.forEach((plot, id) => {
      const { root, tail } = this.pets[id];
      const home = placeOf(plot);
      // Every pet runs its own loop on the lawn in front of the kennels and sits down now and then.
      const speed = 0.35 + (id % 3) * 0.08;
      const lap = clock * speed + id * 1.9;
      const run = lap + Math.sin(lap) * 0.95;
      const x = Math.sin(run) * (1.45 - (id % 3) * 0.3);
      const z = 0.75 + Math.cos(run) * (0.85 - (id % 2) * 0.2);
      const pace = 1 + Math.cos(lap) * 0.95;
      const hop = pace > 0.35 ? Math.abs(Math.sin(clock * 9 + id)) * 0.1 * Math.min(1, pace) : 0;
      root.position.set(this.middle.x + home.x + x, hop, this.middle.z + home.z + z);
      root.rotation.y = Math.atan2(Math.cos(run) * 1.2, -Math.sin(run) * 0.75);
      tail.rotation.z = Math.sin(clock * (KINDS[id] === "dog" ? 12 : 2.5) + id) * 0.45;
    });
  }
}
