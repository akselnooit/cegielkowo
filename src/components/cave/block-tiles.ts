import * as THREE from "three";
import { dye, hue, themed } from "@/components/theme/theme";
import { BLOCK, MATERIALS, ROCK, WATER, type Material } from "@/lib/cave-blocks";
import { createRandom } from "@/lib/random";

/** The side of a tile in pixels. */
const SIZE = 64;

export type Side = "top" | "side" | "bottom";
type Pen = CanvasRenderingContext2D;
/** Draws one side of a block onto a square of `SIZE` pixels. */
type Drawing = (pen: Pen, random: () => number) => void;

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

/** Lighter for a positive amount and darker for a negative one, up to 1. */
function toned(hex: number, amount: number): number {
  const goal = amount > 0 ? 255 : 0;
  const part = (shift: number) => {
    const value = (hex >> shift) & 255;
    return Math.round(value + (goal - value) * Math.abs(amount)) << shift;
  };
  return part(16) | part(8) | part(0);
}

function fill(pen: Pen, hex: number): void {
  pen.fillStyle = css(hex);
  pen.fillRect(0, 0, SIZE, SIZE);
}

/** Soft edges as if every block was a wooden toy, which also shows where one ends and the next one begins. */
function edge(pen: Pen, light = 0.3, dark = 0.22): void {
  pen.fillStyle = `rgba(255, 255, 255, ${light})`;
  pen.fillRect(0, 0, SIZE, 3);
  pen.fillRect(0, 0, 3, SIZE);
  pen.fillStyle = `rgba(30, 20, 40, ${dark})`;
  pen.fillRect(0, SIZE - 3, SIZE, 3);
  pen.fillRect(SIZE - 3, 0, 3, SIZE);
}

function dots(pen: Pen, random: () => number, hex: number, count: number, from: number, to: number): void {
  pen.fillStyle = css(hex);
  for (let i = 0; i < count; i++) {
    const size = from + random() * (to - from);
    pen.beginPath();
    pen.ellipse(random() * SIZE, random() * SIZE, size, size * (0.6 + random() * 0.4), random() * 3, 0, Math.PI * 2);
    pen.fill();
  }
}

/** Smooth stones, sand and earth: one colour with lighter and darker spots. */
const speckled =
  (hex: number, count: number, size: number): Drawing =>
  (pen, random) => {
    fill(pen, hex);
    dots(pen, random, toned(hex, -0.12), count, size * 0.5, size);
    dots(pen, random, toned(hex, 0.16), count, size * 0.4, size * 0.9);
    edge(pen);
  };

const blades =
  (hex: number): Drawing =>
  (pen, random) => {
    fill(pen, hex);
    pen.lineCap = "round";
    pen.lineWidth = 3;
    for (let i = 0; i < 46; i++) {
      pen.strokeStyle = css(toned(hex, i % 2 ? 0.2 : -0.14));
      const [x, y] = [random() * SIZE, random() * SIZE];
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + (random() - 0.5) * 5, y - 4 - random() * 4);
      pen.stroke();
    }
    edge(pen, 0.16, 0.12);
  };

/** Earth with a fringe of moss that hangs over the edge. */
const mossySide =
  (moss: number, soil: number): Drawing =>
  (pen, random) => {
    speckled(soil, 12, 5)(pen, random);
    pen.fillStyle = css(moss);
    pen.fillRect(0, 0, SIZE, 12);
    for (let x = 4; x < SIZE; x += 8) {
      pen.beginPath();
      pen.ellipse(x, 11, 5, 5 + random() * 7, 0, 0, Math.PI * 2);
      pen.fill();
    }
    pen.fillStyle = css(toned(moss, 0.25));
    pen.fillRect(0, 0, SIZE, 4);
  };

const bark =
  (hex: number): Drawing =>
  (pen, random) => {
    fill(pen, hex);
    for (let x = 3; x < SIZE; x += 9) {
      pen.fillStyle = css(toned(hex, -0.2));
      pen.fillRect(x, 0, 3, SIZE);
      pen.fillStyle = css(toned(hex, 0.14));
      const y = random() * SIZE;
      pen.fillRect(x + 4, y, 3, 14);
      pen.fillRect(x + 4, (y + 34) % SIZE, 3, 10);
    }
    edge(pen, 0.12, 0.2);
  };

const rings =
  (hex: number, rim: number): Drawing =>
  (pen) => {
    fill(pen, rim);
    for (let i = 0; i < 5; i++) {
      pen.fillStyle = css(toned(hex, i % 2 ? -0.12 : 0.1));
      pen.beginPath();
      pen.arc(SIZE / 2, SIZE / 2, 28 - i * 5.5, 0, Math.PI * 2);
      pen.fill();
    }
    edge(pen, 0.15, 0.15);
  };

