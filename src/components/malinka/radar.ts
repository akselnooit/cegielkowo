import { TEAM_CSS } from "@/components/malinka/hill-paints";
import type { Seen } from "@/components/malinka/hill-link";
import type { Spot } from "@/lib/cave-grid";
import { FIELD, ROAD, TRACK_HALF, TUNNEL_HALF, groundHeight, groundSlope, isInStream } from "@/lib/malinka-ground";
import { FLAG } from "@/lib/malinka-words";
import type { Team } from "@/lib/malinka-match";
import { SITE_AREAS } from "@/lib/malinka-places";
import { SOLIDS, type Thing } from "@/lib/malinka-solids";

/** Pixels for a metre on the drawn map. */
const FINE = 5;
/** Metres one sees on the small map from its middle to its edge. */
const REACH = 32;
const { PI, sin, cos, hypot, min, round } = Math;

const PAINTS: Partial<Record<Thing, string>> = {
  ice: "#9fd8f2", wood: "#8a6242", planks: "#c79a63", stairs: "#d8ad6b", container: "#cf5a4a", van: "#7d8794", bus: "#c4473f", car: "#7d8794", groomer: "#d9643a",
  booth: "#4f9a68", plaster: "#c9b28d", roof: "#a06a4a", concrete: "#8d959e", rail: "#9aa3ad", crate: "#a87b4d", banner: "#e08a2c", boards: "#5a83b8", stand: "#9ba7b8",
  podium: "#e8b53a", tree: "#3f7a58", log: "#7a563a", drift: "#ffffff", snowman: "#ffffff", metal: "#6b7683", pylon: "#6b7683",
};

let drawn: HTMLCanvasElement | null = null;

/** The hill from above, drawn once from the same numbers that everybody walks on. */
export function hillMap(): HTMLCanvasElement {
  if (drawn) return drawn;
  const canvas = document.createElement("canvas");
  const [wide, deep] = [FIELD.right - FIELD.left, FIELD.front - FIELD.back];
  canvas.width = wide * FINE;
  canvas.height = deep * FINE;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Canvas 2D is not available");
  for (let x = 0; x < wide; x++) {
    for (let z = 0; z < deep; z++) {
      const [px, pz] = [FIELD.left + x + 0.5, FIELD.back + z + 0.5];
      const high = groundHeight(px, pz);
      const slope = groundSlope(px, pz);
      const steep = hypot(slope.x, slope.z);
      const isRoad = pz > ROAD.back && pz < ROAD.front && Math.abs(px) > TUNNEL_HALF && high < -0.3;
      const light = 205 + min(1, high / 22) * 42 - min(70, steep * 62);
      pen.fillStyle = isRoad ? "#69717c" : isInStream(px, pz) ? "#8fc6e2" : `rgb(${round(light - 12)}, ${round(light - 3)}, ${round(min(255, light + 8))})`;
      pen.fillRect(x * FINE, z * FINE, FINE, FINE);
    }
  }
  const place = (x: number, z: number) => [(x - FIELD.left) * FINE, (z - FIELD.back) * FINE] as const;
  const inOrder = [...SOLIDS].sort((a, b) => a.top - b.top);
  for (const { is, left, right, back, front, round: isRound } of inOrder) {
    const paint = PAINTS[is];
    if (!paint) continue;
    pen.fillStyle = paint;
    const [x, y] = place(left, back);
    if (isRound) {
      pen.beginPath();
      pen.arc(...place((left + right) / 2, (back + front) / 2), Math.max(1.6, ((right - left) / 2) * FINE), 0, PI * 2);
      pen.fill();
    } else {
      pen.fillRect(x, y, Math.max(1.5, (right - left) * FINE), Math.max(1.5, (front - back) * FINE));
    }
  }
  pen.strokeStyle = "rgba(64, 112, 150, 0.8)";
  pen.lineWidth = 1.5;
  pen.strokeRect(...place(-TRACK_HALF, -47), TRACK_HALF * 2 * FINE, 33 * FINE);
  for (const [letter, { left, right, back, front }] of Object.entries(SITE_AREAS)) {
    const [x, y] = place(left, back);
    pen.fillStyle = "rgba(240, 122, 24, 0.2)";
    pen.fillRect(x, y, (right - left) * FINE, (front - back) * FINE);
    pen.strokeStyle = "rgba(230, 108, 12, 0.9)";
    pen.lineWidth = 3;
    pen.setLineDash([9, 6]);
    pen.strokeRect(x, y, (right - left) * FINE, (front - back) * FINE);
    pen.setLineDash([]);
    pen.fillStyle = "rgba(230, 108, 12, 0.9)";
    pen.font = "800 34px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(letter.toUpperCase(), x + ((right - left) * FINE) / 2, y + ((front - back) * FINE) / 2);
  }
  drawn = canvas;
  return canvas;
}

