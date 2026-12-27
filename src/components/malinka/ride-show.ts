import * as THREE from "three";
import { RED, STEEL, WHITE } from "@/components/malinka/hill-paints";
import type { Seen } from "@/components/malinka/hill-link";
import { Pile } from "@/components/malinka/pile";
import type { Spot } from "@/lib/cave-grid";
import { CHAIR_GAP, HANGER, RIDE, TARGET_RADIUS, TARGET_SPOTS, chairAt, rideAt } from "@/lib/malinka-lift";
import { FIGHTERS, teamOf } from "@/lib/malinka-match";
import { FLAG } from "@/lib/malinka-words";
import { groundHeight } from "@/lib/malinka-ground";

/** So high over the seat are the eyes of somebody who sits there. */
const EYES = 0.92;
/** How far from the middle of a chair the two on it sit. */
const BESIDE = 0.36;
/** The hips of a crouched figure are that high over its feet, so that is how it sits down. */
const SITTING = 0.42;

/** The ride up to the jump: the chair of the player, everybody on the others, and the targets along the way. */
export class RideShow {
  /** Seconds since it began. */
  age = 0;
  readonly hits = new Set<number>();
  private readonly group = new THREE.Group();
  private readonly disc: THREE.BufferGeometry;
  private readonly coat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly targets: { mesh: THREE.Mesh; fall: number }[] = [];

  constructor(private readonly scene: THREE.Scene) {
    const pile = new Pile();
    [[1, RED], [0.72, WHITE], [0.44, RED], [0.17, WHITE]].forEach(([share, paint], i) => pile.bar([0, 0, -0.03], [0, 0, 0.02 + i * 0.012], TARGET_RADIUS * (share as number), paint as THREE.Color, 20));
    this.disc = pile.build();
    const poles = new Pile();
    for (const { x, y, z } of TARGET_SPOTS) {
      const mesh = new THREE.Mesh(this.disc, this.coat);
      mesh.position.set(x, y, z);
      // They look down to those who come up.
      mesh.rotation.y = Math.atan2(-32.3 - x, 9);
      this.group.add(mesh);
      this.targets.push({ mesh, fall: 0 });
      poles.pillar(x, z - 0.08, [groundHeight(x, z) - 0.2, y], [0.05, 0.045], STEEL, { sides: 6 });
    }
    const pole = new THREE.Mesh(poles.build(), this.coat);
    this.group.add(pole);
    scene.add(this.group);
  }

  /** How far the rope has come after a part of the ride, so that one of the chairs is right below the player. */
  rope(share: number): number {
    return rideAt(share);
  }

  /** Where the eyes of the player are, and which way the chair looks. */
  seat(share: number): Spot & { turn: number } {
    const { x, y, z, turn } = chairAt(rideAt(share));
    return { x: x + BESIDE, y: y - HANGER + EYES, z: z - 0.1, turn };
  }

  /** The other nine on the chairs around the player, two on each. */
  riders(share: number, you: number, hands: (who: number) => Seen["hands"], clock: number): Seen[] {
    const own = rideAt(share);
    return Array.from({ length: FIGHTERS }, (_, who) => who).flatMap((who) => {
      if (who === you) return [];
      // Counted from the player: beside them, on the next chairs ahead, and on those behind.
      const place = (who - you + FIGHTERS) % FIGHTERS;
      const chair = [0, 1, 1, 2, 2, 3, 3, -1, -1, 4][place];
      const isLeft = place % 2 === 1;
      const metres = own + chair * CHAIR_GAP;
      if (metres > RIDE.to + 2) return [];
      const at = chairAt(metres);
      const sway = Math.sin(clock * 0.7 + who * 1.9) * 0.55;
      return [
        {
          who,
          team: teamOf(who),
          x: at.x + (isLeft ? -BESIDE : BESIDE),
          y: at.y - HANGER - SITTING,
          z: at.z - 0.05,
          turn: at.turn + sway,
          tilt: Math.sin(clock * 0.5 + who) * 0.12 - 0.1,
          crouch: 1,
          speedX: 0,
          speedZ: 0,
          flags: FLAG.stands,
          hands: hands(who),
        },
      ];
    });
  }

  /** The target a snowball goes into, or null. `most` is how far it flies before something else is in the way. */
  struck(from: Spot, way: Spot, most: number): number | null {
    let best: { i: number; far: number } | null = null;
    TARGET_SPOTS.forEach((spot, i) => {
      if (this.hits.has(i)) return;
      const [dx, dy, dz] = [spot.x - from.x, spot.y - from.y, spot.z - from.z];
      const along = dx * way.x + dy * way.y + dz * way.z;
      if (along <= 0 || along > most + 0.6 || along > (best?.far ?? Infinity)) return;
      const miss = Math.hypot(dx - way.x * along, dy - way.y * along, dz - way.z * along);
      // Everybody sits in a chair that swings, so a near miss counts as well.
      if (miss < TARGET_RADIUS * 1.15) best = { i, far: along };
    });
    const found = best as { i: number; far: number } | null;
    if (!found) return null;
    this.hits.add(found.i);
    this.targets[found.i].fall = 0.001;
    return found.i;
  }

  draw(dt: number): void {
    this.age += dt;
    for (const target of this.targets) {
      if (target.fall === 0) continue;
      target.fall += dt;
      target.mesh.rotation.x = -Math.min(1.5, target.fall * 9) + Math.sin(target.fall * 22) * 0.2 * Math.max(0, 1 - target.fall * 1.6);
    }
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.disc.dispose();
    for (const child of this.group.children as THREE.Mesh[]) child.geometry.dispose();
    this.coat.dispose();
  }
}
