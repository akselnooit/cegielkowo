import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { COAL, STEEL, WHITE, teamColor } from "@/components/malinka/hill-paints";
import { launcherShape, type InHands } from "@/components/malinka/launcher-models";
import { Pile } from "@/components/malinka/pile";
import { AvatarKit, headPieces, joined, type Piece } from "@/components/people/avatar-model";
import type { Look } from "@/lib/avatar";
import type { Team } from "@/lib/malinka-match";
import type { LauncherSkin } from "@/lib/skins";
import { turnBetween } from "@/lib/walking";

/** How a figure stands and moves in one picture. */
export interface Stand {
  x: number;
  y: number;
  z: number;
  /** Where the body looks, and how far up or down. */
  turn: number;
  tilt: number;
  /** From 0 for upright to 1 for crouched. */
  crouch: number;
  /** Metres a second over the ground. */
  speedX: number;
  speedZ: number;
  stands: boolean;
  reloads: boolean;
  works: boolean;
  /** On the track with skis, or in the air behind its edge. */
  skis: "none" | "track" | "air";
}

const HIP = 0.86;
const SHOULDER = 0.47;
const NECK = 0.55;
const THIGH = 0.43;
const SHIN = 0.44;
/** The head of a figure in the villages is much bigger; here it has the size the rules know. */
const HEAD = 0.42;
const { sin, cos, abs, min, max, hypot, acos, atan2, PI } = Math;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** How far a boot reaches to the front and to the back. */
const TOE = 0.15;
const HEEL = 0.08;

/** How far the hip and the knee are bent when the foot is that far ahead of the hip and that far below it. */
function bent(ahead: number, down: number): { thigh: number; shin: number } {
  const far = min(THIGH + SHIN - 0.004, max(0.2, hypot(ahead, down)));
  const knee = acos(max(-1, min(1, (THIGH * THIGH + far * far - SHIN * SHIN) / (2 * THIGH * far))));
  const inner = acos(max(-1, min(1, (THIGH * THIGH + SHIN * SHIN - far * far) / (2 * THIGH * SHIN))));
  return { thigh: atan2(ahead, down) + knee, shin: PI - inner };
}

/** Joins what was piled up with pieces of the figures in the villages. */
function withPieces(pile: Pile, pieces: readonly Piece[], size: number, y: number): THREE.BufferGeometry {
  const shape = joined(pieces);
  const plain = shape.toNonIndexed();
  shape.dispose();
  plain.deleteAttribute("uv");
  plain.scale(size, size, size).translate(0, y, 0);
  const own = pile.build();
  const whole = mergeGeometries([own, plain]);
  own.dispose();
  plain.dispose();
  return whole;
}

interface Shapes {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  arms: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
}

