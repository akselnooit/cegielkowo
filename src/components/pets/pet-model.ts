import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted } from "@/components/shared/painted";
import { crystal, heart } from "@/components/theme/shapes";
import { THEME, dye, themed } from "@/components/theme/theme";
import { TUFTS, type Pet, type PetKind } from "@/lib/pet-care";

type Triple = [number, number, number];

/** Fur and second colour of the eight pets, in the order of the yard. */
const COATS: [number, number][] = [
  [0xc98a4b, 0xf6e6cf],
  [0xf0a04b, 0xfff1dc],
  [0x8d9099, 0xf1f1f3],
  [0xf4ead8, 0xb9824f],
  [0x5d4a3e, 0xd9a670],
  [0x3d3b40, 0xf4f4f4],
  [0xf7efe4, 0xe0a46a],
  [0xb5b0aa, 0xffffff],
];
const COLLARS = [0xd9534a, 0x4f86b8, 0x6fae7b, 0x9b6fc4, 0xf0b32e, 0xe88aa5, 0x3f9d8a, 0xc8643c];
const WET = new THREE.Color(0x4a4744);

/** Places on the side of the body that faces the player. */
const DIRT: Triple[] = [
  [0.42, 1.05, 0.25], [-0.45, 0.8, 0.2], [0.05, 1.25, 0.32], [0.55, 0.75, -0.4], [-0.5, 1.1, -0.35], [0.3, 0.55, 0.42],
];
const HEAD_DIRT: Triple[] = [[0.4, 0.28, 0.4], [-0.34, -0.2, 0.46]];
const FOAM: Triple[] = [
  [0.4, 1.2, 0.2], [-0.4, 1.15, 0.2], [0.55, 0.95, -0.1], [-0.58, 0.9, -0.1], [0.05, 1.42, -0.1], [0.3, 1.32, -0.5],
  [-0.3, 1.32, -0.5], [0.5, 0.7, 0.3], [-0.5, 0.65, 0.3], [0.1, 0.75, 0.62], [0.6, 0.8, -0.6], [-0.6, 0.8, -0.6],
];
const HEAD_FOAM: Triple[] = [[0, 0.66, 0.05], [0.28, 0.58, 0.1], [-0.28, 0.58, 0.1], [0.1, 0.82, 0]];
/** Where the long fur grows: three places on the head, four on the body. */
const TUFT_PLACES: { on: "head" | "body"; at: Triple; tilt: Triple }[] = [
  { on: "head", at: [0, 0.62, 0.12], tilt: [0.35, 0, 0] },
  { on: "head", at: [0.56, -0.18, 0.22], tilt: [0.2, 0, -2] },
  { on: "head", at: [-0.56, -0.18, 0.22], tilt: [0.2, 0, 2] },
  { on: "body", at: [0, 0.68, 0.62], tilt: [2.5, 0, 0] },
  { on: "body", at: [0.6, 0.95, -0.25], tilt: [0, 0, -1.4] },
  { on: "body", at: [-0.6, 0.95, -0.25], tilt: [0, 0, 1.4] },
  { on: "body", at: [0, 1.42, -0.45], tilt: [-0.4, 0, 0] },
];

/** Shapes shared by all pets. */
export class PetKit {
  readonly ball = new THREE.SphereGeometry(1, 20, 16);
  readonly cone = new THREE.ConeGeometry(1, 1, 12);
  readonly tube = new THREE.CylinderGeometry(1, 1, 1, 12);
  readonly ring = new THREE.TorusGeometry(1, 0.16, 8, 24);
  readonly heart = heart();
  readonly crystal = crystal(1, 1);
  private readonly paints: THREE.Material[] = [];

  paint(hex: number): THREE.MeshLambertMaterial {
    const paint = new THREE.MeshLambertMaterial({ color: hex });
    this.paints.push(paint);
    return paint;
  }

  dispose(): void {
    for (const shape of [this.ball, this.cone, this.tube, this.ring, this.heart, this.crystal]) shape.dispose();
    for (const paint of this.paints) paint.dispose();
  }
}

/** A dog or a cat made of round shapes. It looks towards the player and changes with its needs. */
export class PetModel {
  readonly group = new THREE.Group();
  readonly kind: PetKind;
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly bowl = new THREE.Group();
  private readonly meal: THREE.Mesh;
  private readonly tongue: THREE.Mesh;
  private readonly lids: THREE.Mesh[] = [];
  private readonly coat: { paint: THREE.MeshLambertMaterial; dry: THREE.Color }[] = [];
  private readonly dirt: THREE.Mesh[] = [];
  private readonly foam: THREE.Mesh[] = [];
  private readonly tufts: THREE.Group[] = [];
  private readonly phase: number;
  private eating = 0;
  private joy = 0;

