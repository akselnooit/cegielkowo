import * as THREE from "three";
import { PAINTS, type Hue } from "@/components/village/building-parts";
import { PartBatch } from "@/components/shared/part-batch";
import { BUILDING_SHAPES } from "@/components/theme/shapes";
import { THEME } from "@/components/theme/theme";
import { floorOf, placeOf, type BuildingId, type Village } from "@/lib/village";
import type { Point } from "@/lib/world";

type Kind = "house" | "tower" | "flat" | "trees";

/** How a building looks from far away, where only its shape and its colours are left. */
const LOOKS: Record<BuildingId, [Kind, Hue, Hue]> = {
  garden: ["flat", "soil", "pink"],
  trees: ["trees", "wood", "green"],
  pond: ["flat", "wheat", "water"],
  petfarm: ["house", "wall", "blue"],
  brickworks: ["house", "terracotta", "coal"],
  icecream: ["house", "white", "pink"],
  mine: ["house", "darkStone", "stone"],
  treehouse: ["trees", "wood", "leaf"],
  bakery: ["house", "wheat", "wood"],
  school: ["house", "terracotta", "blue"],
  lighthouse: ["tower", "white", "red"],
  ferriswheel: ["tower", "blue", "red"],
  rocket: ["tower", "white", "red"],
  cottage: ["house", "wall", "terracotta"],
  cabin: ["house", "wall", "blue"],
  farm: ["flat", "soil", "wheat"],
  market: ["house", "wood", "red"],
  fountain: ["flat", "stone", "water"],
  playground: ["flat", "wheat", "pink"],
  mill: ["tower", "wall", "red"],
  tower: ["tower", "stone", "blue"],
  palace: ["tower", "white", "pink"],
  barracks: ["house", "darkStone", "terracotta"],
  range: ["house", "wood", "blue"],
  castle: ["house", "stone", "red"],
};

const CAPACITY = 5_000;

/** The buildings of all villages as they look on the map: one or two simple shapes each. */
export class MapBuildings {
  private readonly boxes = new PartBatch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), CAPACITY, false);
  private readonly roofs = new PartBatch(
    BUILDING_SHAPES.roof(),
    new THREE.MeshLambertMaterial(),
    CAPACITY,
    false
  );
  private readonly cones = new PartBatch(THEME === "classic" ? new THREE.ConeGeometry(0.5, 1, 7) : BUILDING_SHAPES.cone(), new THREE.MeshLambertMaterial(), CAPACITY, false);
  private readonly matrix = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    for (const batch of [this.boxes, this.roofs, this.cones]) scene.add(batch.mesh);
  }

  private put(batch: PartBatch, hue: Hue, at: [number, number, number], size: [number, number, number]): void {
    batch.add(this.matrix.makeScale(...size).setPosition(...at), PAINTS[hue]);
  }

  show(villages: readonly { middle: Point; village: Village }[]): void {
    for (const batch of [this.boxes, this.roofs, this.cones]) batch.begin();
    for (const { middle, village } of villages) {
      for (const site of village) {
        const floor = floorOf(site);
        if (floor === 0) continue;
        const place = placeOf(site.plot);
        const [x, z] = [middle.x + place.x, middle.z + place.z];
        const [kind, body, top] = LOOKS[site.building];
        if (kind === "flat") {
          this.put(this.boxes, body, [x, 0.2, z], [4.2, 0.4, 4.2]);
          this.put(this.boxes, top, [x, 0.5, z], [3, 0.4, 3]);
        } else if (kind === "trees") {
          for (const [dx, dz] of [[-1, 0.8], [1.1, 0.4], [0, -1.1]]) {
            this.put(this.cones, top, [x + dx, 1.5 + floor * 0.15, z + dz], [2.4, 3 + floor * 0.3, 2.4]);
          }
        } else if (kind === "tower") {
          const tall = 2.4 + floor * 0.7;
          this.put(this.boxes, body, [x, tall / 2, z], [2, tall, 2]);
          this.put(this.cones, top, [x, tall + 0.9, z], [3, 1.8, 3]);
        } else {
          const wide = site.building === "castle" ? 4.4 : 3.4;
          const tall = 1.4 + floor * 0.25;
          this.put(this.boxes, body, [x, tall / 2, z], [wide, tall, wide * 0.85]);
          this.put(this.roofs, top, [x, tall + 0.8, z], [wide * 1.15, 1.6, wide]);
        }
      }
    }
    for (const batch of [this.boxes, this.roofs, this.cones]) batch.end();
  }

  dispose(): void {
    for (const batch of [this.boxes, this.roofs, this.cones]) batch.dispose();
  }
}