/** A person in the padded suit of the team, with the face, the hair and the hat of their own figure. */
function personShapes(team: Team, look: Look): Shapes {
  const suit = teamColor(team);
  const dark = suit.clone().multiplyScalar(0.72);
  const trousers = suit.clone().lerp(new THREE.Color(0x1f2a40), 0.62);
  const kit = new AvatarKit();

  const body = new Pile();
  // Rings of down, one above the other.
  for (const [y, wide, deep, paint] of [[0.06, 0.2, 0.155, dark], [0.18, 0.222, 0.17, suit], [0.31, 0.232, 0.176, suit], [0.43, 0.214, 0.16, suit]] as const) body.ball(0, y, 0, [wide, 0.088, deep], paint, 7, 14);
  body.ball(0, 0.245, 0, [0.232, 0.026, 0.178], WHITE, 5, 14);
  for (const side of [-1, 1]) body.ball(side * 0.215, SHOULDER - 0.01, 0, [0.095, 0.085, 0.095], suit, 6, 10);
  body.pillar(0, 0, [0.48, 0.56], [0.105, 0.1], WHITE, { sides: 12, shade: 0.9 });
  body.box([-0.13, 0.13], [0.08, 0.42], [-0.3, -0.13], new THREE.Color(0x2f3b4a), { top: WHITE });
  body.ball(0, 0.45, -0.21, [0.115, 0.075, 0.08], WHITE, 6, 10);
  for (const side of [-1, 1]) body.bar([side * 0.1, 0.5, -0.12], [side * 0.12, 0.2, 0.165], 0.016, COAL, 5);

  const head = new Pile();
  // Whoever wears no hat gets a woollen one in the colour of the team.
  if (look.hat === 0) {
    head.turned(0, -0.005, [[0.186, 0.2], [0.183, 0.25], [0.15, 0.32], [0.085, 0.365], [0, 0.378]], suit, { shade: 0.85 });
    head.turned(0, -0.005, [[0.19, 0.19], [0.193, 0.215], [0.188, 0.24]], WHITE, { shade: 1 });
    head.ball(0, 0.395, -0.005, [0.045, 0.045, 0.045], WHITE, 6, 8);
  } else {
    head.pillar(0, 0, [0.225, 0.262], [0.187, 0.183], suit, { sides: 14, shade: 1 });
  }

  const arms = new Pile();
  arms.bar([-0.225, 0, 0], [-0.23, -0.19, 0.13], 0.066, suit, 8);
  arms.bar([-0.23, -0.19, 0.13], [-0.13, -0.155, 0.31], 0.058, suit, 8);
  arms.bar([0.225, 0, 0], [0.17, -0.2, 0.19], 0.066, suit, 8);
  arms.bar([0.17, -0.2, 0.19], [-0.06, -0.15, 0.5], 0.058, suit, 8);
  for (const [x, y, z] of [[-0.225, 0, 0], [-0.23, -0.19, 0.13], [0.225, 0, 0], [0.17, -0.2, 0.19]]) arms.ball(x, y, z, [0.068, 0.068, 0.068], suit, 5, 8);
  for (const [x, y, z] of [[-0.12, -0.15, 0.335], [-0.075, -0.145, 0.525]]) arms.ball(x, y, z, [0.058, 0.055, 0.062], COAL, 6, 8);

  const thigh = new Pile();
  thigh.bar([0, 0, 0], [0, -THIGH, 0], 0.088, trousers, 8);
  thigh.ball(0, 0, 0, [0.098, 0.098, 0.098], trousers, 5, 8);
  thigh.box([-0.09, 0.09], [-THIGH + 0.05, -0.05], [-0.018, 0.018], WHITE, { shade: 1 });
  const shin = new Pile();
  shin.bar([0, 0, 0], [0, -SHIN + 0.1, 0], 0.074, trousers, 8);
  shin.ball(0, 0, 0, [0.086, 0.086, 0.086], trousers, 5, 8);
  shin.box([-0.068, 0.068], [-SHIN, -SHIN + 0.17], [-0.085, 0.16], COAL, { shade: 0.9 });
  shin.box([-0.074, 0.074], [-SHIN + 0.14, -SHIN + 0.19], [-0.09, 0.09], WHITE, { shade: 1 });

  const shapes = { body: body.build(), head: withPieces(head, headPieces(kit, look), HEAD, 0.15), arms: arms.build(), thigh: thigh.build(), shin: shin.build() };
  kit.dispose();
  return shapes;
}

