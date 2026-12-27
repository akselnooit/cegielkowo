import * as THREE from "three";
import { COAL, ICE, SHADY_SNOW, SNOW, snowTexture } from "@/components/malinka/hill-paints";
import { color, hue } from "@/components/theme/theme";
import { waves } from "@/lib/cave-hills";
import {
  FIELD,
  HILL_SIZE,
  K_POINT,
  LANDING_HALF,
  ROAD,
  TABLE,
  cornerHeight,
  groundHeight,
  groundSlope,
  isInStream,
  landingOf,
} from "@/lib/malinka-ground";

/** One piece of the snow texture is that wide in metres. */
const GRAIN = 3.4;
const EARTH = color(0x9a8a76);
const FOREST_FLOOR = color(0xdbe6ea);
const DEEP_ICE = color(0x5f9fc2);

/** So far out the ground goes on around the field, in rings that get wider. */
const RINGS = [0, 3, 9, 20, 40, 75, 130, 210];

/** The hills around the field: up to a ridge behind the jump, up on both sides, and a wide valley in front. */
export function farHeight(x: number, z: number): number {
  const north = Math.max(0, FIELD.back - z);
  const south = Math.max(0, z - FIELD.front);
  const aside = Math.max(0, FIELD.left - x, x - FIELD.right);
  const inside = cornerHeight(Math.round(Math.min(FIELD.right, Math.max(FIELD.left, x))), Math.round(Math.min(FIELD.front, Math.max(FIELD.back, z))));
  const out = Math.min(1, (north + south + aside) / 30);
  // The road keeps its level on both sides until it is out of sight.
  const base = inside < -0.5 ? 0 : inside;
  const bumps = (waves(x + 900, z + 900, 26, 61) - 0.5) * 9 + (waves(x + 900, z + 900, 9, 62) - 0.5) * 2;
  const beyond = Math.max(0, south - 95) * 0.42;
  return base + (north * 0.27 + aside * (z > 20 ? 0.1 : 0.22) - Math.min(4, south * 0.05) + beyond + bumps * (south > 0 ? 0.45 : 1)) * out;
}

