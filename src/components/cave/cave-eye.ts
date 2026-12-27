import * as THREE from "three";
import type { Spot } from "@/lib/cave-grid";
import { firstBlock } from "@/lib/cave-sight";
import type { BlockAt } from "@/lib/cave-walking";

/** Where the eye looks: a little above the head of the figure. */
const HEAD = 1.35;
const DISTANCE = { closest: 2.6, start: 6.2, farthest: 15 };
const FOV = { upright: 66, wide: 52 };
/** Closer than this the figure would only be in the way, and one sees with its eyes. */
const TOO_CLOSE = 1.15;

interface Watched {
  x: number;
  z: number;
  height: number;
  turn: number;
  tilt: number;
}

/** The eye behind the figure of the player. It never looks through a wall. */
export class CaveEye {
  readonly camera = new THREE.PerspectiveCamera(FOV.upright, 1, 0.1, 360);
  /** How far away the player wants to be, and how far that is possible. */
  private wanted = DISTANCE.start;
  private distance = DISTANCE.start;
  private width = 1;
  private height = 1;
  private readonly ray = new THREE.Raycaster();
  private readonly spot = new THREE.Vector2();
  private readonly look = new THREE.Vector3();

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.fov = width < height ? FOV.upright : FOV.wide;
    this.camera.updateProjectionMatrix();
  }

  zoom(factor: number): void {
    this.wanted = THREE.MathUtils.clamp(this.wanted * factor, DISTANCE.closest, DISTANCE.farthest);
  }

  get isInside(): boolean {
    return this.distance < TOO_CLOSE;
  }

  follow({ x, z, height, turn, tilt }: Watched, dt: number, blockAt: BlockAt): void {
    const head = { x, y: height + HEAD, z };
    const flat = Math.cos(tilt);
    const back = { x: -Math.sin(turn) * flat, y: Math.sin(tilt), z: -Math.cos(turn) * flat };
    const wall = firstBlock(blockAt, head, back, this.wanted + 0.4);
    const free = wall ? Math.max(0.05, Math.min(this.wanted, wall.far - 0.35)) : this.wanted;
    // In front of a wall at once, and back only slowly, so that corners do not make the picture jump.
    this.distance = free < this.distance ? free : this.distance + (free - this.distance) * Math.min(1, dt * 3);
    this.camera.position.set(head.x + back.x * this.distance, head.y + back.y * this.distance, head.z + back.z * this.distance);
    this.camera.lookAt(this.look.set(head.x - back.x, head.y - back.y, head.z - back.z));
    this.camera.updateMatrixWorld();
  }

  /** The line of sight through a point of the screen. */
  sight(x: number, y: number): { from: Spot; way: Spot } {
    this.spot.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    this.ray.setFromCamera(this.spot, this.camera);
    const { origin, direction } = this.ray.ray;
    return { from: { x: origin.x, y: origin.y, z: origin.z }, way: { x: direction.x, y: direction.y, z: direction.z } };
  }
}
