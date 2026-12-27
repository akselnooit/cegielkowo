import * as THREE from "three";
import { COAL, GOLD, RED, SHADY_SNOW, SNOW, WHITE, type Light } from "@/components/malinka/hill-paints";
import { cannon } from "@/components/malinka/launcher-models";
import { Pile } from "@/components/malinka/pile";
import { Puffs } from "@/components/malinka/puffs";
import { Sparks } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import { color } from "@/components/theme/theme";
import type { Spot } from "@/lib/cave-grid";
import { chance } from "@/lib/cave-hills";
import type { ThrowId } from "@/lib/malinka-arms";
import { cloudRadius, type Cloud } from "@/lib/malinka-throws";

/** Metres a second at which one sees a snowball fly. It has hit long before, but nobody can tell. */
const BALL_PACE = 150;
const MOST_STREAKS = 60;
const MOST_MARKS = 150;
const MOST_STEPS = 220;
const PUFFS_IN_CLOUD = 24;

interface Streak {
  from: THREE.Vector3;
  way: THREE.Vector3;
  far: number;
  age: number;
}

interface Dust {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  grows: number;
  age: number;
  lasts: number;
  alpha: number;
  light: number;
}

/** Flat marks that stay for a while: splashes on walls and footprints in the snow. The oldest one makes room for the newest. */
class Marks {
  readonly mesh: THREE.InstancedMesh;
  private next = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly way = new THREE.Vector3();
  private static readonly FRONT = new THREE.Vector3(0, 0, 1);

  constructor(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    private readonly capacity: number
  ) {
    this.mesh = new THREE.InstancedMesh(shape, material, capacity);
    this.mesh.frustumCulled = false;
    this.clear();
    scene.add(this.mesh);
  }

  clear(): void {
    this.matrix.makeScale(0, 0, 0);
    for (let i = 0; i < this.capacity; i++) this.mesh.setMatrixAt(i, this.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  add({ x, y, z }: Spot, normal: Spot, spin: number, wide: number, long: number): void {
    this.way.set(normal.x, normal.y, normal.z);
    this.turn.setFromUnitVectors(Marks.FRONT, this.way).multiply(this.spin.setFromAxisAngle(Marks.FRONT, spin));
    this.matrix.compose(new THREE.Vector3(x + normal.x * 0.014, y + normal.y * 0.014, z + normal.z * 0.014), this.turn, new THREE.Vector3(wide, long, 1));
    this.mesh.setMatrixAt(this.next, this.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.next = (this.next + 1) % this.capacity;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

/** A splash of snow as it sticks to a wall: a round middle with a rough edge. */
function splash(): THREE.BufferGeometry {
  const outline = new THREE.Shape();
  for (let i = 0; i <= 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = 0.5 * (i % 2 ? 0.62 + chance(i % 18, 3, 91) * 0.2 : 0.82 + chance(i % 18, 4, 91) * 0.26);
    const at = [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
    if (i === 0) outline.moveTo(...at);
    else outline.lineTo(...at);
  }
  return new THREE.ShapeGeometry(outline);
}

/** Everything that flies, bursts and settles. */
export class SnowEffects {
  readonly sparks: Sparks;
  private readonly puffs: Puffs;
  private readonly streaks: PartBatch;
  private readonly balls: PartBatch;
  private readonly splashes: Marks;
  private readonly steps: Marks;
  private readonly cannonMesh: THREE.Mesh;
  private readonly lamp: THREE.Mesh;
  private readonly heap: THREE.Mesh;
  private flying: Streak[] = [];
  private dust: Dust[] = [];
  private heapAge = -1;
  private spray = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private static readonly AHEAD = new THREE.Vector3(0, 0, 1);

  constructor(
    private readonly scene: THREE.Scene,
    light: Light,
    coat: THREE.Material
  ) {
    this.sparks = new Sparks(scene, () => -20);
    const isDark = light.lamps && light.flakes < 300;
    this.puffs = new Puffs(scene, 460, { haze: light.haze, fog: light.fog, bright: isDark ? new THREE.Color(0xc6d2f2) : WHITE, shady: isDark ? new THREE.Color(0x7d8cc0) : SHADY_SNOW });
    this.streaks = new PartBatch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), MOST_STREAKS, false);
    this.balls = new PartBatch(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshLambertMaterial(), 24);
    scene.add(this.streaks.mesh, this.balls.mesh);
    this.splashes = new Marks(scene, splash(), new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2 }), MOST_MARKS);
    this.steps = new Marks(scene, new THREE.CircleGeometry(0.5, 8), new THREE.MeshBasicMaterial({ color: color(0x9db6cf), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), MOST_STEPS);
    const pile = new Pile();
    cannon(pile, 0.95);
    this.cannonMesh = new THREE.Mesh(pile.build(), coat);
    this.cannonMesh.castShadow = true;
    this.cannonMesh.visible = false;
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: RED }));
    this.lamp.position.set(0, 1.28, -0.14);
    this.cannonMesh.add(this.lamp);
    const dome = new Pile();
    dome.turned(0, 0, [[1.06, -0.4], [1, 0], [0.92, 0.34], [0.74, 0.66], [0.42, 0.92], [0, 1]], SNOW, { shade: 0.85, sides: 26 });
    this.heap = new THREE.Mesh(dome.build(), coat);
    this.heap.visible = false;
    scene.add(this.cannonMesh, this.heap);
  }

