import * as THREE from "three";

type Pair = readonly [from: number, to: number];
type Point = readonly [x: number, y: number, z: number];

interface Look {
  /** Another colour for the top, for example snow on a roof. */
  top?: THREE.Color;
  /** How dark the lower edge is; it makes things stand on the ground instead of floating. */
  shade?: number;
}

const SHADE = 0.8;

/**
 * Many boxes, pillars and balls in one shape with colours of its own, so that a whole ski jump costs a
 * handful of draw calls. Everything is put down at the place and in the turn that was set last.
 */
export class Pile {
  private readonly places: number[] = [];
  private readonly sides: number[] = [];
  private readonly colors: number[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Matrix3();
  private readonly point = new THREE.Vector3();
  private readonly side = new THREE.Vector3();

  /** From now on everything is put down there. */
  at(x = 0, y = 0, z = 0, turnY = 0, size = 1, turnX = 0, turnZ = 0): this {
    this.matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(turnX, turnY, turnZ, "YXZ")), new THREE.Vector3(size, size, size));
    this.turn.getNormalMatrix(this.matrix);
    return this;
  }

  get faces(): number {
    return this.places.length / 9;
  }

  private corner([x, y, z]: Point, [sx, sy, sz]: Point, color: THREE.Color, light: number): void {
    this.point.set(x, y, z).applyMatrix4(this.matrix);
    this.side.set(sx, sy, sz).applyMatrix3(this.turn).normalize();
    this.places.push(this.point.x, this.point.y, this.point.z);
    this.sides.push(this.side.x, this.side.y, this.side.z);
    this.colors.push(color.r * light, color.g * light, color.b * light);
  }

  /** Three corners, against the clock when seen from the front. */
  face(a: Point, b: Point, c: Point, color: THREE.Color, lights: readonly [number, number, number] = [1, 1, 1]): void {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const side: Point = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    this.corner(a, side, color, lights[0]);
    this.corner(b, side, color, lights[1]);
    this.corner(c, side, color, lights[2]);
  }

  /** Four corners in one plane, against the clock when seen from the front. `low` is the light of the first two. */
  quad(a: Point, b: Point, c: Point, d: Point, color: THREE.Color, low = 1): void {
    this.face(a, b, c, color, [low, low, 1]);
    this.face(a, c, d, color, [low, 1, 1]);
  }

  /** A box whose top and bottom may rise to the right and to the front. */
  block([left, right]: Pair, [back, front]: Pair, low: (x: number, z: number) => number, high: (x: number, z: number) => number, color: THREE.Color, { top = color, shade = SHADE }: Look = {}): void {
    const [a, b, c, d] = [[left, back], [right, back], [right, front], [left, front]] as const;
    const up = ([x, z]: readonly [number, number]): Point => [x, high(x, z), z];
    const down = ([x, z]: readonly [number, number]): Point => [x, low(x, z), z];
    this.quad(up(d), up(c), up(b), up(a), top);
    this.quad(down(a), down(b), down(c), down(d), color, shade);
    this.quad(down(d), down(c), up(c), up(d), color, shade);
    this.quad(down(b), down(a), up(a), up(b), color, shade);
    this.quad(down(c), down(b), up(b), up(c), color, shade);
    this.quad(down(a), down(d), up(d), up(a), color, shade);
  }

  box(x: Pair, y: Pair, z: Pair, color: THREE.Color, look?: Look): void {
    this.block(x, z, () => y[0], () => y[1], color, look);
  }

  /** An upright pillar, or a cone when it gets thinner towards the top. */
  pillar(x: number, z: number, [low, high]: Pair, [wide, narrow]: Pair, color: THREE.Color, { top = color, shade = SHADE, sides = 10 }: Look & { sides?: number } = {}): void {
    const ring = (radius: number, y: number, i: number): Point => {
      const angle = (i / sides) * Math.PI * 2;
      return [x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius];
    };
    for (let i = 0; i < sides; i++) {
      const [a, b, c, d] = [ring(wide, low, i), ring(wide, low, i + 1), ring(narrow, high, i + 1), ring(narrow, high, i)];
      if (narrow > 0.001) this.quad(a, b, c, d, color, shade);
      else this.face(a, b, [x, high, z], color, [shade, shade, 1]);
      if (narrow > 0.001) this.face([x, high, z], d, c, top);
    }
  }

  /** Turned around the upright axis, with soft sides: pairs of radius and height from the bottom to the top. */
  turned(x: number, z: number, profile: readonly Pair[], color: THREE.Color, { shade = SHADE, sides = 14 }: { shade?: number; sides?: number } = {}): void {
    const [low, high] = [profile[0][1], profile[profile.length - 1][1]];
    const light = (y: number) => shade + (1 - shade) * Math.min(1, (y - low) / Math.max(0.01, (high - low) * 0.6));
    for (let ring = 1; ring < profile.length; ring++) {
      const [[wide, bottom], [narrow, top]] = [profile[ring - 1], profile[ring]];
      const long = Math.hypot(top - bottom, wide - narrow) || 1;
      const [out, up] = [(top - bottom) / long, (wide - narrow) / long];
      for (let i = 0; i < sides; i++) {
        const [from, to] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
        const at = (angle: number, radius: number, y: number): Point => [x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius];
        const side = (angle: number): Point => [Math.sin(angle) * out, up, Math.cos(angle) * out];
        const corners: [Point, Point, number][] = [
          [at(from, wide, bottom), side(from), light(bottom)],
          [at(to, wide, bottom), side(to), light(bottom)],
          [at(to, narrow, top), side(to), light(top)],
          [at(from, narrow, top), side(from), light(top)],
        ];
        for (const i of narrow > 0.001 ? (wide > 0.001 ? [0, 1, 2, 0, 2, 3] : [0, 2, 3]) : [0, 1, 2]) this.corner(corners[i][0], corners[i][1], color, corners[i][2]);
      }
    }
  }

  /** A ball, or an egg when the three sizes differ. */
  ball(x: number, y: number, z: number, [rx, ry, rz]: Point, color: THREE.Color, rings = 7, sides = 10): void {
    const at = (ring: number, i: number): [Point, Point] => {
      const [up, around] = [(ring / rings) * Math.PI, (i / sides) * Math.PI * 2];
      const [sx, sy, sz] = [Math.sin(up) * Math.sin(around), -Math.cos(up), Math.sin(up) * Math.cos(around)];
      return [[x + sx * rx, y + sy * ry, z + sz * rz], [sx / rx, sy / ry, sz / rz]];
    };
    for (let ring = 0; ring < rings; ring++) {
      for (let i = 0; i < sides; i++) {
        const corners = [at(ring, i), at(ring, i + 1), at(ring + 1, i + 1), at(ring + 1, i)];
        const order = ring === 0 ? [0, 2, 3] : ring === rings - 1 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3];
        for (const corner of order) this.corner(corners[corner][0], corners[corner][1], color, 1);
      }
    }
  }

  /** Something long and round that lies between two places: a rope, a log, a bar. */
  bar(from: Point, to: Point, radius: number, color: THREE.Color, sides = 6): void {
    const way = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const long = way.length();
    if (long < 1e-6) return;
    way.divideScalar(long);
    const across = new THREE.Vector3(Math.abs(way.y) > 0.9 ? 1 : 0, Math.abs(way.y) > 0.9 ? 0 : 1, 0).cross(way).normalize();
    const other = new THREE.Vector3().crossVectors(way, across);
    const around = (i: number): Point => {
      const angle = (i / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      return [across.x * c + other.x * s, across.y * c + other.y * s, across.z * c + other.z * s];
    };
    const moved = ([x, y, z]: Point, [dx, dy, dz]: Point): Point => [x + dx, y + dy, z + dz];
    for (let i = 0; i < sides; i++) {
      const [a, b] = [around(i), around(i + 1)];
      this.quad(moved(from, a), moved(from, b), moved(to, b), moved(to, a), color);
      this.face(to, moved(to, a), moved(to, b), color);
      this.face(from, moved(from, b), moved(from, a), color);
    }
  }

  /** The finished shape. The pile can go on growing afterwards, but this shape does not change any more. */
  build(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(this.places, 3));
    shape.setAttribute("normal", new THREE.Float32BufferAttribute(this.sides, 3));
    shape.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    return shape;
  }
}
