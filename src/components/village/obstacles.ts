import * as THREE from "three";
import { Part } from "@/components/village/building-parts";
import { createBuilding } from "@/components/village/village-buildings";
import { floorOf, placeOf, type BuildingId, type Village } from "@/lib/village";
import type { Obstacle } from "@/lib/walking";
import type { Point } from "@/lib/world";

/** Pieces that hang higher than this can be walked under, and lower ones can be stepped over. */
const KNEE = 0.42;
const HEAD = 1.05;
/** Flowers, posts and the like are too thin to stop anybody. */
const THIN = 0.5;

const known = new Map<string, readonly Obstacle[]>();

/** What stops somebody on the plot of a building: its walls, but not its flower beds. */
function obstaclesOf(building: BuildingId, floor: number): readonly Obstacle[] {
  const key = `${building}/${floor}`;
  let obstacles = known.get(key);
  if (!obstacles) {
    const { group, spinners } = createBuilding(building, floor);
    const turning = new Set(spinners.map(({ part }) => part));
    const found: Obstacle[] = [];
    group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const visit = (object: THREE.Object3D) => {
      if (turning.has(object)) return;
      if (object instanceof Part) {
        box.min.setScalar(-0.5);
        box.max.setScalar(0.5);
        const { min, max } = box.applyMatrix4(object.matrixWorld);
        const wide = Math.max(max.x - min.x, max.z - min.z);
        if (min.y < HEAD && max.y > KNEE && wide >= THIN) {
          found.push({ left: min.x, right: max.x, back: min.z, front: max.z, top: max.y });
        }
      }
      object.children.forEach(visit);
    };
    visit(group);
    obstacles = found;
    known.set(key, found);
  }
  return obstacles;
}

/** Everything in a village that one cannot walk through, at its place in the world. */
export function villageObstacles(village: Village, middle: Point): Obstacle[] {
  return village.flatMap((site) => {
    const place = placeOf(site.plot);
    const [x, z] = [middle.x + place.x, middle.z + place.z];
    return obstaclesOf(site.building, floorOf(site)).map(({ left, right, back, front, top }) => ({
      left: x + left,
      right: x + right,
      back: z + back,
      front: z + front,
      top,
    }));
  });
}