  /** A new round begins, and all the traces of the last one are gone. */
  clear(): void {
    this.splashes.clear();
    this.steps.clear();
    this.heap.visible = false;
    this.heapAge = -1;
    this.dust = [];
  }

  // What happens ------------------------------------------------------------------------------------------------

  streak(from: THREE.Vector3, to: Spot): void {
    const way = new THREE.Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
    const far = way.length();
    if (far < 0.5 || this.flying.length >= MOST_STREAKS) return;
    this.flying.push({ from: from.clone(), way: way.divideScalar(far), far, age: 0 });
  }

  /** Snow dust in front of a launcher. */
  breath(at: THREE.Vector3, strength = 1): void {
    this.dust.push({ x: at.x, y: at.y, z: at.z, vx: 0, vy: 0.4, vz: 0, size: 0.12 * strength, grows: 1.7 * strength, age: 0, lasts: 0.22, alpha: 0.55, light: 1 });
  }

  /** A snowball has hit something hard. */
  splash(at: Spot, normal: Spot, isSnow: boolean): void {
    if (!isSnow) this.splashes.add(at, normal, Math.random() * 6, 0.2 + Math.random() * 0.16, 0.2 + Math.random() * 0.16);
    this.dust.push({ ...at, vx: normal.x * 1.2, vy: normal.y * 1.2 + 0.4, vz: normal.z * 1.2, size: 0.16, grows: 1.6, age: 0, lasts: 0.4, alpha: 0.7, light: 0.9 });
    this.sparks.burst(at.x + normal.x * 0.05, at.y + normal.y * 0.05, at.z + normal.z * 0.05, WHITE, 3, 1.6);
  }

  /** Somebody was hit. */
  hit(at: Spot, isHead: boolean): void {
    for (let i = 0; i < (isHead ? 5 : 3); i++) {
      this.dust.push({ ...at, vx: (Math.random() - 0.5) * 2.4, vy: Math.random() * 1.6, vz: (Math.random() - 0.5) * 2.4, size: 0.2, grows: 1.5, age: 0, lasts: 0.45, alpha: 0.85, light: 1 });
    }
    this.sparks.burst(at.x, at.y, at.z, isHead ? GOLD : WHITE, isHead ? 14 : 7, 2.6);
  }

