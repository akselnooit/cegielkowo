import * as THREE from "three";
import type { CreatureBatch } from "@/components/shared/creature-figure";
import { CREATURE_COLORS } from "@/components/shared/creature-figure";
import { FigureBatch } from "@/components/shared/part-batch";
import { placeAlong, type Way } from "@/lib/world";

const color = (hex: number) => new THREE.Color(hex);
const WOOD = color(0xa9743f);
const DARK_WOOD = color(0x6d4a2c);
const BRICKS = [color(0xc8643c), color(0xb8553a), color(0xd27049), color(0xc05c3c)];
/** What a village sends to another: apples, corn, flowers and cabbages. */
const GOODS = [color(0xd9534a), color(0xf0b32e), color(0xe88aa5), color(0x7fb06a)];

export const MOST_WAGONS = 48;

export interface Trip {
  /** From the market the wagon belongs to, to the market it trades with. */
  way: Way;
  /** From 0 to 1: there in the first half, back home in the second. */
  cycle: number;
  /** Which creature pulls it. */
  puller: number;
}

/** Wagons pulled by creatures: goods on the way there, bricks on the way back. */
export class Wagons {
  private readonly figures: FigureBatch;

  constructor(scene: THREE.Scene) {
    const batch = new FigureBatch(scene, MOST_WAGONS);
    batch.addPart(new THREE.BoxGeometry(1.25, 0.5, 1.7), [0, 0.68, -0.2]);
    batch.addPart(new THREE.BoxGeometry(0.1, 0.1, 1.5), [0, 0.55, 1.3]);
    const wheel = () => new THREE.CylinderGeometry(0.36, 0.36, 0.16, 12).rotateZ(Math.PI / 2);
    for (const x of [-0.7, 0.7]) for (const z of [-0.75, 0.4]) batch.addPart(wheel(), [x, 0.36, z]);
    const brick = () => new THREE.BoxGeometry(0.52, 0.3, 0.62);
    for (const [x, y, z] of [[-0.29, 1.06, -0.55], [0.29, 1.06, -0.55], [0, 1.06, 0.18], [0, 1.36, -0.3]] as const) {
      batch.addPart(brick(), [x, y, z]);
    }
    this.figures = batch;
  }

  /** Draws all wagons on their way. `size` makes them bigger, so that they can be seen on the map as well. */
  draw(trips: readonly Trip[], size: number, clock: number, creatures: CreatureBatch): void {
    this.figures.begin();
    for (const { way, cycle, puller } of trips.slice(0, MOST_WAGONS)) {
      const back = cycle >= 0.5;
      const place = placeAlong(way, back ? 2 - cycle * 2 : cycle * 2);
      const heading = place.heading + (back ? Math.PI : 0);
      // Everybody keeps to the right, so wagons that meet do not drive through each other.
      const x = place.x - Math.cos(heading) * 0.42 * size;
      const z = place.z + Math.sin(heading) * 0.42 * size;
      const [wheels, load] = [DARK_WOOD, back ? BRICKS : GOODS];
      this.figures.add({ x, y: 0, z, scale: size, turn: heading, stride: 0 }, [
        WOOD, DARK_WOOD, wheels, wheels, wheels, wheels, ...load,
      ]);
      const stride = clock * 9 + puller * 1.7;
      const ahead = 2.35 * size;
      creatures.add(
        {
          x: x + Math.sin(heading) * ahead,
          y: Math.abs(Math.sin(stride)) * 0.1 * size,
          z: z + Math.cos(heading) * ahead,
          scale: 0.75 * size,
          turn: heading,
          stride,
        },
        CREATURE_COLORS[puller % CREATURE_COLORS.length]
      );
    }
    this.figures.end();
  }

  dispose(): void {
    this.figures.dispose();
  }
}
