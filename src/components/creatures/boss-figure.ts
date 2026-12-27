import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bowShape } from "@/components/shared/creature-figure";
import { crystal, cut, heart, turned } from "@/components/theme/shapes";
import { THEME, color, dye, themed } from "@/components/theme/theme";
import { bossOf, type BossLook } from "@/lib/bosses";

type Spot = readonly [x: number, y: number, z: number];
type Paint = "body" | "second" | "light" | "white" | "dark" | "gold";
type Joint = "trunk" | "leftArm" | "rightArm" | "leftWing" | "rightWing" | "leftFoot" | "rightFoot";

/** Where things go on a body, in the units of a small creature: it stands on 0 and looks along z. */
interface Frame {
  top: number;
  /** Middle of the face, on the skin, and how much room it has. */
  face: Spot;
  faceSize: number;
  shoulder: Spot;
  /** Middle of the body, and the half of its width and of its depth there. */
  middle: number;
  half: number;
  depth: number;
}

const FRAMES: Record<BossLook["body"], Frame> = {
  pumpkin: { top: 1.32, face: [0, 0.86, 0.56], faceSize: 1.1, shoulder: [0.66, 0.78, 0.08], middle: 0.7, half: 0.74, depth: 0.6 },
  tall: { top: 1.86, face: [0, 1.38, 0.44], faceSize: 0.95, shoulder: [0.46, 0.98, 0.08], middle: 0.8, half: 0.5, depth: 0.48 },
  cube: { top: 1.34, face: [0, 0.9, 0.5], faceSize: 1.15, shoulder: [0.58, 0.72, 0.05], middle: 0.6, half: 0.6, depth: 0.5 },
  snowman: { top: 1.92, face: [0, 1.5, 0.36], faceSize: 0.85, shoulder: [0.5, 0.94, 0.08], middle: 0.62, half: 0.62, depth: 0.58 },
  bell: { top: 1.74, face: [0, 1.16, 0.5], faceSize: 1, shoulder: [0.48, 0.9, 0.08], middle: 0.6, half: 0.56, depth: 0.53 },
};

const ball = (radius: number, detail = 14) => new THREE.SphereGeometry(radius, detail, Math.ceil(detail * 0.75));

function coloured(degrees: number, strength: number, light: number): THREE.Color {
  const plain = new THREE.Color().setHSL(degrees / 360, strength, light, THREE.SRGBColorSpace);
  return new THREE.Color(dye(plain.getHex()));
}

/** Collects shapes and joins all that move together and have the same paint into one. */
class Workshop {
  readonly shapes = new Map<Joint, Map<Paint, THREE.BufferGeometry[]>>();

  add(joint: Joint, paint: Paint, shape: THREE.BufferGeometry, [x, y, z]: Spot = [0, 0, 0]): void {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    if (flat !== shape) shape.dispose();
    // Shapes can only be joined when they know the same things about themselves.
    for (const name of Object.keys(flat.attributes)) {
      if (name !== "position" && name !== "normal") flat.deleteAttribute(name);
    }
    const paints = this.shapes.get(joint) ?? new Map<Paint, THREE.BufferGeometry[]>();
    this.shapes.set(joint, paints);
    paints.set(paint, [...(paints.get(paint) ?? []), flat.translate(x, y, z)]);
  }
}

function addBody(shop: Workshop, { body }: BossLook): void {
  if (body === "pumpkin") {
    for (let i = 0; i < 7; i++) {
      const angle = (i * Math.PI * 2) / 7 + Math.PI / 2;
      shop.add("trunk", "body", ball(0.44).scale(1, 1.36, 1), [Math.cos(angle) * 0.33, 0.7, Math.sin(angle) * 0.2]);
    }
  } else if (body === "tall") {
    shop.add("trunk", "body", new THREE.CapsuleGeometry(0.5, 0.78, 8, 20), [0, 0.97, 0]);
  } else if (body === "cube") {
    shop.add("trunk", "body", new RoundedBoxGeometry(1.2, 1.2, 1, 4, 0.2), [0, 0.74, 0]);
  } else if (body === "snowman") {
    shop.add("trunk", "body", ball(0.62, 18), [0, 0.66, 0]);
    shop.add("trunk", "body", ball(0.45, 18), [0, 1.47, 0]);
    shop.add("trunk", "second", new THREE.TorusGeometry(0.4, 0.09, 8, 22).rotateX(Math.PI / 2), [0, 1.14, 0]);
  } else {
    const bell = turned([[0, 0.24], [0.6, 0.2], [0.7, 0.24], [0.62, 0.46], [0.55, 0.8], [0.5, 1.2], [0.36, 1.55], [0.16, 1.7], [0, 1.74]], 22);
    shop.add("trunk", "body", bell);
    for (let i = 0; i < 9; i++) {
      const angle = (i * Math.PI * 2) / 9;
      shop.add("trunk", "second", ball(0.15, 10), [Math.cos(angle) * 0.62, 0.24, Math.sin(angle) * 0.62]);
    }
  }
}