  /** Somebody turns into a snowman. */
  snowIn({ x, y, z }: Spot): void {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      this.dust.push({ x: x + Math.sin(angle) * 0.3, y: y + 0.3 + (i % 4) * 0.4, z: z + Math.cos(angle) * 0.3, vx: Math.sin(angle) * 1.7, vy: 0.5, vz: Math.cos(angle) * 1.7, size: 0.5, grows: 1.5, age: 0, lasts: 0.8, alpha: 0.9, light: 0.95 });
    }
    this.sparks.burst(x, y + 1, z, WHITE, 26, 4);
  }

  burst(what: ThrowId, { x, y, z }: Spot): void {
    if (what === "smoke") return;
    const isBig = what === "burst";
    for (let i = 0; i < (isBig ? 26 : 5); i++) {
      const [angle, up] = [Math.random() * Math.PI * 2, Math.random()];
      const push = isBig ? 5 + Math.random() * 4 : 1.5;
      this.dust.push({ x, y: y + 0.2, z, vx: Math.sin(angle) * push * (1 - up * 0.5), vy: up * push * 0.8, vz: Math.cos(angle) * push * (1 - up * 0.5), size: isBig ? 0.7 : 0.4, grows: isBig ? 2.6 : 1.4, age: 0, lasts: isBig ? 0.95 : 0.4, alpha: 0.9, light: 0.95 });
    }
    // A flash is light and nothing else: one big white ball for a blink.
    if (!isBig) this.dust.push({ x, y: y + 0.3, z, vx: 0, vy: 0, vz: 0, size: 3.4, grows: 20, age: 0, lasts: 0.16, alpha: 1, light: 1 });
    this.sparks.burst(x, y + 0.2, z, isBig ? WHITE : GOLD, isBig ? 46 : 20, isBig ? 7 : 5);
  }

  /** The cannon is done: snow everywhere, and a hill of it over the whole site. */
  boom({ x, y, z }: Spot): void {
    this.cannonMesh.visible = false;
    this.heap.visible = true;
    this.heap.position.set(x, y, z);
    this.heapAge = 0;
    for (let i = 0; i < 70; i++) {
      const [angle, push] = [Math.random() * Math.PI * 2, 4 + Math.random() * 11];
      this.dust.push({ x, y: y + 0.6, z, vx: Math.sin(angle) * push, vy: 2 + Math.random() * 8, vz: Math.cos(angle) * push, size: 1.4, grows: 4.2, age: 0, lasts: 1.5 + Math.random() * 1.2, alpha: 0.95, light: 0.95 });
    }
    this.sparks.burst(x, y + 0.6, z, WHITE, 150, 13);
  }

  /** A foot in the snow. `turn` is where it points. */
  footprint(at: Spot, normal: Spot, turn: number, isLeft: boolean): void {
    const aside = isLeft ? 0.1 : -0.1;
    this.steps.add({ x: at.x + Math.cos(turn) * aside, y: at.y, z: at.z - Math.sin(turn) * aside }, normal, -turn, 0.13, 0.27);
  }

  // Things that are there for a while -------------------------------------------------------------------------------

  /** Shows the cannon, or hides it. `hurry` is how close it is to its end, from 0 to 1. */
  showCannon(at: Spot | null, isRunning: boolean, hurry: number, clock: number, dt: number): void {
    const { cannonMesh } = this;
    cannonMesh.visible = at !== null;
    if (!at) return;
    cannonMesh.position.set(at.x, at.y, at.z);
    cannonMesh.scale.setScalar(isRunning ? 1 : 0.55);
    cannonMesh.rotation.y = isRunning ? Math.sin(clock * 0.8) * 0.9 : clock * 1.2;
    const beat = 1.1 + hurry * 7;
    const isLit = !isRunning || Math.sin(clock * beat * Math.PI) > 0;
    (this.lamp.material as THREE.MeshBasicMaterial).color.copy(isLit ? (isRunning ? RED : GOLD) : COAL);
    if (!isRunning) return;
    this.spray += dt * (14 + hurry * 30);
    while (this.spray > 1) {
      this.spray--;
      const angle = cannonMesh.rotation.y + (Math.random() - 0.5) * 0.4;
      const push = 5 + hurry * 4 + Math.random() * 2;
      this.dust.push({ x: at.x + Math.sin(angle) * 0.55, y: at.y + 0.75, z: at.z + Math.cos(angle) * 0.55, vx: Math.sin(angle) * push, vy: 1.6 + Math.random() * 1.6, vz: Math.cos(angle) * push, size: 0.24, grows: 1.5, age: 0, lasts: 0.9, alpha: 0.6, light: 1 });
    }
  }

  // Drawing -----------------------------------------------------------------------------------------------------------

  draw(dt: number, eye: THREE.Vector3, clouds: readonly Cloud[], now: number, thrown: readonly { what: ThrowId; at: Spot }[]): void {
    this.sparks.draw(dt);
    this.streaks.begin();
    this.flying = this.flying.filter((streak) => {
      streak.age += dt;
      const head = Math.min(streak.far, streak.age * BALL_PACE + 0.6);
      const tail = Math.max(0, streak.age * BALL_PACE - 2.6);
      if (tail >= streak.far) return false;
      const middle = (head + tail) / 2;
      this.place.copy(streak.from).addScaledVector(streak.way, middle);
      this.turn.setFromUnitVectors(SnowEffects.AHEAD, streak.way);
      this.streaks.add(this.matrix.compose(this.place, this.turn, this.size.set(0.028, 0.028, head - tail)), WHITE);
      return true;
    });
    this.streaks.end();

    this.balls.begin();
    for (const { what, at } of thrown) {
      const radius = what === "burst" ? 0.13 : 0.075;
      this.balls.add(this.matrix.compose(this.place.set(at.x, at.y, at.z), this.turn.identity(), this.size.setScalar(radius)), what === "flash" ? GOLD : what === "smoke" ? SHADY_SNOW : WHITE);
    }
    this.balls.end();

    if (this.heapAge >= 0) {
      this.heapAge += dt;
      const share = 1 - Math.exp(-this.heapAge * 3.2);
      this.heap.scale.set(8.5 * share, 2.5 * share, 8.5 * share);
    }

    this.puffs.begin(eye);
    this.dust = this.dust.filter((bit) => {
      bit.age += dt;
      if (bit.age >= bit.lasts) return false;
      const slower = Math.exp(-dt * 2.6);
      bit.vx *= slower;
      bit.vy = bit.vy * slower - 1.1 * dt;
      bit.vz *= slower;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.z += bit.vz * dt;
      const share = bit.age / bit.lasts;
      this.puffs.add(bit.x, bit.y, bit.z, bit.size + bit.grows * share, bit.alpha * (1 - share) ** 1.4, bit.light, bit.age + bit.size * 9);
      return true;
    });
    for (const { id, at, since } of clouds) {
      const radius = cloudRadius(now - since);
      if (radius <= 0) continue;
      const age = now - since;
      for (let i = 0; i < PUFFS_IN_CLOUD; i++) {
        // Spread evenly over a ball that lies on the ground, and drifting slowly.
        const up = 1 - ((i + 0.5) / PUFFS_IN_CLOUD) * 1.25;
        const around = i * 2.4 + age * 0.09 * (i % 2 ? 1 : -1) + (id % 7);
        const flat = Math.sqrt(Math.max(0, 1 - up * up)) * (0.55 + chance(i, id % 50, 92) * 0.4);
        this.puffs.add(at.x + Math.sin(around) * flat * radius, at.y + 1 + up * radius * 0.72, at.z + Math.cos(around) * flat * radius, radius * (1.25 + chance(i, 5, 92) * 0.35), Math.min(1, radius / 2) * 0.97, 0.42 + up * 0.4 + chance(i, 6, 92) * 0.2, around);
      }
    }
    this.puffs.end();
  }

  dispose(): void {
    this.sparks.dispose();
    this.puffs.dispose();
    this.streaks.dispose();
    this.balls.dispose();
    this.splashes.dispose();
    this.steps.dispose();
    this.cannonMesh.geometry.dispose();
    this.lamp.geometry.dispose();
    (this.lamp.material as THREE.Material).dispose();
    this.heap.geometry.dispose();
    for (const mesh of [this.cannonMesh, this.heap]) this.scene.remove(mesh);
  }
}