  constructor(
    private readonly kit: PetKit,
    id: number,
    kind: PetKind
  ) {
    this.kind = kind;
    this.phase = id * 1.37;
    const [furHex, secondHex] = COATS[id % COATS.length];
    const fur = this.furPaint(dye(furHex));
    const second = this.furPaint(dye(secondHex));
    const dark = kit.paint(0x2a2624);
    const white = kit.paint(0xffffff);
    const pink = kit.paint(0xe88f9c);
    const { ball, cone, tube } = kit;
    const dog = kind === "dog";

    this.put(this.body, ball, fur, [0, 0.95, -0.2], [0.62, 0.58, 0.86]);
    this.put(this.body, ball, second, [0, 0.86, 0.36], [0.42, 0.44, 0.36]);
    for (const x of [-0.32, 0.32]) {
      for (const z of [0.34, -0.72]) {
        this.put(this.body, tube, fur, [x, 0.36, z], [0.17, 0.6, 0.17]);
        this.put(this.body, ball, second, [x, 0.12, z + 0.07], [0.2, 0.13, 0.25]);
      }
    }
    this.put(this.body, kit.ring, kit.paint(themed(COLLARS[id % COLLARS.length], 0xff3f9b, 0x3c4a5c)), [0, 1.3, 0.34], [0.38, 0.38, 0.5], [1.2, 0, 0]);
    this.put(this.body, ball, kit.paint(0xf0b32e), [0, 1.12, 0.74], [0.09, 0.09, 0.09]);

    this.head.position.set(0, 1.78, 0.42);
    this.put(this.head, ball, fur, [0, 0, 0], [0.66, 0.6, 0.58]);
    this.put(this.head, ball, second, [0, -0.2, 0.46], dog ? [0.34, 0.26, 0.34] : [0.3, 0.2, 0.2]);
    this.put(this.head, ball, dog ? dark : pink, [0, dog ? -0.08 : -0.12, dog ? 0.8 : 0.66], dog ? [0.12, 0.09, 0.08] : [0.07, 0.05, 0.05]);
    for (const x of [-0.25, 0.25]) {
      this.put(this.head, ball, dark, [x, 0.08, 0.5], [0.11, 0.13, 0.08]);
      this.put(this.head, ball, white, [x + 0.04, 0.13, 0.57], [0.04, 0.04, 0.03]);
      this.lids.push(this.put(this.head, ball, fur, [x, 0.08, 0.51], [0.13, 0.15, 0.09]));
    }
    this.tongue = this.put(this.head, ball, pink, [0, -0.38, 0.62], [0.11, 0.16, 0.05]);
    if (dog) {
      const ear = id % 3 === 0 ? fur : second;
      for (const side of [-1, 1]) {
        this.put(this.head, ball, ear, [side * 0.62, 0.02, 0.02], [0.17, 0.44, 0.24], [0, 0, side * 0.3]);
      }
      this.tail.position.set(0, 1.2, -0.95);
      this.put(this.tail, ball, fur, [0, 0.3, -0.12], [0.13, 0.42, 0.13], [-0.35, 0, 0]);
      this.put(this.tail, ball, second, [0, 0.62, -0.24], [0.11, 0.16, 0.11]);
    } else {
      for (const side of [-1, 1]) {
        this.put(this.head, cone, fur, [side * 0.38, 0.62, 0], [0.24, 0.48, 0.16], [0, 0, -side * 0.2]);
        this.put(this.head, cone, pink, [side * 0.37, 0.6, 0.09], [0.14, 0.32, 0.1], [0, 0, -side * 0.2]);
        for (const lift of [-0.08, 0.02, 0.12]) {
          this.put(this.head, tube, white, [side * 0.5, -0.2 + lift, 0.56], [0.012, 0.5, 0.012], [0, side * 0.35, Math.PI / 2 + side * lift * 1.6]);
        }
      }
      this.tail.position.set(0, 1.05, -1);
      for (let i = 0; i < 7; i++) {
        this.put(this.tail, ball, i > 4 ? second : fur, [0, i * 0.17, -Math.sin(i * 0.55) * 0.26], [0.13, 0.14, 0.13]);
      }
    }
    this.body.add(this.tail);
    this.group.add(this.body, this.head);

    const mud = kit.paint(0x7a5a3c);
    for (const at of DIRT) this.dirt.push(this.put(this.body, ball, mud, at, [0.2, 0.17, 0.2]));
    for (const at of HEAD_DIRT) this.dirt.push(this.put(this.head, ball, mud, at, [0.15, 0.13, 0.13]));
    for (const at of FOAM) this.foam.push(this.put(this.body, ball, white, at, [0.24, 0.24, 0.24]));
    for (const at of HEAD_FOAM) this.foam.push(this.put(this.head, ball, white, at, [0.2, 0.2, 0.2]));
    for (const place of TUFT_PLACES.slice(0, TUFTS)) {
      const tuft = new THREE.Group();
      tuft.position.set(...place.at);
      tuft.rotation.set(...place.tilt);
      for (const [x, z, height] of [[0, 0, 0.62], [0.15, 0.05, 0.5], [-0.15, 0.05, 0.5], [0.05, 0.15, 0.44]]) {
        this.put(tuft, cone, fur, [x, height / 2 - 0.06, z], [0.13, height, 0.13], [z * 1.5, 0, -x * 2.2]);
      }
      (place.on === "head" ? this.head : this.body).add(tuft);
      this.tufts.push(tuft);
    }

    this.dress();

    const dish = kit.paint(themed(dog ? 0x4f86b8 : 0xe88aa5, dog ? 0xb794f6 : 0xff5fae, dog ? 0x2b6fae : 0x7a55c0));
    this.put(this.bowl, tube, dish, [0, 0.13, 0], [0.46, 0.26, 0.46]);
    this.meal = this.put(this.bowl, ball, kit.paint(0x9a6a3c), [0, 0.26, 0], [0.4, 0.2, 0.4]);
    this.bowl.position.set(0, 0, 1.35);
    this.group.add(this.bowl);
  }