/** Up to five eyes in a bow, a smile and rosy cheeks: nobody has to be afraid. */
function addFace(shop: Workshop, { eyes }: BossLook, { face: [, y, z], faceSize }: Frame): void {
  const radius = faceSize * [0, 0.27, 0.19, 0.16, 0.14, 0.13][eyes];
  for (let i = 0; i < eyes; i++) {
    const across = i - (eyes - 1) / 2;
    const x = across * radius * 2.05;
    const up = y + faceSize * 0.1 + (eyes > 2 ? (1 - Math.abs(across)) * radius * 0.7 : 0);
    // The outer eyes follow the skin backwards.
    const front = z - x * x * 0.55;
    shop.add("trunk", "white", ball(radius), [x, up, front]);
    shop.add("trunk", "dark", ball(radius * 0.5, 10), [x * 0.94, up - radius * 0.06, front + radius * 0.72]);
    shop.add("trunk", "white", ball(radius * 0.16, 8), [x * 0.94 + radius * 0.2, up + radius * 0.18, front + radius * 1.16]);
  }
  const smile = new THREE.TorusGeometry(0.17 * faceSize, 0.028, 6, 14, Math.PI * 0.8).rotateZ(Math.PI * 1.1);
  shop.add("trunk", "dark", smile, [0, y - faceSize * 0.12, z + 0.06]);
  for (const side of [-1, 1]) {
    const [cheek, x] = [ball(0.09 * faceSize, 10).scale(1, 0.7, 0.5), side * 0.34 * faceSize];
    shop.add("trunk", "light", cheek, [x, y - faceSize * 0.14, z - x * x * 0.55 + 0.02]);
  }
}

function addTop(shop: Workshop, { top, points }: BossLook, { top: y, half, face }: Frame): void {
  const wide = Math.min(0.42, half * 0.72);
  const low = y - 0.12;
  const long = 1 + (points - 5) * 0.05;
  if (top === "mohawk") {
    for (let i = 0; i < 5; i++) {
      const angle = (i - 2) * 0.42;
      const spike = new THREE.ConeGeometry(0.12, 0.62 * long, 8).translate(0, 0.3 * long, 0).rotateZ(-angle);
      shop.add("trunk", i % 2 ? "light" : "second", spike, [Math.sin(angle) * 0.3, low - 0.04 + Math.cos(angle) * 0.06, -0.2]);
    }
    return;
  }
  if (top === "unicorn") {
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.CylinderGeometry(0.085 - i * 0.022, 0.12 - i * 0.022, 0.2 * long, 10).translate(0, i * 0.18 * long, 0);
      shop.add("trunk", i % 2 ? "light" : "gold", ring.rotateX(0.55), [0, low + 0.02, face[2] * 0.62]);
    }
  }
  for (const side of [-1, 1]) {
    const at: Spot = [side * wide, low, 0];
    if (top === "horns") {
      for (let i = 0; i < 4; i++) {
        const piece = ball(0.15 - i * 0.028, 10);
        shop.add("trunk", i === 3 ? "gold" : "light", piece, [side * (wide + [0, 0.13, 0.2, 0.18][i] * long), low + [0, 0.1, 0.25, 0.4][i] * long, 0]);
      }
    } else if (top === "antennae") {
      const stalk = new THREE.CylinderGeometry(0.03, 0.04, 0.5 * long, 8).translate(0, 0.25 * long, 0).rotateZ(-side * 0.4);
      shop.add("trunk", "dark", stalk, at);
      shop.add("trunk", "second", themed(() => ball(0.13), () => heart(0.34), () => crystal(0.24, 0.4))(), [side * (wide + 0.21 * long), low + 0.5 * long, 0]);
    } else if (top === "ears") {
      const ear = (size: number) => ball(0.17 * size).scale(1, 2.2 * long, 0.5).rotateZ(-side * 0.28);
      shop.add("trunk", "body", ear(1), [side * wide * 1.1, low + 0.3 * long, -0.02]);
      shop.add("trunk", "light", ear(0.62), [side * wide * 1.1, low + 0.3 * long, 0.05]);
    } else if (top === "flowers") {
      const middle: Spot = [side * (wide + 0.08), low + 0.06, 0.16];
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        shop.add("trunk", "second", ball(0.1, 8), [middle[0] + Math.cos(angle) * 0.14, middle[1] + Math.sin(angle) * 0.14, middle[2]]);
      }
      shop.add("trunk", "gold", ball(0.09, 8), [middle[0], middle[1], middle[2] + 0.06]);
    } else if (top === "curls") {
      for (let i = 0; i < 4; i++) {
        const angle = 0.35 + i * 0.5;
        shop.add("trunk", i % 2 ? "second" : "light", ball(0.17, 10), [side * Math.sin(angle) * wide * 1.35, low - 0.18 + Math.cos(angle) * 0.3, -0.06]);
      }
    } else {
      // Small ears beside the horn of a unicorn.
      shop.add("trunk", "body", new THREE.ConeGeometry(0.13, 0.3, 8).rotateZ(-side * 0.35), [side * wide, low + 0.08, 0]);
    }
  }
}