/** A robot of metal with a square head, a dark visor, eyes that shine and an antenna: nobody takes it for a person. */
function robotShapes(team: Team): Shapes {
  const suit = teamColor(team);
  const metal = new THREE.Color(0xdde4ea);
  const dark = new THREE.Color(0x39424e);
  const glow = suit.clone().lerp(WHITE, 0.55);

  const body = new Pile();
  body.block([-0.21, 0.21], [-0.13, 0.13], () => 0.12, (_, z) => 0.52 - abs(z) * 0.2, metal, { shade: 0.7 });
  body.box([-0.14, 0.14], [-0.04, 0.12], [-0.1, 0.1], dark);
  body.box([-0.17, 0.17], [0.2, 0.46], [0.125, 0.15], suit, { shade: 0.85 });
  body.bar([0, 0.34, 0.145], [0, 0.34, 0.165], 0.055, glow, 12);
  for (const y of [0.15, 0.17]) body.box([-0.12, 0.12], [y, y + 0.008], [0.128, 0.134], dark);
  for (const side of [-1, 1]) {
    body.ball(side * 0.245, SHOULDER - 0.01, 0, [0.09, 0.09, 0.095], suit, 6, 10);
    body.ball(side * 0.17, 0.48, 0.13, [0.012, 0.012, 0.012], dark, 4, 6);
  }
  body.box([-0.13, 0.13], [0.12, 0.42], [-0.26, -0.13], dark, { top: WHITE });
  body.box([-0.1, 0.1], [0.3, 0.36], [-0.268, -0.26], suit, { shade: 1 });
  body.ball(0, 0.45, -0.19, [0.11, 0.07, 0.07], WHITE, 6, 10);
  body.pillar(0, 0, [0.5, 0.58], [0.055, 0.055], dark, { sides: 8 });

  const head = new Pile();
  head.block([-0.16, 0.16], [-0.14, 0.145], () => 0.03, (_, z) => 0.3 - max(0, -z) * 0.18, metal, { shade: 0.78 });
  head.box([-0.135, 0.135], [0.125, 0.235], [0.14, 0.158], new THREE.Color(0x12171f), { shade: 1 });
  for (const side of [-1, 1]) {
    head.ball(side * 0.06, 0.182, 0.16, [0.03, 0.03, 0.012], glow, 6, 10);
    head.bar([side * 0.155, 0.17, 0], [side * 0.195, 0.17, 0], 0.058, suit, 10);
  }
  for (let i = 0; i < 4; i++) head.box([-0.07 + i * 0.038, -0.05 + i * 0.038], [0.06, 0.092], [0.143, 0.152], dark, { shade: 1 });
  head.bar([0.09, 0.29, -0.04], [0.105, 0.46, -0.06], 0.009, dark, 5);
  head.ball(0.106, 0.475, -0.062, [0.03, 0.03, 0.03], suit, 6, 8);

  const arms = new Pile();
  arms.bar([-0.24, 0, 0], [-0.24, -0.19, 0.13], 0.042, STEEL, 8);
  arms.bar([-0.24, -0.19, 0.13], [-0.13, -0.155, 0.31], 0.048, metal, 8);
  arms.bar([0.24, 0, 0], [0.18, -0.2, 0.19], 0.042, STEEL, 8);
  arms.bar([0.18, -0.2, 0.19], [-0.06, -0.15, 0.5], 0.048, metal, 8);
  for (const [x, y, z] of [[-0.24, -0.19, 0.13], [0.18, -0.2, 0.19]]) arms.ball(x, y, z, [0.06, 0.06, 0.06], dark, 6, 8);
  arms.bar([-0.2, -0.177, 0.2], [-0.183, -0.17, 0.23], 0.056, suit, 8);
  arms.bar([0.1, -0.184, 0.285], [0.07, -0.177, 0.325], 0.056, suit, 8);
  for (const [x, y, z] of [[-0.12, -0.15, 0.335], [-0.075, -0.145, 0.525]]) arms.box([x - 0.05, x + 0.05], [y - 0.045, y + 0.045], [z - 0.045, z + 0.055], dark);

  const thigh = new Pile();
  thigh.bar([0, 0, 0], [0, -THIGH, 0], 0.05, STEEL, 8);
  thigh.box([-0.07, 0.07], [-THIGH + 0.1, -0.08], [-0.065, 0.075], metal);
  thigh.ball(0, 0, 0, [0.085, 0.085, 0.085], dark, 6, 8);
  const shin = new Pile();
  shin.ball(0, 0, 0, [0.075, 0.075, 0.075], suit, 6, 8);
  shin.block([-0.062, 0.062], [-0.06, 0.07], () => -SHIN + 0.1, () => -0.05, metal, { shade: 0.75 });
  shin.box([-0.08, 0.08], [-SHIN, -SHIN + 0.1], [-0.1, 0.17], dark);
  return { body: body.build(), head: head.build(), arms: arms.build(), thigh: thigh.build(), shin: shin.build() };
}

