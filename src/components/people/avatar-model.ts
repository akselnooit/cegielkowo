import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted } from "@/components/shared/painted";
import type { Look } from "@/lib/avatar";
import type { Limb, Pose } from "@/lib/avatar-moves";

type Triple = [number, number, number];

/** The figure is two units tall in its own measure; in the world it is as tall as a door. */
export const SIZE = 0.58;
/** The body turns around this height in a somersault. */
const MIDDLE = 0.98;
const SHOULDER: Triple = [0.35, 1.2, 0];
const HIP: Triple = [0.16, 0.62, 0];
const HEAD = 1.62;

export const SKINS = [0xf8d9bc, 0xeebd90, 0xc88b5b, 0x8b5b3c, 0x8fcf83, 0xb9a5ea];
export const HAIR_COLORS = [0x3a2a21, 0x7b4b26, 0xd9a441, 0xf4e3a1, 0xc2502e, 0x6f62d2];
export const OUTFITS = [0xd9534a, 0x4f86b8, 0x5f9a6e, 0xf0b32e, 0xe88aa5, 0x9d7fd1, 0x3fa7a0, 0xf28c3a];

/** Under these hats there is no room for hair that stands up: a pirate, an astronaut. */
const FLAT_HAIR = new Set([9, 11]);

const DARK = 0x2a2624;
const WHITE = 0xffffff;
const GOLD = 0xf3bb35;
const PINK = 0xef8fa6;

interface Piece {
  shape: THREE.BufferGeometry;
  color: number;
  at: Triple;
  size?: Triple;
  turn?: Triple;
}

/** The few shapes every figure is made of. */
class AvatarKit {
  readonly ball = new THREE.SphereGeometry(1, 16, 12);
  /** The upper half of a ball, a little more than half so that it closes behind the ears. */
  readonly cap = new THREE.SphereGeometry(1, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.54);
  readonly tube = new THREE.CylinderGeometry(1, 1, 1, 12);
  readonly cone = new THREE.ConeGeometry(1, 1, 12);
  readonly smile = new THREE.TorusGeometry(1, 0.16, 6, 12, Math.PI);

  dispose(): void {
    for (const shape of [this.ball, this.cap, this.tube, this.cone, this.smile]) shape.dispose();
  }
}

function joined(pieces: readonly Piece[]): THREE.BufferGeometry {
  const shapes = pieces.map(({ shape, color, at, size = [1, 1, 1], turn = [0, 0, 0] }) => {
    const place = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...size)
    );
    return painted(shape.clone().applyMatrix4(place), new THREE.Color(color));
  });
  const whole = mergeGeometries(shapes);
  for (const shape of shapes) shape.dispose();
  return whole;
}

function hairPieces({ ball, cap, cone }: AvatarKit, style: number, color: number): Piece[] {
  const top: Piece = { shape: cap, color, at: [0, 0.02, -0.03], size: [0.46, 0.45, 0.45], turn: [-0.3, 0, 0] };
  if (style === 0) return [top];
  if (style === 1) return [top, { shape: ball, color, at: [0, -0.2, -0.2], size: [0.42, 0.46, 0.26] }];
  if (style === 2) {
    return [
      top,
      ...[-1, 1].flatMap((side): Piece[] => [
        { shape: ball, color: PINK, at: [side * 0.44, 0.06, -0.08], size: [0.08, 0.08, 0.08] },
        { shape: ball, color, at: [side * 0.57, -0.1, -0.08], size: [0.15, 0.24, 0.15], turn: [0, 0, side * 0.35] },
      ]),
    ];
  }
  if (style === 3) {
    const curls = Array.from({ length: 13 }, (_, i): Piece => {
      const ring = i < 8 ? 0.37 : 0.2;
      const angle = i * (i < 8 ? Math.PI / 4 : (Math.PI * 2) / 5);
      const at: Triple = [Math.sin(angle) * ring, i < 8 ? 0.22 : 0.4, Math.cos(angle) * ring - 0.06];
      return { shape: ball, color, at, size: [0.16, 0.16, 0.16] };
    });
    return [top, ...curls];
  }
  return [
    top,
    ...[-0.24, 0, 0.24].map((x): Piece => ({ shape: cone, color, at: [x, 0.47, 0], size: [0.13, 0.32, 0.13], turn: [0.1, 0, -x * 1.6] })),
  ];
}

