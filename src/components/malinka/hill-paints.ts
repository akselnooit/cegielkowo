import * as THREE from "three";
import { color, themed } from "@/components/theme/theme";
import type { Team } from "@/lib/malinka-match";
import { createRandom } from "@/lib/random";

/** Colours everything on the ski jump is painted with. As everywhere the style of the realm changes them. */
export const SNOW = color(0xeff5fb);
export const SHADY_SNOW = color(0xcfdfee);
export const ICE = color(0xb9e0f2);
export const WOOD = color(0x8a5f3c);
export const DARK_WOOD = color(0x5f4129);
export const STONE = color(0xa9adb2);
export const DARK_STONE = color(0x6e747c);
export const STEEL = color(0x8d99a6);
export const COAL = new THREE.Color(0x2a2c31);
export const GLASS = color(0x7fb6d6);
export const WHITE = new THREE.Color(0xffffff);
export const GOLD = color(0xf0b32e);
export const RED = color(0xd9443f);
export const PINE = color(0x2f6b4a);
/** For banners, containers and everything else that comes in several colours. */
export const TINTS = [0xd9443f, 0x2f7fc4, 0x3f9a5c, 0xf0a52e, 0x8a5fc0, 0x23a3a3].map(color);

/** The two teams. They are the same in every style, because nobody may ever take a rival for a friend. */
export const TEAM_HEX: readonly [number, number] = [0x2478e0, 0xf07a18];
export const TEAM_COLORS = TEAM_HEX.map((hex) => new THREE.Color(hex)) as [THREE.Color, THREE.Color];
export const TEAM_CSS = ["#2478e0", "#e06c0c"] as const;
export const TEAM_SIGNS = ["🦅", "🐺"] as const;
export const teamColor = (team: Team): THREE.Color => TEAM_COLORS[team];

/** What it is like on the hill. It changes from match to match and is the same for everybody in it. */
export type Weather = "sun" | "snow" | "evening";
const WEATHERS: readonly Weather[] = ["sun", "evening", "snow"];

export function weatherOf(seed: number, game: number): Weather {
  return WEATHERS[(seed + game) % WEATHERS.length];
}

export interface Light {
  /** Straight up, and at the horizon, where everything gets lost in the haze. */
  sky: THREE.Color;
  haze: THREE.Color;
  sun: THREE.Color;
  sunLight: number;
  above: THREE.Color;
  below: THREE.Color;
  allAround: number;
  /** Where the light comes from. */
  from: [number, number, number];
  fog: [near: number, far: number];
  /** Snowflakes in the air, and whether the lamps are on. */
  flakes: number;
  lamps: boolean;
}

export const LIGHTS: Record<Weather, Light> = {
  sun: {
    sky: color(0x4f9fe0), haze: color(0xd8ecf8), sun: new THREE.Color(themed(0xfff0d4, 0xffeaf2, 0xffdfb0)), sunLight: 2.3,
    above: new THREE.Color(0xffffff), below: color(0xc6d8ea), allAround: 1.55, from: [-46, 62, 38], fog: [55, 210], flakes: 90, lamps: false,
  },
  evening: {
    sky: color(0x1d2f5e), haze: new THREE.Color(themed(0x6f7fae, 0xb08ac0, 0x2a4668)), sun: new THREE.Color(0xdbe6ff), sunLight: 1.7,
    above: new THREE.Color(0xc4d2ff), below: new THREE.Color(themed(0x8c9cc8, 0xc49ac8, 0x5f7fa8)), allAround: 1.5, from: [34, 70, 52], fog: [45, 175], flakes: 150, lamps: true,
  },
  snow: {
    sky: color(0xb4c8d8), haze: color(0xd3e0ea), sun: new THREE.Color(0xf3f6ff), sunLight: 1.05,
    above: new THREE.Color(0xffffff), below: color(0xc6d8ea), allAround: 2, from: [-20, 74, 24], fog: [28, 112], flakes: 420, lamps: true,
  },
};

/** Fine grain that makes snow look like snow; it is laid over the colour of the ground. */
export function snowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Canvas 2D is not available");
  pen.fillStyle = "#f3f6fa";
  pen.fillRect(0, 0, size, size);
  const random = createRandom(11);
  for (let i = 0; i < 90; i++) {
    const [x, y, radius] = [random() * size, random() * size, 14 + random() * 34];
    // Every spot is drawn on both sides of the edge, so that the pieces fit together.
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const soft = pen.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
        const isLight = i % 2 === 0;
        soft.addColorStop(0, isLight ? "rgba(255,255,255,0.5)" : "rgba(196,212,230,0.32)");
        soft.addColorStop(1, isLight ? "rgba(255,255,255,0)" : "rgba(196,212,230,0)");
        pen.fillStyle = soft;
        pen.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
      }
    }
  }
  for (let i = 0; i < 900; i++) {
    pen.fillStyle = random() < 0.4 ? "rgba(255,255,255,0.95)" : "rgba(170,192,216,0.28)";
    const dot = random() < 0.9 ? 1 : 2;
    pen.fillRect(Math.floor(random() * size), Math.floor(random() * size), dot, dot);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
