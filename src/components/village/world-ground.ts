import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";
import { fir } from "@/components/theme/shapes";
import { color, themed } from "@/components/theme/theme";
import { createRandom } from "@/lib/random";
import { PLOT_GAP, SIDE } from "@/lib/village";
import type { Obstacle } from "@/lib/walking";
import { MAIN_PATH, VILLAGE_EDGE, WORLD_GAP, type Cell, type Road } from "@/lib/world";

export const MEADOW = color(0xa9c88b);
const CLEARING = color(0xb9d398);
const SAND = color(0xead9b4);
const WATER = color(0x7fc0dc);
const SHORE = color(0xd9cf9f);
const WOOD = color(0x7a5a3c);
const GREENS = [0x5f8f5b, 0x6f9f62, 0x4f7f55].map(color);

const MOST_CELLS = 170;
const TREES_IN_CELL = 210;
/** From far away fewer and bigger trees make the same forest. */
const FAR_TREES = 46;
/** The forest keeps this far from the middle of a road. */
const ROADSIDE = 2.7;
const LAKE = { x: -24, z: -22, radius: 13 };

interface Tree {
  x: number;
  z: number;
  size: number;
  hue: number;
}

type Forest = "around" | "wild" | "lake";

/** Trees for one cell of the world. Around a village they leave its clearing free, elsewhere they grow all over. */
function plant(kind: Forest, seed: number): Tree[] {
  const random = createRandom(seed);
  const trees: Tree[] = [];
  while (trees.length < TREES_IN_CELL) {
    const x = (random() - 0.5) * WORLD_GAP;
    const z = (random() - 0.5) * WORLD_GAP;
    if (Math.abs(x - MAIN_PATH) < ROADSIDE || Math.abs(z - MAIN_PATH) < ROADSIDE) continue;
    if (kind === "around" && Math.max(Math.abs(x), Math.abs(z)) < VILLAGE_EDGE + 2.2) continue;
    if (kind === "lake" && Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.radius + 2) continue;
    trees.push({ x, z, size: 0.9 + random() * 0.8, hue: trees.length % GREENS.length });
  }
  return trees;
}