function hatPieces({ ball, cap, tube, cone }: AvatarKit, hat: number): Piece[] {
  const both = (piece: (side: number) => Piece) => [-1, 1].map(piece);
  switch (hat) {
    case 1: // the helmet of a builder
      return [
        { shape: cap, color: GOLD, at: [0, 0.14, -0.02], size: [0.5, 0.42, 0.5] },
        { shape: tube, color: GOLD, at: [0, 0.13, 0.1], size: [0.52, 0.05, 0.6] },
        { shape: ball, color: GOLD, at: [0, 0.36, -0.02], size: [0.09, 0.24, 0.48] },
      ];
    case 2: // a crown
      return [
        { shape: tube, color: GOLD, at: [0, 0.38, 0], size: [0.34, 0.16, 0.34] },
        ...Array.from({ length: 6 }, (_, i): Piece => {
          const angle = (i * Math.PI) / 3;
          return { shape: cone, color: GOLD, at: [Math.sin(angle) * 0.29, 0.54, Math.cos(angle) * 0.29], size: [0.09, 0.2, 0.09] };
        }),
        { shape: ball, color: 0xd9534a, at: [0, 0.4, 0.34], size: [0.06, 0.06, 0.03] },
      ];
    case 3: // the hat of a wizard
      return [
        { shape: tube, color: 0x4a5fb0, at: [0, 0.26, 0], size: [0.6, 0.05, 0.6] },
        { shape: cone, color: 0x4a5fb0, at: [0, 0.68, -0.02], size: [0.36, 0.85, 0.36], turn: [-0.08, 0, 0] },
        { shape: ball, color: GOLD, at: [0, 0.56, 0.24], size: [0.08, 0.08, 0.03] },
        { shape: ball, color: GOLD, at: [0.1, 0.82, 0.12], size: [0.05, 0.05, 0.03] },
      ];
    case 4: // a cap
      return [
        { shape: cap, color: 0xd9534a, at: [0, 0.1, -0.02], size: [0.48, 0.42, 0.48] },
        { shape: ball, color: 0xb63f38, at: [0, 0.12, 0.5], size: [0.3, 0.04, 0.24] },
        { shape: ball, color: WHITE, at: [0, 0.52, -0.02], size: [0.05, 0.04, 0.05] },
      ];
    case 5: // a bow
      return [
        ...both((side) => ({ shape: cone, color: PINK, at: [side * 0.18, 0.46, 0.12], size: [0.16, 0.26, 0.09], turn: [0, 0, side * 1.45] })),
        { shape: ball, color: 0xd9607e, at: [0, 0.46, 0.14], size: [0.08, 0.08, 0.08] },
      ];
    case 6: // the ears of a cat
      return [-1, 1].flatMap((side): Piece[] => [
        { shape: cone, color: DARK, at: [side * 0.25, 0.46, 0], size: [0.16, 0.3, 0.09], turn: [0, 0, -side * 0.25] },
        { shape: cone, color: PINK, at: [side * 0.25, 0.44, 0.06], size: [0.09, 0.2, 0.05], turn: [0, 0, -side * 0.25] },
      ]);
    case 7: // the horns of the creatures
      return both((side) => ({ shape: cone, color: 0xf3e3c0, at: [side * 0.24, 0.47, 0], size: [0.1, 0.3, 0.1], turn: [0, 0, -side * 0.35] }));
    case 8: // the hat of a cook
      return [
        { shape: tube, color: WHITE, at: [0, 0.42, -0.02], size: [0.36, 0.26, 0.36] },
        ...Array.from({ length: 6 }, (_, i): Piece => {
          const angle = (i * Math.PI) / 3;
          return { shape: ball, color: WHITE, at: [Math.sin(angle) * 0.22, 0.66, Math.cos(angle) * 0.22 - 0.02], size: [0.2, 0.19, 0.2] };
        }),
        { shape: ball, color: WHITE, at: [0, 0.76, -0.02], size: [0.24, 0.17, 0.24] },
      ];
    case 9: // the hat of a pirate
      return [
        { shape: cap, color: DARK, at: [0, 0.18, -0.04], size: [0.44, 0.46, 0.44] },
        { shape: ball, color: DARK, at: [0, 0.36, 0.26], size: [0.6, 0.28, 0.1], turn: [-0.2, 0, 0] },
        { shape: ball, color: DARK, at: [0, 0.3, -0.36], size: [0.5, 0.22, 0.09], turn: [0.25, 0, 0] },
        { shape: ball, color: WHITE, at: [0, 0.4, 0.36], size: [0.1, 0.09, 0.04] },
        ...both((side) => ({ shape: tube, color: WHITE, at: [0, 0.29, 0.37], size: [0.022, 0.3, 0.022], turn: [0, 0, side * 1.1] })),
        { shape: ball, color: 0xd9534a, at: [-0.42, 0.52, 0.12], size: [0.08, 0.26, 0.05], turn: [0, 0, 0.6] },
      ];
    case 10: // a wreath of flowers
      return Array.from({ length: 11 }, (_, i): Piece[] => {
        const angle = (i * Math.PI * 2) / 11;
        const at: Triple = [Math.sin(angle) * 0.41, 0.27 - Math.cos(angle) * 0.05, Math.cos(angle) * 0.4 - 0.02];
        const petals = [PINK, GOLD, WHITE, 0x9d7fd1][i % 4];
        return [
          { shape: ball, color: 0x5f9a6e, at: [at[0] * 0.96, at[1] - 0.04, at[2] * 0.96], size: [0.13, 0.05, 0.13] },
          { shape: ball, color: petals, at, size: [0.1, 0.09, 0.1] },
          { shape: ball, color: petals === GOLD ? WHITE : GOLD, at: [at[0] * 1.17, at[1] + 0.03, at[2] * 1.17], size: [0.04, 0.04, 0.04] },
        ];
      }).flat();
    case 11: // the helmet of an astronaut, open at the front
      return [
        { shape: cap, color: WHITE, at: [0, 0.02, -0.12], size: [0.58, 0.58, 0.56], turn: [-0.42, 0, 0] },
        { shape: ball, color: WHITE, at: [0, -0.12, -0.24], size: [0.56, 0.5, 0.42] },
        ...both((side) => ({ shape: tube, color: 0x4f86b8, at: [side * 0.54, 0, -0.06], size: [0.17, 0.12, 0.17], turn: [0, 0, Math.PI / 2] })),
        { shape: tube, color: 0x8d9aa3, at: [0.4, 0.62, -0.2], size: [0.02, 0.34, 0.02], turn: [0, 0, -0.3] },
        { shape: ball, color: 0xd9534a, at: [0.46, 0.8, -0.2], size: [0.06, 0.06, 0.06] },
      ];
    case 12: // the horn and the ears of a unicorn
      return [
        { shape: cone, color: GOLD, at: [0, 0.62, 0.2], size: [0.1, 0.5, 0.1], turn: [0.3, 0, 0] },
        { shape: ball, color: WHITE, at: [0, 0.44, 0.13], size: [0.15, 0.08, 0.13] },
        ...both((side) => ({ shape: cone, color: WHITE, at: [side * 0.27, 0.46, 0], size: [0.11, 0.27, 0.07], turn: [0, 0, -side * 0.25] })),
        ...[0x9d7fd1, 0x6db7d6, PINK].map((color, i): Piece => ({
          shape: ball,
          color,
          at: [0, 0.4 - i * 0.22, -0.3 - i * 0.09],
          size: [0.15, 0.2, 0.17],
        })),
      ];
    default:
      return [];
  }
}