const foliage =
  (hex: number): Drawing =>
  (pen, random) => {
    fill(pen, toned(hex, -0.22));
    dots(pen, random, hex, 26, 6, 10);
    dots(pen, random, toned(hex, 0.18), 16, 4, 7);
    dots(pen, random, toned(hex, 0.34), 7, 2.5, 4);
  };

const cut =
  (hex: number): Drawing =>
  (pen) => {
    // The faces of a cut stone, each in a tone of its own.
    const corners = [[0, 0], [38, 0], [64, 26], [64, 64], [22, 64], [0, 40]];
    fill(pen, hex);
    corners.forEach(([x, y], i) => {
      const [nextX, nextY] = corners[(i + 1) % corners.length];
      pen.fillStyle = css(toned(hex, [0.45, 0.18, -0.12, -0.22, 0.05, 0.3][i]));
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(nextX, nextY);
      pen.lineTo(34, 30);
      pen.fill();
    });
    edge(pen, 0.4, 0.12);
  };

const boards =
  (hex: number): Drawing =>
  (pen, random) => {
    for (let row = 0; row < 4; row++) {
      pen.fillStyle = css(toned(hex, [0.06, -0.06, 0.12, -0.02][row]));
      pen.fillRect(0, row * 16, SIZE, 16);
      pen.fillStyle = css(toned(hex, -0.34));
      pen.fillRect(0, row * 16 + 14, SIZE, 2);
      pen.fillRect(row % 2 ? 18 : 46, row * 16, 2, 14);
      pen.fillStyle = css(toned(hex, -0.14));
      pen.fillRect(random() * 40, row * 16 + 5, 14 + random() * 10, 2);
    }
    edge(pen, 0.18, 0.18);
  };

/** Rows of stones that are shifted from one row to the next. */
const wall =
  (hex: number, joint: number, rows: number, wide: number): Drawing =>
  (pen, random) => {
    fill(pen, joint);
    const tall = SIZE / rows;
    for (let row = 0; row < rows; row++) {
      for (let x = (row % 2) * (-wide / 2); x < SIZE; x += wide) {
        const tone = (random() - 0.5) * 0.22;
        pen.fillStyle = css(toned(hex, tone));
        pen.beginPath();
        pen.roundRect(x + 1.5, row * tall + 1.5, wide - 3, tall - 3, 3);
        pen.fill();
        pen.fillStyle = "rgba(255, 255, 255, 0.22)";
        pen.fillRect(x + 4, row * tall + 3, wide - 8, 2);
      }
    }
  };

const shingles =
  (hex: number): Drawing =>
  (pen) => {
    fill(pen, toned(hex, -0.35));
    for (let row = 3; row >= 0; row--) {
      for (let i = -1; i < 4; i++) {
        pen.fillStyle = css(toned(hex, (row + i) % 2 ? 0.08 : -0.04));
        pen.beginPath();
        pen.roundRect(i * 21.33 + (row % 2) * 10.66 + 1, row * 16 - 8, 19.5, 24, 9);
        pen.fill();
      }
    }
    edge(pen, 0.14, 0.16);
  };

const pane: Drawing = (pen) => {
  const [glass, frame] = [hue(0xbfe8f4), hue(0xf6fbfd)];
  pen.clearRect(0, 0, SIZE, SIZE);
  pen.globalAlpha = 0.28;
  fill(pen, glass);
  pen.globalAlpha = 0.6;
  pen.fillStyle = "#ffffff";
  for (const [x, wide] of [[14, 9], [28, 4]]) {
    pen.beginPath();
    pen.moveTo(x + 26, 8);
    pen.lineTo(x + 26 + wide, 8);
    pen.lineTo(x + wide - 6, 56);
    pen.lineTo(x - 6, 56);
    pen.fill();
  }
  pen.globalAlpha = 0.95;
  pen.strokeStyle = css(frame);
  pen.lineWidth = 7;
  pen.strokeRect(2, 2, SIZE - 4, SIZE - 4);
  pen.globalAlpha = 1;
};

const lantern: Drawing = (pen) => {
  fill(pen, hue(0x6b4a2e));
  const light = pen.createRadialGradient(SIZE / 2, SIZE / 2, 4, SIZE / 2, SIZE / 2, 34);
  light.addColorStop(0, "#fffbe6");
  light.addColorStop(0.55, themed("#ffe28a", "#ffd0ea", "#a8f4ff"));
  light.addColorStop(1, themed("#ffb84a", "#ff8fc7", "#43c6e0"));
  pen.fillStyle = light;
  pen.beginPath();
  pen.roundRect(6, 6, SIZE - 12, SIZE - 12, 10);
  pen.fill();
  edge(pen, 0.25, 0.1);
};