/** The meadow with the clearings and paths of the villages, the roads between them and the endless forest. */
export class WorldGround {
  /** Drawn from the back to the front of the list, so that the layers never fight for the same height. */
  private readonly flat = new PartBatch(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ depthWrite: false }),
    MOST_CELLS * (2 * (SIDE + 1) + 3),
    false
  );
  private readonly round = new PartBatch(
    new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ depthWrite: false }),
    MOST_CELLS * 2,
    false
  );
  private readonly trunks = new PartBatch(
    new THREE.CylinderGeometry(0.16, 0.22, 1, 6),
    new THREE.MeshLambertMaterial(),
    TREES_IN_CELL * 26
  );
  private readonly crowns = new PartBatch(
    // There are thousands of them, so in every style a tree has only a handful of faces.
    themed(
      () => new THREE.ConeGeometry(1.15, 2.9, 7),
      () => new THREE.SphereGeometry(1.3, 8, 5).scale(1, 0.92, 1).translate(0, -0.35, 0),
      () => fir(1.1, 3.2, 5)
    )(),
    new THREE.MeshLambertMaterial(),
    Math.max(TREES_IN_CELL * 26, FAR_TREES * MOST_CELLS)
  );
  private readonly forests: Record<Forest, Tree[][]> = {
    around: [plant("around", 11), plant("around", 12)],
    wild: [plant("wild", 13), plant("wild", 14)],
    lake: [plant("lake", 15)],
  };
  private readonly matrix = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    this.flat.mesh.renderOrder = -2;
    this.round.mesh.renderOrder = -1;
    for (const batch of [this.flat, this.round]) batch.mesh.receiveShadow = true;
    for (const batch of [this.flat, this.round, this.trunks, this.crowns]) scene.add(batch.mesh);
  }

  private slab(x: number, z: number, width: number, depth: number, hue: THREE.Color): void {
    this.flat.add(this.matrix.makeScale(width, 1, depth).setPosition(x, 0, z), hue);
  }

  private disc(x: number, z: number, radius: number, hue: THREE.Color): void {
    this.round.add(this.matrix.makeScale(radius, 1, radius).setPosition(x, 0, z), hue);
  }

  /** Lays out the cells in sight. `isVillage` tells where somebody lives. */
  lay(cells: readonly Cell[], isVillage: (cell: Cell) => boolean, roads: readonly Road[], far: boolean): void {
    for (const batch of [this.flat, this.round, this.trunks, this.crowns]) batch.begin();
    const shown = cells.slice(0, MOST_CELLS);
    const middle = shown[Math.floor(shown.length / 2)] ?? { column: 0, row: 0 };
    this.slab(middle.column * WORLD_GAP, middle.row * WORLD_GAP, WORLD_GAP * 60, WORLD_GAP * 60, MEADOW);

    const whole = VILLAGE_EDGE * 2 + 1.2;
    const villages = shown.filter(isVillage);
    for (const { column, row } of villages) this.slab(column * WORLD_GAP, row * WORLD_GAP, whole, whole, CLEARING);
    for (const { column, row, east } of roads) {
      const [x, z] = [column * WORLD_GAP + MAIN_PATH, row * WORLD_GAP + MAIN_PATH];
      const long = WORLD_GAP + 1.6;
      if (east) this.slab(x + WORLD_GAP / 2, z, long, 1.6, SAND);
      else this.slab(x, z + WORLD_GAP / 2, 1.6, long, SAND);
    }
    for (const { column, row } of villages) {
      for (let i = 0; i <= SIDE; i++) {
        const line = (i - SIDE / 2) * PLOT_GAP;
        this.slab(column * WORLD_GAP + line, row * WORLD_GAP, 1.2, whole, SAND);
        this.slab(column * WORLD_GAP, row * WORLD_GAP + line, whole, 1.2, SAND);
      }
    }
    for (const cell of shown) this.plantCell(cell, isVillage(cell), far);
    for (const batch of [this.flat, this.round, this.trunks, this.crowns]) batch.end();
  }

  /** Which trees grow in a cell. Every cell looks a little different, but always the same. */
  private forestIn({ column, row }: Cell, village: boolean): { kind: Forest; trees: Tree[]; turned: boolean } {
    const chance = Math.abs(column * 73 + row * 151 + column * row * 17) % 20;
    const kind: Forest = village ? "around" : chance % 5 === 0 ? "lake" : "wild";
    const patterns = this.forests[kind];
    return { kind, trees: patterns[chance % patterns.length], turned: chance % 2 === 1 };
  }

  /** The trunks in a cell, for somebody who walks there. */
  trunksIn(cell: Cell, village: boolean): Obstacle[] {
    const { trees, turned } = this.forestIn(cell, village);
    return trees.map((tree) => {
      const x = cell.column * WORLD_GAP + (turned ? tree.z : tree.x);
      const z = cell.row * WORLD_GAP + (turned ? tree.x : tree.z);
      const thick = tree.size * 0.2;
      return { left: x - thick, right: x + thick, back: z - thick, front: z + thick, top: 0.9 };
    });
  }

  private plantCell(cell: Cell, village: boolean, far: boolean): void {
    const { column, row } = cell;
    const { kind, trees, turned } = this.forestIn(cell, village);
    const [middleX, middleZ] = [column * WORLD_GAP, row * WORLD_GAP];
    if (kind === "lake") {
      const [x, z] = turned ? [LAKE.z, LAKE.x] : [LAKE.x, LAKE.z];
      this.disc(middleX + x, middleZ + z, LAKE.radius + 1, SHORE);
      this.disc(middleX + x, middleZ + z, LAKE.radius, WATER);
    }
    for (const tree of far ? trees.slice(0, FAR_TREES) : trees) {
      const size = tree.size * (far ? 1.9 : 1);
      const x = middleX + (turned ? tree.z : tree.x);
      const z = middleZ + (turned ? tree.x : tree.z);
      if (!far) this.trunks.add(this.matrix.makeScale(size, size, size).setPosition(x, 0.5 * size, z), WOOD);
      this.crowns.add(this.matrix.makeScale(size, size, size).setPosition(x, (far ? 1.6 : 2.3) * size, z), GREENS[tree.hue]);
    }
  }

  dispose(): void {
    for (const batch of [this.flat, this.round, this.trunks, this.crowns]) batch.dispose();
  }
}