/** The figure of a player: a body, a head, two arms and two legs that move on their own. */
export class AvatarModel {
  readonly root = new THREE.Group();
  private readonly middle = new THREE.Group();
  /** Left and right. */
  private readonly arms: THREE.Mesh[];
  private readonly legs: THREE.Mesh[];
  private readonly shapes: THREE.BufferGeometry[] = [];

  constructor(look: Look, coat: THREE.Material) {
    const kit = new AvatarKit();
    const { ball, tube, smile } = kit;
    const skin = SKINS[look.skin];
    const outfit = OUTFITS[look.outfit];
    const trousers = new THREE.Color(outfit).lerp(new THREE.Color(0x26324a), 0.62).getHex();
    const down = -MIDDLE;

    this.add(this.middle, [
      { shape: ball, color: outfit, at: [0, 0.98 + down, 0], size: [0.34, 0.4, 0.26] },
      { shape: ball, color: trousers, at: [0, 0.7 + down, 0], size: [0.31, 0.2, 0.25] },
      { shape: ball, color: WHITE, at: [0, 1.08 + down, 0.245], size: [0.045, 0.045, 0.03] },
      { shape: ball, color: WHITE, at: [0, 0.94 + down, 0.262], size: [0.045, 0.045, 0.03] },
    ]);
    const head = this.add(this.middle, [
      { shape: ball, color: skin, at: [0, 0, 0], size: [0.43, 0.41, 0.4] },
      ...[-1, 1].flatMap((side): Piece[] => [
        { shape: ball, color: DARK, at: [side * 0.15, 0.03, 0.37], size: [0.055, 0.075, 0.035] },
        { shape: ball, color: WHITE, at: [side * 0.15 + 0.018, 0.06, 0.4], size: [0.018, 0.022, 0.012] },
        { shape: ball, color: PINK, at: [side * 0.26, -0.09, 0.31], size: [0.065, 0.04, 0.03] },
        { shape: ball, color: skin, at: [side * 0.42, 0, 0], size: [0.07, 0.09, 0.06] },
      ]),
      { shape: smile, color: DARK, at: [0, -0.1, 0.385], size: [0.085, 0.07, 0.07], turn: [0, 0, Math.PI] },
      ...hairPieces(kit, FLAT_HAIR.has(look.hat) && look.hair > 2 ? 0 : look.hair, HAIR_COLORS[look.hairColor]),
      ...hatPieces(kit, look.hat),
    ]);
    head.position.y = HEAD + down;

    const limb = (side: number, [x, y, z]: Triple, pieces: Piece[]) => {
      const mesh = this.add(this.middle, pieces);
      mesh.position.set(side * x, y + down, z);
      return mesh;
    };
    // Whoever looks along +z has the left hand on the side of +x.
    this.arms = [1, -1].map((side) =>
      limb(side, SHOULDER, [
        { shape: ball, color: outfit, at: [0, -0.02, 0], size: [0.125, 0.125, 0.125] },
        { shape: tube, color: outfit, at: [0, -0.2, 0], size: [0.095, 0.36, 0.095] },
        { shape: ball, color: skin, at: [0, -0.44, 0], size: [0.12, 0.12, 0.12] },
      ])
    );
    this.legs = [1, -1].map((side) =>
      limb(side, HIP, [
        { shape: tube, color: trousers, at: [0, -0.24, 0], size: [0.12, 0.5, 0.12] },
        { shape: ball, color: DARK, at: [0, -0.52, 0.05], size: [0.15, 0.1, 0.22] },
      ])
    );
    for (const part of [...this.middle.children] as THREE.Mesh[]) {
      part.material = coat;
      part.castShadow = true;
    }
    this.middle.position.y = MIDDLE;
    this.root.add(this.middle);
    this.root.scale.setScalar(SIZE);
    kit.dispose();
  }

  private add(parent: THREE.Object3D, pieces: Piece[]): THREE.Mesh {
    const shape = joined(pieces);
    this.shapes.push(shape);
    const mesh = new THREE.Mesh(shape);
    parent.add(mesh);
    return mesh;
  }

  /** Stands the figure at a place in a pose. `size` makes it bigger, so that it can be found on the map. */
  place(x: number, z: number, heading: number, pose: Pose, size = 1): void {
    this.root.position.set(x, 0, z);
    this.root.rotation.y = heading + pose.spin;
    this.root.scale.setScalar(SIZE * size);
    this.middle.position.y = MIDDLE + pose.lift;
    this.middle.rotation.set(pose.roll, 0, pose.lean);
    const bend = (mesh: THREE.Mesh, { front, side }: Limb, outward: number) => mesh.rotation.set(-front, 0, side * outward);
    bend(this.arms[0], pose.arms[0], 1);
    bend(this.arms[1], pose.arms[1], -1);
    bend(this.legs[0], pose.legs[0], 1);
    bend(this.legs[1], pose.legs[1], -1);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const shape of this.shapes) shape.dispose();
  }
}

/** How high the head of a figure ends in the world, for everything that floats above it. */
export const HEAD_TOP = 2.15 * SIZE;