/** Arms are built around their shoulder, because that is what they turn around. */
function addArms(shop: Workshop, { arms }: BossLook): void {
  for (const side of [-1, 1]) {
    const joint: Joint = side < 0 ? "leftArm" : "rightArm";
    if (arms === "fins") {
      shop.add(joint, "second", ball(0.3).scale(1.15, 0.62, 0.3).rotateZ(side * 0.45), [side * 0.26, 0.1, 0]);
      continue;
    }
    const reach = (turn: number, paint: Paint) => {
      const [x, y] = [side * Math.cos(turn), Math.sin(turn)];
      shop.add(joint, "body", new THREE.CapsuleGeometry(0.075, 0.34, 4, 8).rotateZ(side * (turn - Math.PI / 2)), [x * 0.2, y * 0.2, 0]);
      if (arms !== "claws") {
        shop.add(joint, paint, ball(0.15, 10), [x * 0.48, y * 0.48, 0]);
        shop.add(joint, paint, ball(0.065, 8), [x * 0.48 - side * 0.1, y * 0.48 + 0.12, 0.05]);
        return;
      }
      for (const jaw of [-1, 1]) {
        const half = ball(0.17, 10).scale(1.25, 0.55, 0.7).rotateZ(side * (turn + jaw * 0.42));
        shop.add(joint, paint, half, [x * 0.56 - y * jaw * 0.1 * side, y * 0.56 + Math.cos(turn) * jaw * 0.1, 0]);
      }
    };
    reach(arms === "manyHands" ? 0.75 : 0.5, "second");
    if (arms === "manyHands") reach(-0.35, "light");
  }
}

function addBack(shop: Workshop, { back, points }: BossLook, { middle, half, top }: Frame): void {
  if (back === "wings") {
    for (const side of [-1, 1]) {
      const joint: Joint = side < 0 ? "leftWing" : "rightWing";
      const feathers = 3 + Math.floor(points / 5);
      for (let i = 0; i < feathers; i++) {
        const turn = 1 - (i * 1.5) / feathers;
        const long = 0.52 - i * 0.05;
        const feather = ball(long, 12).scale(1, 0.34, 0.12).rotateZ(side * turn);
        shop.add(joint, i % 2 ? "light" : "second", feather, [side * Math.cos(turn) * long * 0.85, Math.sin(turn) * long * 0.85, i * 0.02]);
      }
    }
    return;
  }
  const tall = (top - 0.1) / 2;
  const centre = Math.max(middle, tall);
  for (let i = 0; i < points; i++) {
    // An open ring around the body: below are the feet.
    const angle = -0.6 + ((Math.PI + 1.2) * i) / (points - 1);
    const [x, y] = [Math.cos(angle) * (half + 0.04), centre + Math.sin(angle) * (tall + 0.02)];
    if (back === "spikes") {
      const spike = new THREE.ConeGeometry(0.13, 0.42, themed(8, 8, 5)).rotateZ(angle - Math.PI / 2);
      shop.add("trunk", i % 2 ? "light" : "second", THEME === "heroes" ? cut(spike) : spike, [x, y, -0.18]);
    } else {
      shop.add("trunk", i % 2 ? "light" : "second", ball(0.24, 10).scale(1.2, 0.8, 0.4).rotateZ(angle), [x, y, -0.2]);
    }
  }
}