/** The ground of the ski jump and the hills around it. */
export class HillGround {
  readonly group = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];

  constructor() {
    const grain = this.keep(snowTexture());
    const material = this.keep(new THREE.MeshLambertMaterial({ vertexColors: true, map: grain }));
    const field = new THREE.Mesh(this.keep(this.field()), material);
    field.receiveShadow = true;
    const around = new THREE.Mesh(this.keep(this.around()), material);
    const slope = new THREE.Mesh(this.keep(this.slope()), this.keep(new THREE.MeshLambertMaterial({ map: this.keep(this.slopeTexture()), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    slope.receiveShadow = true;
    this.group.add(field, around, slope);
    for (const mesh of [field, around, slope]) {
      mesh.updateMatrixWorld();
      mesh.matrixAutoUpdate = false;
    }
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  /** The colour of the ground: rolled snow, forest floor, the ice of the stream and the road. */
  private paintAt(x: number, z: number): THREE.Color {
    if (z >= ROAD.back && z <= ROAD.front && groundHeight(x, z) < -0.2) return new THREE.Color(hue(0x5a5f68)).lerp(COAL, 0.25);
    if (isInStream(x, z)) return ICE.clone().lerp(DEEP_ICE, 0.35 + waves(x + 60, z + 60, 2, 67) * 0.65);
    const steep = groundSlope(x, z);
    const paint = SNOW.clone().lerp(SHADY_SNOW, Math.min(0.75, Math.hypot(steep.x, steep.z) * 0.4));
    if (Math.abs(x) > 12 && z < 0 && z > -46) paint.lerp(FOREST_FLOOR, 0.6 * waves(x + 300, z + 300, 5, 63));
    // Where the bank is too steep for snow the earth shows through.
    const slope = Math.hypot(steep.x, steep.z);
    if (slope > 1.15) paint.lerp(EARTH, Math.min(0.7, (slope - 1.15) * 0.7));
    return paint;
  }

  private field(): THREE.BufferGeometry {
    const [wide, deep] = [FIELD.right - FIELD.left + 1, FIELD.front - FIELD.back + 1];
    const [places, colors, grains, index]: number[][] = [[], [], [], []];
    for (let row = 0; row < deep; row++) {
      for (let column = 0; column < wide; column++) {
        const [x, z] = [FIELD.left + column, FIELD.back + row];
        places.push(x, cornerHeight(x, z), z);
        const { r, g, b } = this.paintAt(x, z);
        colors.push(r, g, b);
        grains.push(x / GRAIN, z / GRAIN);
        if (row === deep - 1 || column === wide - 1) continue;
        const at = row * wide + column;
        // The same two triangles that the rules know, see `groundHeight`.
        index.push(at, at + wide, at + 1, at + wide + 1, at + 1, at + wide);
      }
    }
    return shaped(places, colors, grains, index);
  }

  /** Rings around the field, so that the hill does not end where the match ends. */
  private around(): THREE.BufferGeometry {
    const [places, colors, grains, index]: number[][] = [[], [], [], []];
    const edge: [x: number, z: number, outX: number, outZ: number][] = [];
    const step = 3;
    const { left, right, back, front } = FIELD;
    for (let x = left; x < right; x += step) edge.push([x, back, x === left ? -1 : 0, -1]);
    for (let z = back; z < front; z += step) edge.push([right, z, 1, z === back ? -1 : 0]);
    for (let x = right; x > left; x -= step) edge.push([x, front, x === right ? 1 : 0, 1]);
    for (let z = front; z > back; z -= step) edge.push([left, z, -1, z === front ? 1 : 0]);
    const far = color(0xdde8f0);
    for (const ring of RINGS) {
      for (const [x, z, outX, outZ] of edge) {
        const [px, pz] = [x + outX * ring, z + outZ * ring];
        places.push(px, ring === 0 ? cornerHeight(x, z) : farHeight(px, pz), pz);
        const { r, g, b } = SNOW.clone().lerp(far, waves(px + 700, pz + 700, 12, 64) * 0.8);
        colors.push(r, g, b);
        grains.push(px / GRAIN, pz / GRAIN);
      }
    }
    const count = edge.length;
    for (let ring = 0; ring < RINGS.length - 1; ring++) {
      for (let i = 0; i < count; i++) {
        const [a, b] = [ring * count + i, ring * count + ((i + 1) % count)];
        index.push(a, b, a + count, b, b + count, a + count);
      }
    }
    return shaped(places, colors, grains, index);
  }

  /** The slope and the outrun are drawn with a picture of their own, because there are lines and numbers on them. */
  private slope(): THREE.BufferGeometry {
    const [places, normals, pictures, index]: number[][] = [[], [], [], []];
    const [back, front] = [TABLE.z, 44];
    const columns = 8;
    const rows = front - back;
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const x = -LANDING_HALF + 0.14 + ((LANDING_HALF * 2 - 0.28) * column) / columns;
        const z = back + row;
        const isRoof = z >= ROAD.back - 1 && z <= ROAD.front + 1;
        places.push(x, (isRoof ? 0 : Math.max(groundHeight(x, z), groundHeight(x, z - 0.01))) + 0.015, z);
        const steep = isRoof ? { x: 0, z: 0 } : groundSlope(x, Math.min(front - 0.5, z + 0.5));
        const long = Math.hypot(steep.x, 1, steep.z);
        normals.push(-steep.x / long, 1 / long, -steep.z / long);
        pictures.push(column / columns, 1 - row / rows);
        if (row === rows || column === columns) continue;
        const at = row * (columns + 1) + column;
        index.push(at, at + columns + 1, at + 1, at + columns + 2, at + 1, at + columns + 1);
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setIndex(index);
    shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
    shape.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(pictures, 2));
    return shape;
  }

  /** Rolled snow in fine lines, the lines of the judges, and how far one has jumped. */
  private slopeTexture(): THREE.CanvasTexture {
    const [wide, tall] = [512, 1536];
    const canvas = document.createElement("canvas");
    canvas.width = wide;
    canvas.height = tall;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("Canvas 2D is not available");
    const css = (paint: THREE.Color) => `#${paint.getHexString()}`;
    pen.fillStyle = css(SNOW);
    pen.fillRect(0, 0, wide, tall);
    for (let x = 0; x < wide; x += 4) {
      pen.fillStyle = x % 48 === 0 ? "rgba(120,150,185,0.34)" : "rgba(150,178,206,0.2)";
      pen.fillRect(x, 0, 1.6, tall);
    }
    for (let i = 0; i < 70; i++) {
      pen.fillStyle = i % 2 ? "rgba(255,255,255,0.25)" : "rgba(165,190,215,0.1)";
      pen.fillRect(0, waves(i, 3, 1, 65) * tall, wide, 10 + waves(i, 9, 1, 66) * 40);
    }
    const [back, front] = [TABLE.z, 44];
    const rowOf = (z: number) => ((z - back) / (front - back)) * tall;
    const line = (z: number, paint: string, thick: number) => {
      pen.fillStyle = paint;
      pen.fillRect(0, rowOf(z) - thick / 2, wide, thick);
    };
    // Green twigs mark every ten metres on both sides, as on the real hill.
    for (let metres = 60; metres <= 150; metres += 5) {
      const y = rowOf(landingOf(metres));
      const isTen = metres % 10 === 0;
      pen.fillStyle = css(color(0x3f7f52));
      for (const x of [0, wide - (isTen ? 74 : 34)]) pen.fillRect(x, y - (isTen ? 3 : 1.5), isTen ? 74 : 34, isTen ? 6 : 3);
      if (!isTen) continue;
      pen.fillStyle = css(color(0x33506b));
      pen.font = "700 30px system-ui, sans-serif";
      pen.textBaseline = "middle";
      pen.textAlign = "left";
      pen.fillText(String(metres), 82, y);
      pen.textAlign = "right";
      pen.fillText(String(metres), wide - 82, y);
    }
    line(landingOf(K_POINT), css(color(0xd9443f)), 9);
    line(landingOf(HILL_SIZE), css(color(0x2f6fc4)), 9);
    line(front - 16, "rgba(217,68,63,0.75)", 6);
    pen.fillStyle = css(color(0xd9443f));
    pen.font = "800 54px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.fillText("K 120", wide / 2, rowOf(landingOf(K_POINT)) - 34);
    pen.fillStyle = css(color(0x2f6fc4));
    pen.fillText("HS 134", wide / 2, rowOf(landingOf(HILL_SIZE)) + 36);
    // The big name in the outrun can be read from the top.
    pen.save();
    pen.translate(wide / 2, rowOf(20.4));
    pen.fillStyle = "rgba(217,68,63,0.9)";
    pen.font = "900 92px system-ui, sans-serif";
    pen.fillText("MALINKA", 0, 0, wide - 40);
    pen.restore();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const item of this.disposables) item.dispose();
  }
}

function shaped(places: number[], colors: number[], grains: number[], index: number[]): THREE.BufferGeometry {
  const shape = new THREE.BufferGeometry();
  shape.setIndex(index);
  shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(grains, 2));
  shape.computeVertexNormals();
  return shape;
}

