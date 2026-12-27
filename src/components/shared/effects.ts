import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";
import { crystal, heart } from "@/components/theme/shapes";
import { themed } from "@/components/theme/theme";

const MAX_SPARKS = 320;
const FLOAT_SECONDS = 1.1;
const FONT = "ui-rounded, 'SF Pro Rounded', Nunito, system-ui, sans-serif";

/** Letters and the pills behind them in the other styles. What has a meaning, such as red and green, stays. */
const LETTERS = themed<Record<string, string>>(
  {},
  { "#1c1b19": "#5b1a3f", "rgba(28, 27, 25": "rgba(122, 28, 84", "rgba(184, 100, 67": "rgba(214, 24, 127", "#e0a32a": "#e0218a" },
  {
    "#1c1b19": "#f0e6d2",
    "rgba(255, 255, 255": "rgba(13, 30, 52",
    "rgba(28, 27, 25": "rgba(6, 14, 28",
    "rgba(184, 100, 67": "rgba(134, 98, 40",
    "#e0a32a": "#e8c983",
  }
);

function inked(css: string): string {
  const key = css.startsWith("rgba") ? css.slice(0, css.lastIndexOf(",")) : css;
  const other = LETTERS[key];
  return other ? other + css.slice(key.length) : css;
}

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  size: number;
  hue: THREE.Color;
}

/** Bits that fly off when something is hit, eaten or opened. */
export class Sparks {
  private readonly batch = new PartBatch(
    themed(() => new THREE.TetrahedronGeometry(0.13), () => heart(0.26, true), () => crystal(0.17, 0.34))(),
    new THREE.MeshBasicMaterial(),
    MAX_SPARKS,
    false
  );
  private sparks: Spark[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  /** `floorAt` tells how high the ground is, for a scene that is not flat. */
  constructor(
    scene: THREE.Scene,
    private readonly floorAt: (z: number) => number = () => 0
  ) {
    scene.add(this.batch.mesh);
  }

  burst(x: number, y: number, z: number, hue: THREE.Color, count: number, force = 3): void {
    for (let i = 0; i < count && this.sparks.length < MAX_SPARKS; i++) {
      const angle = Math.random() * Math.PI * 2;
      const push = force * (0.4 + Math.random() * 0.6);
      this.sparks.push({
        x,
        y,
        z,
        vx: Math.cos(angle) * push,
        vy: 1.5 + Math.random() * force,
        vz: Math.sin(angle) * push,
        life: 0.6 + Math.random() * 0.5,
        size: 0.7 + Math.random() * 0.9,
        hue,
      });
    }
  }

  draw(dt: number): void {
    this.batch.begin();
    this.sparks = this.sparks.filter((bit) => {
      bit.life -= dt;
      if (bit.life <= 0) return false;
      bit.vy -= 11 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.z += bit.vz * dt;
      const floor = this.floorAt(bit.z) + 0.06;
      if (bit.y < floor) {
        bit.y = floor;
        bit.vy = 0;
        bit.vx *= 0.9;
        bit.vz *= 0.9;
      }
      this.turn.setFromEuler(this.euler.set(bit.life * 9, bit.life * 7, 0));
      this.size.setScalar(bit.size * Math.min(1, bit.life * 3));
      this.batch.add(this.matrix.compose(this.place.set(bit.x, bit.y, bit.z), this.turn, this.size), bit.hue);
      return true;
    });
    this.batch.end();
  }

  dispose(): void {
    this.batch.dispose();
  }
}

interface FloatingText {
  text: string;
  x: number;
  y: number;
  z: number;
  life: number;
  good: boolean;
}

export interface ScreenPoint {
  x: number;
  y: number;
  /** Pixels per unit of the scene at this place. */
  scale: number;
  /** False for a place behind the eye, which cannot be seen. */
  ahead: boolean;
}

/** Numbers and words over the scene, drawn on a flat canvas on top of it so that they stay sharp. */
export class LabelLayer {
  width = 1;
  height = 1;
  private readonly context: CanvasRenderingContext2D;
  private readonly point = new THREE.Vector3();
  private texts: FloatingText[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera
  ) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D is not available");
    this.context = context;
  }