function addMarks(shop: Workshop, { marks, body }: BossLook, { middle, half, depth, face, faceSize }: Frame): void {
  if (marks === "belly") {
    // Below the smile, however low that is.
    const highest = face[1] - faceSize * 0.36;
    const radius = Math.min(0.36, (highest - 0.06) / 2);
    const y = Math.min(middle - 0.16, highest - radius);
    shop.add("trunk", "light", ball(radius).scale(half * 1.6, 1, 0.1 / radius), [0, y, depth - 0.08]);
  } else if (marks === "stripes") {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const stripe = new THREE.CapsuleGeometry(0.045, 0.2, 3, 8).rotateZ(Math.PI / 2 + side * 0.25).rotateY(side * 0.75);
        shop.add("trunk", "second", stripe, [side * half * 0.8, middle - 0.22 + i * 0.17, depth * (body === "cube" ? 1 : 0.68)]);
      }
    }
  } else {
    for (const [x, y, size] of [[-0.6, -0.12, 0.12], [0.66, 0.04, 0.09], [0.35, -0.3, 0.1], [-0.2, -0.34, 0.07], [-0.76, 0.16, 0.07]]) {
      const front = body === "cube" ? depth : depth * Math.sqrt(Math.max(0, 1 - x * x)) * 0.98;
      shop.add("trunk", "second", ball(size, 10).scale(1, 1, 0.45), [x * half, middle + y, front]);
    }
  }
}

/** Every boss wears a crown, and each style of the game adds something of its own. */
function addDress(shop: Workshop, { points }: BossLook, { top, shoulder, half, depth, middle, face, faceSize }: Frame): void {
  shop.add("trunk", "gold", new THREE.CylinderGeometry(0.27, 0.24, 0.13, 14), [0, top + 0.05, 0]);
  const tips = Math.min(9, points);
  for (let i = 0; i < tips; i++) {
    const angle = (i * Math.PI * 2) / tips + Math.PI / 2;
    const [x, z] = [Math.cos(angle) * 0.25, Math.sin(angle) * 0.25];
    shop.add("trunk", "gold", new THREE.ConeGeometry(0.07, 0.18, 6), [x, top + 0.19, z]);
    shop.add("trunk", "second", ball(0.04, 6), [x, top + 0.29, z]);
  }
  if (THEME === "doll") shop.add("trunk", "second", bowShape(0.55), [0, Math.min(middle, face[1] - faceSize * 0.5), depth + 0.02]);
  if (THEME === "heroes") {
    for (const side of [-1, 1]) {
      const plate = cut(new THREE.IcosahedronGeometry(0.22, 0).scale(1, 0.8, 1));
      shop.add("trunk", "gold", plate, [side * Math.min(half, shoulder[0]), shoulder[1] + 0.14, 0]);
    }
  }
}

function build(look: BossLook, frame: Frame): Workshop {
  const shop = new Workshop();
  addBody(shop, look);
  addFace(shop, look, frame);
  addTop(shop, look, frame);
  addArms(shop, look);
  addBack(shop, look, frame);
  addMarks(shop, look, frame);
  addDress(shop, look, frame);
  for (const joint of ["leftFoot", "rightFoot"] as const) shop.add(joint, "second", ball(0.2, 12).scale(1.1, 0.75, 1.4));
  return shop;
}

export interface BossPose {
  x: number;
  z: number;
  /** On top of its own size: friends are drawn smaller. */
  scale: number;
  turn: number;
  /** Seconds; every boss moves in its own way. */
  clock: number;
  /** How much of its own colour is back, from 0 to 1. */
  freed: number;
}

/** The boss of one level. */
export class BossFigure {
  readonly group = new THREE.Group();
  readonly look: BossLook;
  /** Its height without the scale of a pose, with everything that is on its head. */
  readonly height: number;
  readonly own: THREE.Color;
  readonly second: THREE.Color;
  private readonly joints = {} as Record<Joint, THREE.Group>;
  private readonly paints: Record<Paint, THREE.Material & { color: THREE.Color }>;

