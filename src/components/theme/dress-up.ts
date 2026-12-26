import * as THREE from "three";
import { THEME, themed } from "@/components/theme/theme";
import { Part, put } from "@/components/village/building-parts";

/** Roofs smaller than this are too small to carry anything. */
const SMALLEST_ROOF = 0.9;
const MOST_TOPS = 4;

/**
 * What a style adds to a finished building: something on every roof and over the door, and lights in front
 * of it once it is almost done. The usual style adds nothing.
 */
export function dressBuilding(group: THREE.Group, floor: number): void {
  if (THEME === "classic") return;
  const parts = group.children.filter((part): part is Part => part instanceof Part);
  const roofs = parts
    .filter(({ shape, scale, rotation }) => (shape === "roof" || shape === "cone") && scale.x >= SMALLEST_ROOF && rotation.x === 0 && rotation.z === 0)
    .sort((a, b) => b.scale.x - a.scale.x)
    .slice(0, MOST_TOPS);
  for (const { position, scale } of roofs) {
    const size = Math.min(0.62, 0.24 + scale.x * 0.12);
    const top = position.y + scale.y / 2;
    if (THEME === "doll") put(group, "heart", "gold", [position.x, top + size * 0.4, position.z], [size, size, size]);
    else put(group, "crystal", "water", [position.x, top + size * 0.62, position.z], [size, size * 1.5, size]);
  }
  const door = parts.find(({ hue, position }) => hue === "door" && position.z > 0.3);
  if (door) {
    const at: [number, number, number] = [door.position.x, door.position.y + door.scale.y / 2 + 0.2, door.position.z + 0.05];
    if (THEME === "doll") put(group, "heart", "pink", at, [0.34, 0.34, 0.3]);
    else put(group, "crystal", "gold", at, [0.34, 0.4, 0.26]);
    // Columns on both sides of the door, white ones or old stone.
    if (floor >= 2) {
      for (const side of [-1, 1]) {
        const x = door.position.x + side * (door.scale.x / 2 + 0.13);
        put(group, "cylinder", themed("white", "white", "gold"), [x, door.position.y, door.position.z + 0.06], [0.12, door.scale.y, 0.12]);
      }
    }
  }
  if (floor < 3) return;
  // Lights at the corners of the plot, where the path begins.
  for (const x of [-1.95, 1.95]) {
    if (THEME === "doll") {
      put(group, "cylinder", "white", [x, 0.4, 2.05], [0.07, 0.8, 0.07]);
      put(group, "heart", x < 0 ? "red" : "violet", [x, 0.95, 2.05], [0.42, 0.42, 0.36]);
    } else {
      put(group, "cylinder", "darkStone", [x, 0.3, 2.05], [0.3, 0.6, 0.3]);
      put(group, "crystal", "water", [x, 0.92, 2.05], [0.3, 0.62, 0.3]);
    }
  }
}

/** A thing beside the road that only this style has. */
export function roadsideExtra(group: THREE.Group, random: () => number): void {
  if (THEME === "doll") {
    // Balloons in the shape of hearts.
    for (const [x, z] of [[-0.7, 0], [0.1, 0.3], [0.8, -0.2]]) {
      const y = 2.4 + random() * 1.2;
      put(group, "cylinder", "white", [x * 0.5, y / 2, z * 0.5], [0.04, y, 0.04]);
      put(group, "heart", x < 0 ? "pink" : x > 0.5 ? "violet" : "red", [x, y + 0.4, z], [1, 1, 0.8]);
    }
    return;
  }
  // An old stone with light in it.
  put(group, "box", "stone", [0, 0.2, 0], [1.6, 0.4, 1.6]);
  put(group, "cone", "darkStone", [0, 1.7, 0], [1.3, 3, 1.3]);
  put(group, "crystal", "water", [0, 3.9 + random() * 0.4, 0], [0.8, 1.5, 0.8]);
  put(group, "crystal", "gold", [0, 1.3, 0.5], [0.4, 0.7, 0.3]);
}