const springs =
  (isTop: boolean): Drawing =>
  (pen) => {
    const [cloth, rim] = [dye(0x3f6fd8), dye(0xf6c945)];
    fill(pen, isTop ? rim : cloth);
    if (!isTop) {
      pen.fillStyle = css(rim);
      pen.fillRect(0, 0, SIZE, 14);
      pen.fillStyle = "#ffffff";
      for (let x = 4; x < SIZE; x += 16) pen.fillRect(x, 24, 8, SIZE - 24);
      edge(pen);
      return;
    }
    pen.fillStyle = css(cloth);
    pen.beginPath();
    pen.arc(SIZE / 2, SIZE / 2, 27, 0, Math.PI * 2);
    pen.fill();
    // An arrow that says: up.
    pen.fillStyle = "#ffffff";
    pen.beginPath();
    for (const [x, y] of [[32, 12], [48, 32], [38, 32], [38, 50], [26, 50], [26, 32], [16, 32]]) pen.lineTo(x, y);
    pen.fill();
    edge(pen, 0.2, 0.15);
  };

/** A plain colour with a shine, like a building brick from the nursery. */
const toy =
  (hex: number): Drawing =>
  (pen) => {
    fill(pen, hex);
    pen.fillStyle = css(toned(hex, 0.13));
    pen.beginPath();
    pen.roundRect(9, 9, SIZE - 18, SIZE - 18, 12);
    pen.fill();
    pen.fillStyle = "rgba(255, 255, 255, 0.3)";
    pen.beginPath();
    pen.roundRect(14, 13, 18, 5, 2.5);
    pen.fill();
    edge(pen, 0.34, 0.26);
  };

const waves: Drawing = (pen) => {
  pen.clearRect(0, 0, SIZE, SIZE);
  pen.globalAlpha = 0.72;
  fill(pen, hue(0x5cb8dd));
  pen.globalAlpha = 0.85;
  pen.strokeStyle = css(toned(hue(0x5cb8dd), 0.45));
  pen.lineWidth = 3;
  pen.lineCap = "round";
  for (const [x, y] of [[8, 14], [36, 26], [12, 42], [40, 54]]) {
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo(x + 5, y - 5, x + 10, y);
    pen.quadraticCurveTo(x + 15, y + 5, x + 20, y);
    pen.stroke();
  }
  pen.globalAlpha = 1;
};

const cap: Drawing = (pen, random) => {
  const red = hue(0xd9534a);
  fill(pen, red);
  dots(pen, random, toned(red, 0.12), 8, 4, 8);
  pen.fillStyle = css(hue(0xfff6e8));
  for (const [x, y, size] of [[16, 18, 8], [46, 14, 5], [44, 44, 9], [14, 48, 5]]) {
    pen.beginPath();
    pen.arc(x, y, size, 0, Math.PI * 2);
    pen.fill();
  }
  edge(pen, 0.2, 0.2);
};

const gills: Drawing = (pen) => {
  const cream = hue(0xf3e6cd);
  fill(pen, cream);
  pen.fillStyle = css(toned(cream, -0.16));
  for (let x = 2; x < SIZE; x += 8) pen.fillRect(x, 0, 3, SIZE);
};

const [MOSS, SOIL, WOOD] = [hue(0x86ba66), hue(0x9c7650), hue(0x87603f)];

/** How every block looks, on all sides the same or not. */
const LOOKS: Record<Material, Drawing | Record<Side, Drawing>> = {
  moss: { top: blades(MOSS), side: mossySide(MOSS, SOIL), bottom: speckled(SOIL, 14, 5) },
  soil: speckled(SOIL, 14, 5),
  stone: speckled(hue(0xa6a9b2), 7, 11),
  sand: speckled(hue(0xecd9a8), 26, 2.4),
  wood: { top: rings(hue(0xd9b483), WOOD), side: bark(WOOD), bottom: rings(hue(0xd9b483), WOOD) },
  leaves: foliage(hue(0x62a65c)),
  mushroom: { top: cap, side: cap, bottom: gills },
  stem: gills,
  azure: cut(themed(0x4fc9f0, 0x7fe0f4, 0x4fe0ee)),
  rose: cut(themed(0xf07fb6, 0xff7fbd, 0xd56fd0)),
  lime: cut(themed(0x9ed957, 0xc9a4ff, 0x7fe08a)),
  planks: boards(hue(0xc99a5b)),
  brick: wall(hue(0xc8643c), hue(0xe6d3bd), 4, 32),
  masonry: wall(hue(0xb7b4c2), hue(0x8f8b9c), 2, 64),
  tiles: shingles(hue(0xc2473f)),
  glass: pane,
  lamp: lantern,
  trampoline: { top: springs(true), side: springs(false), bottom: springs(false) },
  gold: cut(0xf3b92f),
  white: toy(0xf4f1ea),
  red: toy(dye(0xe0483f)),
  orange: toy(dye(0xf58a2f)),
  yellow: toy(dye(0xf7d038)),
  green: toy(dye(0x4fb35c)),
  blue: toy(dye(0x3f82d8)),
  violet: toy(dye(0x8f68d4)),
  pink: toy(dye(0xf28cba)),
  black: toy(0x38343f),
};