/** One of the ten, as the others see it. */
export class FighterModel {
  readonly root = new THREE.Group();
  /** From the hips upwards. */
  private readonly trunk = new THREE.Group();
  /** Both arms with whatever they hold; it always points where the eyes look. */
  private readonly hold = new THREE.Group();
  private readonly legs = new THREE.Group();
  private readonly head: THREE.Mesh;
  private readonly inHands: THREE.Mesh;
  private readonly thighs: THREE.Mesh[] = [];
  private readonly shins: THREE.Mesh[] = [];
  private readonly skis: THREE.Mesh[] = [];
  private readonly shapes: Shapes;
  private readonly ski: THREE.BufferGeometry;
  private stride = 0;
  private legTurn = 0;
  private kick = 0;
  private busy = 0;
  private held = "";

  /** Without a look it is a robot. */
  constructor(team: Team, look: Look | null, coat: THREE.Material) {
    this.shapes = look ? personShapes(team, look) : robotShapes(team);
    const { body, head, arms, thigh, shin } = this.shapes;
    const mesh = (shape: THREE.BufferGeometry, parent: THREE.Object3D) => {
      const part = new THREE.Mesh(shape, coat);
      part.castShadow = true;
      parent.add(part);
      return part;
    };
    mesh(body, this.trunk);
    this.head = mesh(head, this.trunk);
    this.head.position.y = NECK;
    mesh(arms, this.hold);
    this.inHands = mesh(arms, this.hold);
    this.inHands.position.set(-0.1, -0.13, 0.36);
    this.hold.position.y = SHOULDER;
    this.trunk.add(this.hold);
    const plank = new Pile();
    plank.block([-0.055, 0.055], [-0.75, 1.15], () => -0.02, () => 0.012, teamColor(team), { top: teamColor(team), shade: 1 });
    plank.block([-0.055, 0.055], [1.15, 1.42], (_, z) => -0.02 + (z - 1.15) * 0.6, (_, z) => 0.012 + (z - 1.15) * 0.6, WHITE, { shade: 1 });
    this.ski = plank.build();
    for (const side of [1, -1]) {
      const upper = mesh(thigh, this.legs);
      upper.position.x = side * 0.105;
      const lower = mesh(shin, upper);
      lower.position.y = -THIGH;
      const board = mesh(this.ski, lower);
      board.position.y = -SHIN;
      board.visible = false;
      this.thighs.push(upper);
      this.shins.push(lower);
      this.skis.push(board);
    }
    this.root.add(this.trunk, this.legs);
  }

  take(what: InHands, skin: LauncherSkin): void {
    const key = `${what}/${skin}`;
    if (key === this.held) return;
    this.held = key;
    this.inHands.geometry = launcherShape(what, skin);
    this.inHands.scale.setScalar(what === "cannon" ? 0.8 : 1);
    this.inHands.position.y = what === "cannon" ? -0.32 : -0.13;
  }

  /** It has just shot. */
  recoil(strength = 1): void {
    this.kick = min(1.4, this.kick + strength);
  }

  /** Where the snow leaves the launcher, in the world. */
  muzzle(far: number, to: THREE.Vector3): THREE.Vector3 {
    this.inHands.updateWorldMatrix(true, false);
    return this.inHands.localToWorld(to.set(0, 0.045, far));
  }

