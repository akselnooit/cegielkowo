import * as THREE from "three";
import { BuildingField, put, type Hue } from "@/components/village/building-parts";

/** Half of its width; it runs between the four posts of its tower. */
const HALF = 1.42;
/** How far each half of the gate slides to the side. */
const GATE = 1.3;

/** The lift: a floor, a red roof with a lamp under it, and bars instead of walls, so that one sees where it goes. */
export class LiftCabin {
  readonly root = new THREE.Group();
  private readonly gates = [-1, 1].map((side) => ({ side, group: new THREE.Group() }));
  private readonly field: BuildingField;

  constructor(scene: THREE.Scene) {
    this.field = new BuildingField(scene, 60);
    const { root } = this;
    put(root, "box", "wood", [0, -0.07, 0], [HALF * 2, 0.14, HALF * 2]);
    for (const z of [-HALF, HALF]) put(root, "box", "coal", [0, -0.08, z], [HALF * 2 + 0.16, 0.24, 0.16]);
    for (const x of [-HALF, HALF]) {
      put(root, "box", "coal", [x, -0.08, 0], [0.16, 0.24, HALF * 2]);
      for (const z of [-HALF, HALF]) put(root, "cylinder", "gold", [x, 1.45, z], [0.16, 2.9, 0.16]);
      for (const y of [0.45, 0.95]) put(root, "cylinder", "coal", [x, y, 0], [0.09, HALF * 2, 0.09], [Math.PI / 2, 0, 0]);
    }
    for (const y of [0.45, 0.95]) put(root, "cylinder", "coal", [0, y, -HALF], [0.09, HALF * 2, 0.09], [0, 0, Math.PI / 2]);
    put(root, "box", "coal", [0, 2.95, 0], [HALF * 2 + 0.3, 0.16, HALF * 2 + 0.3]);
    put(root, "roof", "red", [0, 3.4, 0], [HALF * 2 + 0.3, 0.75, HALF * 2 + 0.3]);
    put(root, "cylinder", "darkStone", [0, 2.78, 0], [0.1, 0.24, 0.1]);
    put(root, "ball", "gold", [0, 2.58, 0], [0.42, 0.36, 0.42]);
    put(root, "cylinder", "coal", [0, 10, 0], [0.09, 13, 0.09]);
    const stripes: Hue[] = ["gold", "coal"];
    for (const { side, group } of this.gates) {
      for (const [i, y] of [0.2, 0.46].entries()) put(group, "box", stripes[i % 2], [side * (GATE / 2), y, HALF], [GATE, 0.13, 0.07]);
      for (const x of [0.08, GATE - 0.08]) put(group, "box", "coal", [side * x, 0.3, HALF], [0.09, 0.56, 0.09]);
      root.add(group);
    }
  }

  /** Puts the lift somewhere, with its gate open from 0 to 1. `turn` is where the gate looks. */
  place(x: number, y: number, z: number, turn: number, open: number): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = turn;
    for (const { side, group } of this.gates) {
      group.position.x = side * open * GATE * 0.86;
      group.scale.x = 1 - open * 0.72;
    }
    this.root.updateMatrixWorld(true);
    this.field.begin();
    this.field.add(this.root);
    this.field.end();
  }

  dispose(): void {
    this.field.dispose();
  }
}