  /** A bow, a crown and rosy cheeks, or golden armour with crystals along the back. */
  private dress(): void {
    const { kit, head, body } = this;
    const { ball, cone, tube } = kit;
    const gold = kit.paint(themed(0xf0b32e, 0xffc845, 0xd3ae62));
    if (THEME === "doll") {
      const [rose, blush] = [kit.paint(0xff3f9b), kit.paint(0xffa3c8)];
      const side = this.kind === "dog" ? 0.42 : 0.4;
      for (const way of [-1, 1]) {
        this.put(head, cone, rose, [side + way * 0.15, 0.6, 0.24], [0.17, 0.28, 0.1], [0, 0, way * (Math.PI / 2) - 0.35]);
        this.put(head, ball, blush, [way * 0.44, -0.16, 0.4], [0.12, 0.08, 0.06]);
        // Lashes on the outer side of the eyes.
        for (const lift of [0.1, 0.18]) this.put(head, tube, kit.paint(0x5b1a3f), [way * (0.38 - lift * 0.2), 0.1 + lift, 0.55], [0.012, 0.12, 0.012], [0, 0, -way * (1.3 - lift * 4)]);
      }
      this.put(head, ball, gold, [side, 0.6, 0.27], [0.08, 0.08, 0.08]);
      this.put(body, kit.heart, gold, [0, 1.08, 0.8], [0.26, 0.26, 0.2]);
    } else if (THEME === "heroes") {
      const glow = kit.paint(0x5ff0e4);
      this.put(head, kit.crystal, glow, [0, 0.36, 0.56], [0.15, 0.24, 0.1]);
      for (const way of [-1, 1]) this.put(head, cone, gold, [way * 0.17, 0.66, 0.2], [0.075, 0.34, 0.075], [0.25, 0, -way * 0.3]);
      for (const way of [-1, 1]) this.put(body, ball, gold, [way * 0.44, 1.16, 0.12], [0.26, 0.2, 0.3], [0, 0, -way * 0.5]);
      for (const [y, z, size] of [[1.62, -0.1, 0.4], [1.58, -0.72, 0.34]]) this.put(body, kit.crystal, glow, [0, y, z], [size * 0.5, size, size * 0.5], [-0.35, 0, 0]);
      this.put(body, kit.crystal, glow, [0, 1.08, 0.8], [0.16, 0.24, 0.12]);
    }
  }

  private furPaint(hex: number): THREE.MeshLambertMaterial {
    const paint = this.kit.paint(hex);
    this.coat.push({ paint, dry: new THREE.Color(hex) });
    return paint;
  }