  place(stand: Stand, dt: number, clock: number): void {
    const { x, y, z, turn, tilt, crouch, speedX, speedZ, stands, skis } = stand;
    const speed = hypot(speedX, speedZ);
    const isSkiing = skis !== "none";
    this.kick = max(0, this.kick - dt * 9);
    this.busy += ((stand.reloads || stand.works ? 1 : 0) - this.busy) * min(1, dt * 9);
    this.root.position.set(x, y, z);
    this.root.rotation.y = turn;
    for (const board of this.skis) board.visible = isSkiing;

    // The hips turn to where the feet go; backwards the feet simply walk the other way round.
    const pace = isSkiing ? 0 : min(1, speed / 5);
    let along = speed > 0.3 ? turnBetween(turn, atan2(speedX, speedZ)) : 0;
    const isBack = abs(along) > PI * 0.6;
    if (isBack) along = turnBetween(0, along + PI);
    this.legTurn += (max(-1, min(1, along)) * (isSkiing ? 0 : 1) - this.legTurn) * min(1, dt * 10);
    this.legs.rotation.y = this.legTurn;
    this.stride += speed * dt * 2.35 * (isBack ? -1 : 1);

    const kneel = max(crouch, stand.works ? 1 : 0, skis === "track" ? 1 : 0);
    const hips = (skis === "air" ? HIP + 0.06 : mix(HIP, 0.48, kneel)) - (stands || isSkiing ? 0 : 0.1) + abs(cos(this.stride)) * 0.03 * pace;
    // In the air the whole body lies forward over the boards.
    const lies = skis === "air" ? 0.72 : 0;
    this.legs.rotation.x = lies;
    this.legs.position.y = this.trunk.position.y = hips;
    // Whoever crouches sits back a little, so that the head stays where a snowball has to hit it.
    this.trunk.position.z = isSkiing ? 0 : -0.07 * crouch;
    const lean = skis === "air" ? 1.05 : skis === "track" ? 0.98 : mix(0.05, 0.2, crouch) + (stand.works ? 0.35 : 0) + (isBack ? -0.05 : 0.13) * pace;
    this.trunk.rotation.set(lean, this.legTurn * 0.25, 0);
    this.head.rotation.set(-lean * 0.8 - tilt * 0.75, -this.legTurn * 0.25, 0);
    const wiggle = sin(clock * 11) * 0.07 * this.busy;
    if (isSkiing) {
      // The arms lie along the body, as with everybody who wants to get far.
      this.hold.rotation.set(2.35 - lean * 0.4, 0, 0);
    } else {
      this.hold.rotation.set(-lean - tilt - this.kick * 0.09 + this.busy * 0.55 + wiggle, -this.legTurn * 0.25, this.busy * 0.25);
    }
    this.hold.position.z = -this.kick * 0.045;

    for (const [i, side] of [1, -1].entries()) {
      const phase = this.stride + (i ? PI : 0);
      const reach = min(0.4, speed * 0.085) * pace;
      let [ahead, up] = [sin(phase) * reach, max(0, cos(phase)) * 0.17 * pace];
      if (!stands && !isSkiing) [ahead, up] = [side * 0.12 + 0.06, 0.2 + side * 0.06];
      if (kneel > 0.05 && pace < 0.1 && !isSkiing) ahead += side * 0.16 * kneel;
      let leg = bent(ahead, hips - up);
      // The boot is one piece with the shin, so it is lifted as far as its toe or its heel would dig into the snow.
      if (!isSkiing) leg = bent(ahead, hips - up - max(sin(leg.shin - leg.thigh) * TOE, sin(leg.thigh - leg.shin) * HEEL));
      this.thighs[i].rotation.x = -leg.thigh;
      this.shins[i].rotation.x = leg.shin;
      // The boards lie on the track, and in the air they point up a little and open to a V.
      this.skis[i].rotation.set(leg.thigh - leg.shin - lies + (skis === "air" ? -0.42 : 0.46), skis === "air" ? side * 0.24 : 0, 0);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const shape of Object.values(this.shapes)) shape.dispose();
    this.ski.dispose();
  }
}

/** How high the head ends, for everything that floats above it. */
export const FIGURE_TOP = 1.95;