  constructor(
    readonly level: number,
    private readonly spell: THREE.Color
  ) {
    const look = bossOf(level);
    const frame = FRAMES[look.body];
    this.look = look;
    this.height = (frame.top + 0.45) * look.size;
    this.own = coloured(look.hue, 0.66, 0.58);
    this.second = coloured(look.secondHue, 0.72, 0.55);
    const plain = (paint: THREE.Color) => new THREE.MeshLambertMaterial({ color: paint });
    this.paints = {
      body: plain(this.own),
      second: plain(this.second),
      light: plain(coloured(look.secondHue + 25, 0.8, 0.8)),
      white: plain(new THREE.Color(themed(0xffffff, 0xffffff, 0x9ff7f0))),
      dark: plain(new THREE.Color(themed(0x1c1b19, 0x5b1a3f, 0x12304a))),
      gold: new THREE.MeshStandardMaterial({ color: color(0xf0b32e), metalness: 0.35, roughness: 0.35 }),
    };

    const { shoulder, half } = frame;
    const places: Record<Joint, Spot> = {
      trunk: [0, 0, 0],
      leftArm: [-shoulder[0], shoulder[1], shoulder[2]],
      rightArm: [shoulder[0], shoulder[1], shoulder[2]],
      leftWing: [-half * 0.6, shoulder[1] + 0.1, -0.3],
      rightWing: [half * 0.6, shoulder[1] + 0.1, -0.3],
      leftFoot: [-0.27, 0.14, 0.12],
      rightFoot: [0.27, 0.14, 0.12],
    };
    for (const [joint, paints] of build(look, frame).shapes) {
      const part = new THREE.Group();
      part.position.set(...places[joint]);
      for (const [paint, shapes] of paints) {
        const mesh = new THREE.Mesh(mergeGeometries(shapes), this.paints[paint]);
        for (const shape of shapes) shape.dispose();
        mesh.castShadow = paint !== "white" && paint !== "dark";
        mesh.frustumCulled = false;
        part.add(mesh);
      }
      this.joints[joint] = part;
      this.group.add(part);
    }
  }

  pose({ x, z, scale, turn, clock, freed }: BossPose): void {
    const { gait, size } = this.look;
    const whole = size * scale;
    const beat = clock * 5;
    const step = Math.sin(beat);
    const { leftArm, rightArm, leftWing, rightWing, leftFoot, rightFoot } = this.joints;
    let [y, roll, twist] = [Math.abs(step) * 0.05, 0, 0];
    if (gait === "hop") y = Math.abs(step) * 0.22;
    else if (gait === "float") y = 0.22 + Math.sin(clock * 2.6) * 0.1;
    else if (gait === "sway") roll = step * 0.13;
    else twist = step * 0.38;
    this.group.position.set(x, y * whole, z);
    this.group.rotation.set(0, turn + twist, roll);
    this.group.scale.setScalar(whole);
    // The arms are never quite together, so that it seems to wave.
    leftArm.rotation.z = -0.15 - Math.sin(clock * 6) * 0.35;
    rightArm.rotation.z = 0.15 + Math.sin(clock * 6 + 1.1) * 0.35;
    if (leftWing && rightWing) {
      rightWing.rotation.y = 0.15 + Math.sin(clock * 9) * 0.4;
      leftWing.rotation.y = -rightWing.rotation.y;
    }
    leftFoot.position.set(-0.27, 0.14 + Math.max(0, step) * 0.12, 0.12 + step * 0.14);
    rightFoot.position.set(0.27, 0.14 + Math.max(0, -step) * 0.12, 0.12 - step * 0.14);
    this.paints.body.color.copy(this.spell).lerp(this.own, 0.55 + 0.45 * freed);
  }

  dispose(): void {
    this.group.traverse((item) => {
      if (item instanceof THREE.Mesh) (item.geometry as THREE.BufferGeometry).dispose();
    });
    for (const paint of Object.values(this.paints)) paint.dispose();
  }
}

/** All bosses in the picture, the own one and those of friends: `begin`, `add` for each, `end`. */
export class BossCast {
  private readonly figures = new Map<string, BossFigure>();
  private readonly seen = new Set<string>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly spell: THREE.Color
  ) {}

  /** The boss of a level, made when it is needed for the first time. `who` is whose lanes it walks on. */
  figure(who: string, level: number): BossFigure {
    const known = this.figures.get(who);
    if (known?.level === level) return known;
    if (known) this.drop(who, known);
    const figure = new BossFigure(level, this.spell);
    this.figures.set(who, figure);
    this.scene.add(figure.group);
    return figure;
  }

  begin(): void {
    this.seen.clear();
  }

  add(who: string, level: number, pose: BossPose): void {
    this.figure(who, level).pose(pose);
    this.seen.add(who);
  }

  end(): void {
    for (const [who, { group }] of this.figures) group.visible = this.seen.has(who);
  }

  private drop(who: string, figure: BossFigure): void {
    this.scene.remove(figure.group);
    figure.dispose();
    this.figures.delete(who);
  }

  dispose(): void {
    for (const [who, figure] of [...this.figures]) this.drop(who, figure);
  }
}
