import type * as THREE from "three";
import { TEAM_CSS } from "@/components/malinka/hill-paints";
import { LabelLayer } from "@/components/shared/effects";
import type { Spot } from "@/lib/cave-grid";
import type { Team } from "@/lib/malinka-match";

const FONT = "ui-rounded, 'SF Pro Rounded', Nunito, system-ui, sans-serif";
const { PI, sin, cos, min, max, abs, tan } = Math;

/** The sign for a robot: a square head with an antenna. */
export function robotSign(pen: CanvasRenderingContext2D, x: number, y: number, size: number, paint: string, hole: string): void {
  const s = size / 2;
  pen.fillStyle = pen.strokeStyle = paint;
  pen.lineWidth = size * 0.12;
  pen.beginPath();
  pen.moveTo(x, y - s * 0.45);
  pen.lineTo(x, y - s * 0.85);
  pen.stroke();
  pen.beginPath();
  pen.arc(x, y - s * 0.92, size * 0.1, 0, PI * 2);
  pen.fill();
  pen.beginPath();
  pen.roundRect(x - s * 0.82, y - s * 0.48, s * 1.64, s * 1.32, size * 0.14);
  pen.fill();
  pen.fillStyle = hole;
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.arc(x + side * s * 0.36, y + s * 0.02, size * 0.1, 0, PI * 2);
    pen.fill();
  }
  pen.fillRect(x - s * 0.36, y + s * 0.4, s * 0.72, size * 0.08);
}

/** The sign for a person: a round head and shoulders. */
export function personSign(pen: CanvasRenderingContext2D, x: number, y: number, size: number, paint: string): void {
  const s = size / 2;
  pen.fillStyle = paint;
  pen.beginPath();
  pen.arc(x, y - s * 0.38, s * 0.5, 0, PI * 2);
  pen.fill();
  pen.beginPath();
  pen.arc(x, y + s * 0.92, s * 0.86, PI, 0);
  pen.closePath();
  pen.fill();
}

interface Mark {
  text: string;
  at: Spot;
  paint: string;
  /** Always there at the edge of the screen, also when the place is behind one. */
  stays: boolean;
  /** Metres are shown below it. */
  far: number | null;
}

/** Everything that is written and drawn over the picture of the hill. */
export class HillLabels {
  readonly layer: LabelLayer;
  private readonly pen: CanvasRenderingContext2D;
  private struck: { age: number; isHead: boolean; isOut: boolean } | null = null;
  private hurts: { from: Spot; age: number }[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera
  ) {
    this.layer = new LabelLayer(canvas, camera);
    this.pen = canvas.getContext("2d")!;
  }

  get width(): number {
    return this.layer.width;
  }

  get height(): number {
    return this.layer.height;
  }

  /** Pixels for so many degrees around the middle of the picture. */
  private pixels(degrees: number): number {
    return (tan((degrees * PI) / 180) / tan((this.camera.fov * PI) / 360)) * (this.height / 2);
  }

  /** The own shot has hit somebody. */
  strike(isHead: boolean, isOut: boolean): void {
    this.struck = { age: 0, isHead, isOut: isOut || (this.struck !== null && this.struck.age < 0.1 && this.struck.isOut) };
  }

  hurt(from: Spot): void {
    this.hurts = [...this.hurts.slice(-4), { from, age: 0 }];
  }

  // Over the figures ------------------------------------------------------------------------------------------