const ROCK_FACE = speckled(hue(0x655f7d), 6, 13);
const drawn = new Map<string, HTMLCanvasElement>();

/** One side of a block as a picture. */
export function tileOf(block: number, side: Side): HTMLCanvasElement {
  const material = MATERIALS.find((id) => BLOCK[id] === block);
  const look = block === WATER ? waves : material ? LOOKS[material] : ROCK_FACE;
  const key = typeof look === "function" ? String(block) : `${block}/${side}`;
  let canvas = drawn.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    if (!pen) throw new Error("Canvas 2D is not available");
    (typeof look === "function" ? look : look[side])(pen, createRandom(block * 7 + side.length));
    drawn.set(key, canvas);
  }
  return canvas;
}

const SIDES: readonly Side[] = ["top", "side", "bottom"];

/** All tiles in one texture with layers, and where to find the one for each side of a block. */
export function tileTexture(): { texture: THREE.DataArrayTexture; layerOf: (block: number, side: Side) => number } {
  const layers: HTMLCanvasElement[] = [];
  const found = new Map<string, number>();
  for (const block of [ROCK, WATER, ...Object.values(BLOCK)]) {
    for (const side of SIDES) {
      const tile = tileOf(block, side);
      let layer = layers.indexOf(tile);
      if (layer < 0) layer = layers.push(tile) - 1;
      found.set(`${block}/${side}`, layer);
    }
  }
  const data = new Uint8Array(SIZE * SIZE * 4 * layers.length);
  layers.forEach((tile, layer) => data.set(tile.getContext("2d")!.getImageData(0, 0, SIZE, SIZE).data, layer * SIZE * SIZE * 4));
  const texture = new THREE.DataArrayTexture(data, SIZE, SIZE, layers.length);
  texture.format = THREE.RGBAFormat;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return { texture, layerOf: (block, side) => found.get(`${block}/${side}`) ?? 0 };
}

const tints = new Map<number, THREE.Color>();

/** The colour of a block in one word, for the bits that fly off. */
export function tintOf(block: number): THREE.Color {
  let tint = tints.get(block);
  if (!tint) {
    const { data } = tileOf(block, "top").getContext("2d")!.getImageData(0, 0, SIZE, SIZE);
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let part = 0; part < 3; part++) sum[part] += data[i + part];
    const [r, g, b] = sum.map((part) => part / (SIZE * SIZE * 255));
    tint = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
    tints.set(block, tint);
  }
  return tint;
}

const pictures = new Map<Material, string>();

/** A block as one sees it from a corner, for the buttons. */
export function blockPicture(material: Material): string {
  let picture = pictures.get(material);
  if (picture) return picture;
  const canvas = document.createElement("canvas");
  canvas.width = 104;
  canvas.height = 112;
  const pen = canvas.getContext("2d");
  if (!pen) return "";
  const block = BLOCK[material];
  // Each side is the square of the tile, slanted: where its corner is and where its two edges lead.
  const sides: [Side, number, [number, number, number, number, number, number]][] = [
    ["top", 0, [0.75, 0.42, -0.75, 0.42, 52, 2]],
    ["side", 0.1, [0.75, 0.42, 0, 0.82, 4, 29]],
    ["side", 0.26, [0.75, -0.42, 0, 0.82, 52, 56]],
  ];
  for (const [side, shadow, slant] of sides) {
    pen.setTransform(...slant);
    pen.drawImage(tileOf(block, side), 0, 0);
    if (shadow > 0) {
      pen.globalCompositeOperation = "source-atop";
      pen.fillStyle = `rgba(28, 20, 50, ${shadow})`;
      pen.fillRect(0, 0, SIZE, SIZE);
      pen.globalCompositeOperation = "source-over";
    }
  }
  picture = canvas.toDataURL("image/png");
  pictures.set(material, picture);
  return picture;
}
