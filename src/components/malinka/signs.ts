import * as THREE from "three";

type Point = readonly [x: number, y: number, z: number];

export interface SignPlan {
  text: string;
  paint: string;
  letters: string;
  /** How wide it is for its height. */
  shape: number;
  /** Stripes, rings or nothing behind the letters. */
  motif?: "rings" | "stripes" | "peaks";
}

const WIDE = 1024;
const TALL = 2048;
const ROW = 128;

/** All signs of the hill on one picture, so that they are drawn together. */
export class Signs {
  private readonly canvas: HTMLCanvasElement;
  private readonly pen: CanvasRenderingContext2D;
  private readonly known = new Map<string, { u: number; v: number; wide: number; tall: number }>();
  private readonly free = { x: 0, y: 0, tall: 0 };
  private readonly places: number[] = [];
  private readonly sides: number[] = [];
  private readonly pictures: number[] = [];

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = WIDE;
    this.canvas.height = TALL;
    const pen = this.canvas.getContext("2d");
    if (!pen) throw new Error("Canvas 2D is not available");
    this.pen = pen;
  }

  /** Paints a sign, or finds the one that looks the same. */
  private find(plan: SignPlan): { u: number; v: number; wide: number; tall: number } {
    const key = JSON.stringify(plan);
    const known = this.known.get(key);
    if (known) return known;
    const tall = plan.shape < 1.6 ? ROW * 1.7 : ROW * 0.8;
    const wide = Math.min(WIDE, tall * plan.shape);
    if (this.free.x + wide > WIDE) Object.assign(this.free, { x: 0, y: this.free.y + this.free.tall, tall: 0 });
    const { x, y } = this.free;
    if (y + tall > TALL) throw new Error("There is no room for another sign");
    this.free.x += wide;
    this.free.tall = Math.max(this.free.tall, tall);
    this.draw(plan, x, y, wide, tall);
    // A little inside of the edge, so that no neighbour shines through.
    const place = { u: (x + 1) / WIDE, v: 1 - (y + tall - 1) / TALL, wide: (wide - 2) / WIDE, tall: (tall - 2) / TALL };
    this.known.set(key, place);
    return place;
  }

  private draw({ text, paint, letters, motif }: SignPlan, x: number, y: number, wide: number, tall: number): void {
    const { pen } = this;
    pen.save();
    pen.beginPath();
    pen.rect(x, y, wide, tall);
    pen.clip();
    pen.fillStyle = paint;
    pen.fillRect(x, y, wide, tall);
    pen.globalAlpha = 0.18;
    pen.fillStyle = pen.strokeStyle = letters;
    if (motif === "rings") {
      pen.lineWidth = tall * 0.07;
      for (const radius of [0.46, 0.3, 0.14]) {
        pen.beginPath();
        pen.arc(x + wide / 2, y + tall / 2, tall * radius, 0, Math.PI * 2);
        pen.stroke();
      }
    } else if (motif === "stripes") {
      for (let i = -2; i < 9; i += 2) {
        pen.beginPath();
        pen.moveTo(x + (i * wide) / 6, y + tall);
        pen.lineTo(x + ((i + 1) * wide) / 6, y + tall);
        pen.lineTo(x + ((i + 3) * wide) / 6, y);
        pen.lineTo(x + ((i + 2) * wide) / 6, y);
        pen.fill();
      }
    } else if (motif === "peaks") {
      pen.beginPath();
      pen.moveTo(x, y + tall);
      for (const [px, py] of [[0.2, 0.3], [0.38, 0.62], [0.62, 0.12], [0.82, 0.55], [1, 0.34], [1, 1]]) pen.lineTo(x + px * wide, y + py * tall);
      pen.fill();
    }
    pen.globalAlpha = 1;
    pen.fillStyle = letters;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    let size = tall * 0.56;
    pen.font = `800 ${size}px system-ui, sans-serif`;
    size = Math.min(size, (size * wide * 0.86) / Math.max(1, pen.measureText(text).width));
    pen.font = `800 ${size}px system-ui, sans-serif`;
    pen.fillText(text, x + wide / 2, y + tall / 2 + size * 0.05);
    pen.restore();
  }

  /** Hangs a sign up: its lower left, lower right, upper right and upper left corner, as one sees it from the front. */
  hang(plan: SignPlan, a: Point, b: Point, c: Point, d: Point): void {
    const { u, v, wide, tall } = this.find(plan);
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const side = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const long = Math.hypot(...side) || 1;
    const corner = ([x, y, z]: Point, right: number, up: number) => {
      this.places.push(x, y, z);
      this.sides.push(side[0] / long, side[1] / long, side[2] / long);
      this.pictures.push(u + wide * right, v + tall * up);
    };
    corner(a, 0, 0);
    corner(b, 1, 0);
    corner(c, 1, 1);
    corner(a, 0, 0);
    corner(c, 1, 1);
    corner(d, 0, 1);
  }

  /** One that hangs upright at a wall: its middle, its size and the way it looks. */
  upright(plan: SignPlan, x: number, y: number, z: number, wide: number, tall: number, looks: "north" | "south" | "east" | "west"): void {
    // Whoever looks at a sign that faces south sees east on the right.
    const [rx, rz] = { south: [1, 0], north: [-1, 0], east: [0, -1], west: [0, 1] }[looks];
    const [dx, dz] = [(rx * wide) / 2, (rz * wide) / 2];
    this.hang(plan, [x - dx, y - tall / 2, z - dz], [x + dx, y - tall / 2, z + dz], [x + dx, y + tall / 2, z + dz], [x - dx, y + tall / 2, z - dz]);
  }

  build(): { shape: THREE.BufferGeometry; texture: THREE.CanvasTexture } {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(this.places, 3));
    shape.setAttribute("normal", new THREE.Float32BufferAttribute(this.sides, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(this.pictures, 2));
    const texture = new THREE.CanvasTexture(this.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { shape, texture };
  }
}