  /** The name over a head, with a sign that says whether it belongs to a robot or to a person. */
  name(at: Spot, text: string, team: Team, isRobot: boolean, isClose: boolean): void {
    const spot = this.layer.project(at.x, at.y, at.z);
    if (!spot.ahead || spot.x < -80 || spot.x > this.width + 80 || spot.y < -30 || spot.y > this.height + 30) return;
    const { pen } = this;
    const size = isClose ? min(15, max(11, spot.scale * 0.2)) : 10;
    pen.font = `700 ${size}px ${FONT}`;
    const sign = size * 1.25;
    const letters = isClose ? pen.measureText(text).width + size * 0.4 : 0;
    const wide = sign + letters + size * 0.9;
    const y = spot.y - size;
    pen.globalAlpha = isClose ? 0.95 : 0.75;
    pen.fillStyle = TEAM_CSS[team];
    pen.beginPath();
    pen.roundRect(spot.x - wide / 2, y - size * 0.85, wide, size * 1.7, size * 0.85);
    pen.fill();
    const signX = spot.x - wide / 2 + size * 0.45 + sign / 2;
    if (isRobot) robotSign(pen, signX, y + size * 0.05, sign, "#ffffff", TEAM_CSS[team]);
    else personSign(pen, signX, y, sign, "#ffffff");
    if (isClose) {
      pen.fillStyle = "#ffffff";
      pen.textAlign = "left";
      pen.textBaseline = "middle";
      pen.fillText(text, signX + sign / 2 + size * 0.3, y + size * 0.06);
      pen.textAlign = "center";
    }
    pen.globalAlpha = 1;
  }

  /** A sign in the world, for the sites, the cannon and what friends point at. */
  mark({ text, at, paint, stays, far }: Mark): void {
    const { pen, width, height } = this;
    const spot = this.layer.project(at.x, at.y, at.z);
    let [x, y] = [spot.x, spot.y];
    const edge = 26;
    const isInside = spot.ahead && x > edge && x < width - edge && y > 96 && y < height - 40;
    if (!isInside) {
      if (!stays) return;
      if (!spot.ahead) [x, y] = [width - x, height - y];
      const [dx, dy] = [x - width / 2, y - height / 2];
      const share = min((width / 2 - edge) / max(1, abs(dx)), (height / 2 - 110) / max(1, abs(dy)));
      [x, y] = [width / 2 + dx * share, height / 2 + dy * share];
    }
    const size = isInside ? 13 : 11;
    pen.globalAlpha = isInside ? 0.85 : 0.6;
    pen.fillStyle = paint;
    pen.beginPath();
    pen.arc(x, y, size, 0, PI * 2);
    pen.fill();
    pen.lineWidth = 2;
    pen.strokeStyle = "rgba(255, 255, 255, 0.95)";
    pen.stroke();
    pen.fillStyle = "#ffffff";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `800 ${size * 1.15}px ${FONT}`;
    pen.fillText(text, x, y + 1);
    if (far !== null) {
      pen.font = `700 10px ${FONT}`;
      pen.lineWidth = 3;
      pen.strokeStyle = "rgba(20, 28, 40, 0.65)";
      pen.strokeText(`${Math.round(far)} m`, x, y + size + 8);
      pen.fillText(`${Math.round(far)} m`, x, y + size + 8);
    }
    pen.globalAlpha = 1;
  }

  // In the middle -----------------------------------------------------------------------------------------------

  /** Where the next shot goes: it moves up with the kick and opens as far as the shots are spread. */
  crosshair({ up, right, wide }: { up: number; right: number; wide: number }, isOnRival: boolean, isReady: boolean): void {
    const { pen, width, height } = this;
    const [x, y] = [width / 2 + this.pixels(right), height / 2 - this.pixels(up)];
    const gap = max(4.5, min(90, this.pixels(wide)));
    const long = 9;
    pen.globalAlpha = isReady ? 1 : 0.45;
    // White would be lost in all the snow.
    for (const [stroke, paint] of [[5, "rgba(8, 16, 26, 0.75)"], [2.6, isOnRival ? "#ff3b2f" : "#1fe066"]] as const) {
      pen.lineWidth = stroke;
      pen.strokeStyle = paint;
      pen.lineCap = "round";
      pen.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        pen.moveTo(x + dx * gap, y + dy * gap);
        pen.lineTo(x + dx * (gap + long), y + dy * (gap + long));
      }
      pen.stroke();
      pen.fillStyle = paint;
      pen.beginPath();
      pen.arc(x, y, stroke * 0.5, 0, PI * 2);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }

  /** The view through a scope: a round window with fine lines. */
  scope(sway: number): void {
    const { pen, width, height } = this;
    const radius = min(width, height) * 0.46;
    const [x, y] = [width / 2, height / 2];
    pen.fillStyle = "#0b1018";
    pen.beginPath();
    pen.rect(0, 0, width, height);
    pen.arc(x, y, radius, 0, PI * 2, true);
    pen.fill();
    const soft = pen.createRadialGradient(x, y, radius * 0.82, x, y, radius);
    soft.addColorStop(0, "rgba(11, 16, 24, 0)");
    soft.addColorStop(1, "rgba(11, 16, 24, 0.95)");
    pen.fillStyle = soft;
    pen.beginPath();
    pen.arc(x, y, radius + 1, 0, PI * 2);
    pen.fill();
    pen.strokeStyle = "rgba(10, 16, 26, 0.92)";
    pen.lineWidth = 1.4;
    pen.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      pen.moveTo(x + dx * (6 + sway), y + dy * (6 + sway));
      pen.lineTo(x + dx * radius, y + dy * radius);
    }
    pen.stroke();
    pen.fillStyle = "#ff3b2f";
    pen.beginPath();
    pen.arc(x, y, 2, 0, PI * 2);
    pen.fill();
  }

  /** What has just happened to the own shots and to the own warmth. */
  answers(eye: Spot, turn: number, dt: number): void {
    const { pen, width, height } = this;
    const [x, y] = [width / 2, height / 2];
    if (this.struck) {
      this.struck.age += dt;
      const { age, isHead, isOut } = this.struck;
      const lasts = isOut ? 0.5 : 0.22;
      if (age > lasts) this.struck = null;
      else {
        const far = 7 + (1 - age / lasts) * 4;
        const long = isOut ? 12 : 8;
        pen.globalAlpha = 1 - (age / lasts) ** 2;
        pen.lineCap = "round";
        for (const [stroke, paint] of [[5, "rgba(16, 24, 36, 0.55)"], [2.6, isOut ? "#ff4d3d" : isHead ? "#ffd34d" : "#ffffff"]] as const) {
          pen.lineWidth = stroke;
          pen.strokeStyle = paint;
          pen.beginPath();
          for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            pen.moveTo(x + dx * far, y + dy * far);
            pen.lineTo(x + dx * (far + long), y + dy * (far + long));
          }
          pen.stroke();
        }
        pen.globalAlpha = 1;
      }
    }
    this.hurts = this.hurts.filter((hurt) => (hurt.age += dt) < 1.1);
    for (const { from, age } of this.hurts) {
      const [dx, dz] = [from.x - eye.x, from.z - eye.z];
      // Straight ahead is up, and the right hand of whoever looks along z is on the side of -x.
      const [ahead, right] = [dx * sin(turn) + dz * cos(turn), -dx * cos(turn) + dz * sin(turn)];
      const angle = Math.atan2(right, ahead) - PI / 2;
      const radius = min(width, height) * 0.26;
      pen.strokeStyle = `rgba(255, 70, 50, ${0.9 * (1 - age / 1.1)})`;
      pen.lineWidth = 9;
      pen.lineCap = "round";
      pen.beginPath();
      pen.arc(x, y, radius, angle - 0.32, angle + 0.32);
      pen.stroke();
    }
  }

  /** Ice grows from the edges the less warmth is left. */
  frost(share: number): void {
    if (share <= 0.02) return;
    const { pen, width, height } = this;
    const far = Math.hypot(width, height) / 2;
    const ice = pen.createRadialGradient(width / 2, height / 2, far * (0.92 - share * 0.4), width / 2, height / 2, far * 1.04);
    ice.addColorStop(0, "rgba(190, 226, 248, 0)");
    ice.addColorStop(1, `rgba(206, 236, 255, ${0.25 + share * 0.65})`);
    pen.fillStyle = ice;
    pen.fillRect(0, 0, width, height);
  }

  /** How far a jump is right now, big in the middle. */
  metres(value: number, isDone: boolean): void {
    const { pen, width, height } = this;
    const text = `${value.toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
    const size = min(54, width * 0.12);
    pen.font = `800 ${size}px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineWidth = 7;
    pen.lineJoin = "round";
    pen.strokeStyle = "rgba(16, 28, 46, 0.6)";
    pen.strokeText(text, width / 2, height * 0.3);
    pen.fillStyle = isDone ? "#ffd34d" : "#ffffff";
    pen.fillText(text, width / 2, height * 0.3);
  }

  forget(): void {
    this.struck = null;
    this.hurts = [];
  }
}