  resize(width: number, height: number, ratio: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  project(x: number, y: number, z: number): ScreenPoint {
    this.point.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    const ahead = this.point.z < -0.1;
    const depth = Math.max(0.1, -this.point.z);
    this.point.applyMatrix4(this.camera.projectionMatrix);
    return {
      x: ((this.point.x + 1) / 2) * this.width,
      y: ((1 - this.point.y) / 2) * this.height,
      scale: (this.height / 2 / depth) * this.camera.projectionMatrix.elements[5],
      ahead,
    };
  }

  begin(): void {
    this.context.clearRect(0, 0, this.width, this.height);
    this.context.textAlign = "center";
    this.context.textBaseline = "middle";
  }

  /**
   * Makes a text fit into a width: smaller letters first, down to `least`, and only then a shorter text.
   */
  fitted(text: string, width: number, size: number, least: number): { text: string; size: number } {
    const ctx = this.context;
    ctx.font = `700 ${size}px ${FONT}`;
    const wide = ctx.measureText(text).width + size * 0.8;
    const fitting = Math.max(least, Math.min(size, (size * width) / wide));
    ctx.font = `700 ${fitting}px ${FONT}`;
    const letters = [...text];
    const isTooWide = () => ctx.measureText(`${letters.join("")}…`).width + fitting * 0.8 > width;
    if (ctx.measureText(text).width + fitting * 0.8 <= width + 1) return { text, size: fitting };
    while (letters.length > 3 && isTooWide()) letters.pop();
    return { text: `${letters.join("").trimEnd()}…`, size: fitting };
  }

  /** Writes a text, on a pill when it gets a colour for one, and returns how wide it has become. */
  write(text: string, at: { x: number; y: number }, size: number, fill: string, pill: string | null): number {
    const ctx = this.context;
    ctx.font = `700 ${size}px ${FONT}`;
    const width = ctx.measureText(text).width + (pill ? size * 0.8 : 0);
    if (pill) {
      ctx.fillStyle = inked(pill);
      ctx.beginPath();
      ctx.roundRect(at.x - width / 2, at.y - size * 0.68, width, size * 1.36, size * 0.68);
      ctx.fill();
    }
    ctx.fillStyle = inked(fill);
    ctx.fillText(text, at.x, at.y + size * 0.04);
    return width;
  }

  /** How much life somebody has left. */
  lifeBar(at: { x: number; y: number }, width: number, share: number): void {
    const ctx = this.context;
    const height = Math.max(6, width * 0.13);
    const bar = (inset: number, part: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(at.x - width / 2 + inset, at.y - height / 2 + inset, Math.max(0, (width - inset * 2) * part), height - inset * 2, height / 2);
      ctx.fill();
    };
    bar(0, 1, "rgba(6, 14, 28, 0.85)");
    if (share > 0) bar(1.5, share, share > 0.5 ? "#3ecf8e" : share > 0.25 ? "#f0b32e" : "#ee5a4f");
  }

  /** An arrow that points somewhere; `turn` is 0 for up and grows clockwise. */
  arrow(at: { x: number; y: number }, turn: number, size: number, fill: string): void {
    const ctx = this.context;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.8, size * 0.15);
    ctx.lineTo(size * 0.32, size * 0.15);
    ctx.lineTo(size * 0.32, size * 0.8);
    ctx.lineTo(-size * 0.32, size * 0.8);
    ctx.lineTo(-size * 0.32, size * 0.15);
    ctx.lineTo(-size * 0.8, size * 0.15);
    ctx.closePath();
    ctx.lineWidth = size * 0.28;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }

  /** The stick under a finger: a ring where the finger came down, and a knob that follows it. */
  stick(middle: { x: number; y: number }, radius: number, right: number, up: number): void {
    const ctx = this.context;
    const disc = (x: number, y: number, size: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    };
    disc(middle.x, middle.y, radius, "rgba(255, 255, 255, 0.35)");
    disc(middle.x + right * radius, middle.y - up * radius, radius * 0.45, "rgba(255, 255, 255, 0.9)");
  }

  /** Bricks still missing for the next step, over a bar that fills up with every brick laid. */
  constructionTag(
    missing: number,
    share: number,
    at: { x: number; y: number },
    size: number,
    lively: boolean,
    clock: number
  ): void {
    const ctx = this.context;
    const y = at.y + (lively ? Math.sin(clock * 5 + at.x) * size * 0.12 : 0);
    ctx.font = `700 ${size}px ${FONT}`;
    const text = ctx.measureText(String(missing)).width;
    const brick = size * 1.05;
    const width = Math.max(size * 4.2, text + brick + size * 1.1);
    const start = at.x - width / 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(start, y - size * 0.75, width, size * 1.5, size * 0.75);
    ctx.clip();
    ctx.fillStyle = "rgba(70, 66, 60, 0.82)";
    ctx.fillRect(start, y - size, width, size * 2);
    ctx.fillStyle = themed("#5f8f6b", "#e0218a", "#1f9d94");
    ctx.fillRect(start, y - size, width * share, size * 2);
    ctx.restore();
    const left = at.x - (brick + size * 0.2 + text) / 2;
    ctx.fillStyle = "#e39a78";
    const row = size * 0.36;
    ctx.fillRect(left, y - row - 1, brick * 0.58, row);
    ctx.fillRect(left + brick * 0.64, y - row - 1, brick * 0.36, row);
    ctx.fillRect(left, y + 1, brick * 0.36, row);
    ctx.fillRect(left + brick * 0.42, y + 1, brick * 0.58, row);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(missing), left + brick + size * 0.2 + text / 2, y + size * 0.04);
  }

  /** A way from top to bottom with a light on it, for something that goes down. */
  gauge(top: { x: number; y: number }, long: number, share: number): void {
    const ctx = this.context;
    const pill = (x: number, y: number, wide: number, tall: number, fill: string) => {
      ctx.fillStyle = inked(fill);
      ctx.beginPath();
      ctx.roundRect(x - wide / 2, y, wide, tall, wide / 2);
      ctx.fill();
    };
    pill(top.x, top.y, 18, long, "rgba(255, 255, 255, 0.9)");
    pill(top.x, top.y + 5, 8, Math.max(8, (long - 10) * share), themed("#c15f3c", "#d6187f", "#2ec8bc"));
    const at = top.y + 5 + (long - 10) * share;
    pill(top.x, at - 13, 26, 26, "rgba(255, 255, 255, 1)");
    pill(top.x, at - 9, 18, 18, "#f0b32e");
  }

  /** Covers everything, a little or completely. */
  veil(tint: string, share: number): void {
    if (share <= 0) return;
    const ctx = this.context;
    ctx.globalAlpha = Math.min(1, share);
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.globalAlpha = 1;
  }

  /** A word that rises from a place in the scene and fades. */
  float(text: string, x: number, y: number, z: number, good: boolean): void {
    this.texts.push({ text, x, y, z, life: FLOAT_SECONDS, good });
  }

  drawFloats(dt: number): void {
    const ctx = this.context;
    this.texts = this.texts.filter((item) => {
      item.life -= dt;
      if (item.life <= 0) return false;
      const at = this.project(item.x, item.y + (FLOAT_SECONDS - item.life) * 1.6, item.z);
      ctx.globalAlpha = Math.min(1, item.life * 2.5);
      ctx.lineWidth = 5;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
      const size = Math.min(44, Math.max(20, at.scale * 0.8));
      ctx.font = `700 ${size}px ${FONT}`;
      ctx.strokeText(item.text, at.x, at.y + size * 0.04);
      this.write(item.text, at, size, item.good ? "#3f7a4d" : "#b0502f", null);
      ctx.globalAlpha = 1;
      return true;
    });
  }
}
