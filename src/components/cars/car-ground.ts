import * as THREE from "three";
import { roadHeight } from "@/lib/car-hills";

/** The ground is drawn in straight pieces of so many metres, and everything flat on it uses the same ones. */
export const PIECE = 4;
/** One last piece reaches from there into the haze. */
const HAZE = 180;

/** How high the drawn ground is; between two pieces it is a straight line. */
export function groundHeight(metres: number): number {
  const from = Math.floor(metres / PIECE) * PIECE;
  const low = roadHeight(from);
  return low + ((roadHeight(from + PIECE) - low) * (metres - from)) / PIECE;
}

/** The angle by which something that lies on the ground here has to be tipped up. */
export function groundPitch(metres: number): number {
  const from = Math.floor(metres / PIECE) * PIECE;
  return Math.atan2(roadHeight(from + PIECE) - roadHeight(from), PIECE);
}

/** A strip that lies over the hills and goes along with the car: the meadow, or the road on top of it. */
export class GroundStrip {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly rows: number;
  private laidAt = Number.NaN;

  constructor(
    private readonly width: number,
    private readonly behind: number,
    ahead: number,
    private readonly lift: number,
    color: number
  ) {
    this.rows = Math.ceil((behind + ahead) / PIECE) + 2;
    const geometry = new THREE.BufferGeometry();
    for (const name of ["position", "normal"]) {
      const attribute = new THREE.BufferAttribute(new Float32Array(this.rows * 6), 3);
      geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
    }
    const corners: number[] = [];
    for (let row = 0; row < this.rows - 1; row++) {
      const left = row * 2;
      corners.push(left, left + 1, left + 2, left + 1, left + 3, left + 2);
    }
    geometry.setIndex(corners);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** Lays the strip around a place on the road. */
  lay(at: number): void {
    const first = Math.floor((at - this.behind) / PIECE) * PIECE;
    if (first === this.laidAt) return;
    this.laidAt = first;
    const { position, normal } = this.mesh.geometry.attributes;
    for (let row = 0; row < this.rows; row++) {
      const isLast = row === this.rows - 1;
      const metres = first + (isLast ? row - 1 : row) * PIECE;
      const y = roadHeight(metres) + this.lift;
      const slope = isLast ? 0 : (roadHeight(metres + PIECE) - roadHeight(metres - PIECE)) / (2 * PIECE);
      const long = Math.hypot(1, slope);
      [-1, 1].forEach((side, i) => {
        position.setXYZ(row * 2 + i, (side * this.width) / 2, y, -metres - (isLast ? HAZE : 0));
        normal.setXYZ(row * 2 + i, 0, 1 / long, slope / long);
      });
    }
    position.needsUpdate = normal.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