export interface Dot {
  seen: Seen;
  isRobot: boolean;
  isOwn: boolean;
}

/** The small round map: friends, rivals somebody sees, the sites and the cannon. What is ahead is always up. */
export class Radar {
  private readonly pen: CanvasRenderingContext2D;
  private size = 0;
  private ratio = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("Canvas 2D is not available");
    this.pen = pen;
  }

  resize(ratio: number): void {
    this.size = this.canvas.clientWidth;
    this.ratio = min(2, ratio);
    this.canvas.width = this.canvas.height = round(this.size * this.ratio);
  }

  draw(eye: Spot, turn: number, team: Team, dots: readonly Dot[], cannon: Spot | null, pings: readonly { at: Spot; text: string }[], clock: number): void {
    const { pen, size, ratio } = this;
    if (size === 0) return;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, size, size);
    const half = size / 2;
    const scale = half / REACH;
    pen.save();
    pen.beginPath();
    pen.arc(half, half, half, 0, PI * 2);
    pen.clip();
    pen.fillStyle = "#cfdbe6";
    pen.fillRect(0, 0, size, size);
    pen.translate(half, half);
    pen.rotate(turn - PI);
    pen.drawImage(hillMap(), (FIELD.left - eye.x) * scale, (FIELD.back - eye.z) * scale, (FIELD.right - FIELD.left) * scale, (FIELD.front - FIELD.back) * scale);
    pen.restore();

    /** A place on the small map; what is too far away stays at the edge when it is important. */
    const spotOf = ({ x, z }: { x: number; z: number }, stays: boolean): [number, number] | null => {
      const [dx, dz] = [(x - eye.x) * scale, (z - eye.z) * scale];
      const angle = turn - PI;
      let [px, py] = [dx * cos(angle) - dz * sin(angle), dx * sin(angle) + dz * cos(angle)];
      const far = hypot(px, py);
      const edge = half - 7;
      if (far > edge) {
        if (!stays) return null;
        [px, py] = [(px / far) * edge, (py / far) * edge];
      }
      return [half + px, half + py];
    };
    const letter = (text: string, [x, y]: [number, number], paint: string, radius = 7) => {
      pen.fillStyle = paint;
      pen.beginPath();
      pen.arc(x, y, radius, 0, PI * 2);
      pen.fill();
      pen.fillStyle = "#ffffff";
      pen.font = `800 ${radius * 1.4}px system-ui, sans-serif`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(text, x, y + 0.5);
    };
    for (const [name, { left, right, back, front }] of Object.entries(SITE_AREAS)) letter(name.toUpperCase(), spotOf({ x: (left + right) / 2, z: (back + front) / 2 }, true)!, "rgba(230, 108, 12, 0.92)");
    for (const { at, text } of pings) letter(text, spotOf(at, true)!, "rgba(40, 52, 70, 0.9)", 7 + sin(clock * 8));
    if (cannon) {
      const [x, y] = spotOf(cannon, true)!;
      pen.fillStyle = sin(clock * 9) > 0 ? "#ff3b2f" : "#ffd34d";
      pen.beginPath();
      pen.moveTo(x, y - 7);
      pen.lineTo(x + 7, y + 5);
      pen.lineTo(x - 7, y + 5);
      pen.fill();
    }
    for (const { seen, isRobot, isOwn } of dots) {
      if (isOwn) continue;
      const isRival = seen.team !== team;
      if (isRival && (seen.flags & FLAG.seen) === 0) continue;
      const spot = spotOf(seen, !isRival);
      if (!spot) continue;
      const [x, y] = spot;
      pen.save();
      pen.translate(x, y);
      pen.rotate(-(seen.turn - turn));
      pen.fillStyle = TEAM_CSS[seen.team];
      pen.strokeStyle = "#ffffff";
      pen.lineWidth = 1.5;
      // Robots are square and people are round, here as everywhere.
      pen.beginPath();
      pen.moveTo(-3, -4);
      pen.lineTo(0, -9);
      pen.lineTo(3, -4);
      pen.fill();
      pen.beginPath();
      if (isRobot) pen.rect(-4, -4, 8, 8);
      else pen.arc(0, 0, 4.6, 0, PI * 2);
      pen.fill();
      pen.stroke();
      pen.restore();
    }
    // The player in the middle always looks up.
    pen.fillStyle = "#ffffff";
    pen.strokeStyle = "#1f2a3a";
    pen.lineWidth = 1.5;
    pen.beginPath();
    pen.moveTo(half, half - 8);
    pen.lineTo(half + 5.5, half + 6);
    pen.lineTo(half, half + 3);
    pen.lineTo(half - 5.5, half + 6);
    pen.closePath();
    pen.fill();
    pen.stroke();
  }
}
