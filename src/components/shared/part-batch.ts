import * as THREE from "three";

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** One shape drawn many times in a single call: `begin`, then `add` for every copy, then `end`. */
export class PartBatch {
  readonly mesh: THREE.InstancedMesh;
  private count = 0;
  private drawn = 0;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    private readonly capacity: number,
    castShadow = true
  ) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.castShadow = castShadow;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, HIDDEN);
      this.mesh.setColorAt(i, white);
    }
    this.mesh.count = 0;
  }

  begin(): void {
    this.count = 0;
  }

  add(matrix: THREE.Matrix4, color: THREE.Color): void {
    if (this.count >= this.capacity) return;
    this.mesh.setMatrixAt(this.count, matrix);
    this.mesh.setColorAt(this.count, color);
    this.count++;
  }

  end(): void {
    this.mesh.count = this.count;
    if (this.count > 0 || this.drawn > 0) {
      // Only what is drawn goes to the graphics card; the rest of a big batch would slow every frame down.
      for (const attribute of [this.mesh.instanceMatrix, this.mesh.instanceColor]) {
        if (!attribute) continue;
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, this.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    }
    this.drawn = this.count;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  scale: number;
  /** Turn around the vertical axis; 0 looks away from the camera, up the lanes. */
  turn: number;
  /** Phase of the step; standing figures pass 0. */
  stride: number;
}

interface Part {
  batch: PartBatch;
  offset: THREE.Vector3;
  /** Which way the part swings while walking: 1, -1 or not at all. */
  swing: number;
}

/** Figures put together from a few shared shapes, so that a whole crowd costs a handful of draw calls. */
export class FigureBatch {
  private readonly parts: Part[] = [];
  private readonly root = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly turnBy = new THREE.Quaternion();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private static readonly UP = new THREE.Vector3(0, 1, 0);

  constructor(
    private readonly scene: THREE.Scene,
    private readonly capacity: number
  ) {}

  addPart(
    geometry: THREE.BufferGeometry,
    offset: [number, number, number],
    { swing = 0, castShadow = true }: { swing?: number; castShadow?: boolean } = {}
  ): void {
    const batch = new PartBatch(
      geometry,
      new THREE.MeshLambertMaterial(),
      this.capacity,
      castShadow
    );
    this.scene.add(batch.mesh);
    this.parts.push({ batch, offset: new THREE.Vector3(...offset), swing });
  }

  begin(): void {
    for (const part of this.parts) part.batch.begin();
  }

  /** `colors` follow the order in which the parts were added. */
  add(pose: Pose, colors: readonly THREE.Color[]): void {
    this.turnBy.setFromAxisAngle(FigureBatch.UP, pose.turn);
    this.root.compose(
      this.place.set(pose.x, pose.y, pose.z),
      this.turnBy,
      this.size.setScalar(pose.scale)
    );
    const swing = Math.sin(pose.stride) * 0.16;
    this.parts.forEach((part, i) => {
      this.local.makeTranslation(
        part.offset.x,
        part.offset.y + Math.max(0, swing * part.swing) * 0.6,
        part.offset.z + swing * part.swing
      );
      part.batch.add(this.local.premultiply(this.root), colors[i]);
    });
  }

  end(): void {
    for (const part of this.parts) part.batch.end();
  }

  dispose(): void {
    for (const part of this.parts) {
      this.scene.remove(part.batch.mesh);
      part.batch.dispose();
    }
  }
}