  private put(
    parent: THREE.Object3D,
    shape: THREE.BufferGeometry,
    paint: THREE.Material,
    at: Triple,
    scale: Triple,
    turn: Triple = [0, 0, 0]
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(shape, paint);
    mesh.position.set(...at);
    mesh.scale.set(...scale);
    mesh.rotation.set(...turn);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /**
   * The clean, brushed pet as two coloured shapes, the body and the tail that wags at `tailAt`, so that
   * a village full of pets stays light to draw.
   */
  bake(): { body: THREE.BufferGeometry; tail: THREE.BufferGeometry; tailAt: THREE.Vector3 } {
    for (const extra of [...this.dirt, ...this.foam, ...this.tufts, ...this.lids]) extra.visible = false;
    this.bowl.visible = false;
    this.group.updateMatrixWorld(true);
    const shapes: { body: THREE.BufferGeometry[]; tail: THREE.BufferGeometry[] } = { body: [], tail: [] };
    const collect = (object: THREE.Object3D, into: THREE.BufferGeometry[]) => {
      if (!object.visible) return;
      if (object instanceof THREE.Mesh) {
        const shape = (object.geometry as THREE.BufferGeometry).clone().applyMatrix4(object.matrixWorld);
        into.push(painted(shape, (object.material as THREE.MeshLambertMaterial).color));
      }
      for (const child of object.children) collect(child, child === this.tail ? shapes.tail : into);
    };
    collect(this.group, shapes.body);
    const tailAt = this.tail.getWorldPosition(new THREE.Vector3());
    const body = mergeGeometries(shapes.body);
    const tail = mergeGeometries(shapes.tail).translate(-tailAt.x, -tailAt.y, -tailAt.z);
    for (const shape of [...shapes.body, ...shapes.tail]) shape.dispose();
    return { body, tail, tailAt };
  }

  /** The tuft closest to a point of the scene, or -1 when none grows within reach. */
  nearestTuft(pet: Pet, point: THREE.Vector3, reach: number): number {
    let best = -1;
    let bestGap = reach;
    const place = new THREE.Vector3();
    this.tufts.forEach((tuft, i) => {
      if (!pet.tufts[i]) return;
      const gap = tuft.getWorldPosition(place).distanceTo(point);
      if (gap < bestGap) {
        best = i;
        bestGap = gap;
      }
    });
    return best;
  }

  munch(): void {
    this.eating = 0.5;
  }

  rejoice(seconds: number): void {
    this.joy = Math.max(this.joy, seconds);
  }

  update(pet: Pet, clock: number, dt: number, close: boolean): void {
    this.eating = Math.max(0, this.eating - dt);
    this.joy = Math.max(0, this.joy - dt);
    const t = clock + this.phase;
    const glad = this.joy > 0;
    const nod = this.eating > 0 ? 0.55 + Math.sin(clock * 22) * 0.12 : Math.sin(t * 1.6) * 0.05;
    this.head.rotation.x += (nod - this.head.rotation.x) * Math.min(1, dt * 12);
    this.head.rotation.z = Math.sin(t * 0.9) * 0.08;
    this.body.scale.y = 1 + Math.sin(t * 2.4) * 0.012;
    this.group.position.y = glad ? Math.abs(Math.sin(clock * 8)) * 0.45 : 0;
    const dog = this.kind === "dog";
    this.tail.rotation.z = Math.sin(t * (glad ? 22 : dog ? 9 : 2.2)) * (dog ? 0.5 : 0.3);
    const blink = (t * 0.45) % 1 > 0.955;
    for (const lid of this.lids) lid.visible = blink;
    this.tongue.visible = dog || glad;

    for (const { paint, dry } of this.coat) paint.color.copy(dry).lerp(WET, pet.wet * 0.38);
    this.dirt.forEach((spot, i) => {
      spot.visible = pet.dirt > (i + 0.2) / this.dirt.length;
    });
    // Foam grows while the dirt goes and is gone with the last of it.
    const foam = pet.dirt > 0 ? Math.min(1, pet.wet * 1.6) : 0;
    this.foam.forEach((bubble, i) => {
      bubble.visible = foam > i / this.foam.length;
    });
    this.tufts.forEach((tuft, i) => {
      tuft.visible = pet.tufts[i];
    });
    this.bowl.visible = close && (pet.hunger > 0 || this.eating > 0);
    this.meal.scale.y = 0.04 + pet.hunger * 0.2;
  }
}
