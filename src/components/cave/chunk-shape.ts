import * as THREE from "three";
import type { Side } from "@/components/cave/block-tiles";
import type { CaveLand } from "@/components/cave/cave-land";
import { AIR, BLOCK, LIGHTS, ROCK, WATER, hides } from "@/lib/cave-blocks";
import { CAVE_HEIGHT, CHUNK_BLOCKS, CHUNK_SIDE, cornerOf, spotOf } from "@/lib/cave-grid";
import { chance } from "@/lib/cave-hills";

// A chunk has to be drawn anew whenever somebody digs in it, on a phone and without a pause. That is why this
// file counts in plain numbers and arrays that are used again and again, where the others have small objects.

type Triple = readonly [number, number, number];

/** With a margin of the neighbours, whose blocks decide about the light at the edge of a chunk. */
const MARGIN = 2;
const WIDE = CHUNK_SIDE + 2 * MARGIN;
/** With a layer of rock below the floor and one of air above the ceiling. */
const HIGH = CAVE_HEIGHT + 2;
/** The light of a lamp gets this far, so lamps in the neighbours count as well. */
const GLOW = Math.max(...LIGHTS);
const LIT_WIDE = CHUNK_SIDE + 2 * GLOW;
const [ACROSS, ALONG] = [WIDE * HIGH, HIGH];
const [LIT_ACROSS, LIT_ALONG] = [LIT_WIDE * HIGH, HIGH];

/** How bright a corner is with none, one, two or three blocks around it. */
const CREVICE = [1, 0.82, 0.68, 0.55];
/** What is left of the daylight where the sun does not get. */
const INDOORS = 0.36;
/** Where the water ends below the edge of its block. */
const WATERLINE = 0.86;
/** Tiles are measured in so many parts, see `block-material.ts`. */
const TILE = 64;

/** One side of a block, seen from outside, with its four corners: lower left, lower right, upper right, upper left. */
interface Face {
  side: Side;
  out: Triple;
  corners: readonly { at: Triple; mark: readonly [number, number] }[];
  /** The way from a block to the one in front of this side, in both arrays. */
  step: number;
  litStep: number;
  /** For every corner the ways to the three blocks that share it in front of this side. */
  near: readonly Triple[];
  litNear: readonly Triple[];
}

const stepOf = ([x, y, z]: Triple) => x * ACROSS + z * ALONG + y;
const litStepOf = ([x, y, z]: Triple) => x * LIT_ACROSS + z * LIT_ALONG + y;
const sum = (a: Triple, b: Triple, times: number): Triple => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];
const NOWHERE: Triple = [0, 0, 0];

/** `corner` is the upper left one, and from there it goes to the right and down. */
function face(side: Side, out: Triple, corner: Triple, right: Triple, down: Triple): Face {
  const marks = [[0, 1], [1, 1], [1, 0], [0, 0]] as const;
  const near = marks.map(([u, v]) => {
    const [a, b] = [sum(NOWHERE, right, u ? 1 : -1), sum(NOWHERE, down, v ? 1 : -1)];
    return [a, b, sum(a, b, 1)] as const;
  });
  return {
    side,
    out,
    corners: marks.map((mark) => ({ mark, at: sum(sum(corner, right, mark[0]), down, mark[1]) })),
    step: stepOf(out),
    litStep: litStepOf(out),
    near: near.map(([a, b, c]) => [stepOf(a), stepOf(b), stepOf(c)]),
    litNear: near.map(([a, b, c]) => [litStepOf(a), litStepOf(b), litStepOf(c)]),
  };
}

const FACES: readonly Face[] = [
  face("top", [0, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]),
  face("bottom", [0, -1, 0], [0, 0, 1], [1, 0, 0], [0, 0, -1]),
  face("side", [0, 0, 1], [0, 1, 1], [1, 0, 0], [0, -1, 0]),
  face("side", [0, 0, -1], [1, 1, 0], [-1, 0, 0], [0, -1, 0]),
  face("side", [1, 0, 0], [1, 1, 1], [0, 0, -1], [0, -1, 0]),
  face("side", [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, -1, 0]),
];

const HIDES = Uint8Array.from({ length: 256 }, (_, block) => Number(hides(block)));

/** Corners of squares, four for each of them. */
class Quads {
  private places = new Float32Array(12 * 4096);
  private outs = new Int8Array(16 * 4096);
  private tiles = new Uint8Array(16 * 4096);
  private shines = new Uint8Array(16 * 4096);
  private count = 0;

  begin(): void {
    this.count = 0;
  }

  /** Makes room for one more square and returns the number of its first corner. */
  next(): number {
    if (this.count * 16 === this.tiles.length) {
      const twice = <T extends Float32Array | Int8Array | Uint8Array>(list: T, more: T): T => {
        more.set(list as never);
        return more;
      };
      this.places = twice(this.places, new Float32Array(this.places.length * 2));
      this.outs = twice(this.outs, new Int8Array(this.outs.length * 2));
      this.tiles = twice(this.tiles, new Uint8Array(this.tiles.length * 2));
      this.shines = twice(this.shines, new Uint8Array(this.shines.length * 2));
    }
    return this.count++ * 4;
  }

  /** `day` and `lamp` are how much of both lights there is at a corner, from 0 to 1. */
  set(corner: number, x: number, y: number, z: number, out: Triple, u: number, v: number, layer: number, day: number, lamp: number): void {
    const [three, four] = [corner * 3, corner * 4];
    this.places[three] = x;
    this.places[three + 1] = y;
    this.places[three + 2] = z;
    this.outs[four] = out[0] * 127;
    this.outs[four + 1] = out[1] * 127;
    this.outs[four + 2] = out[2] * 127;
    this.tiles[four] = u * TILE;
    this.tiles[four + 1] = v * TILE;
    this.tiles[four + 2] = layer;
    this.shines[four] = day * 255;
    this.shines[four + 1] = lamp * 255;
  }

  shape(): THREE.BufferGeometry | null {
    const { count, shines } = this;
    if (count === 0) return null;
    const index = count * 4 > 65_535 ? new Uint32Array(count * 6) : new Uint16Array(count * 6);
    for (let quad = 0; quad < count; quad++) {
      const [first, at] = [quad * 4, quad * 6];
      // A square is drawn as two triangles. It is split along its brighter corners, or the shadow gets a crease.
      const turn = shines[first * 4] + shines[first * 4 + 8] < shines[first * 4 + 4] + shines[first * 4 + 12] ? 1 : 0;
      index[at] = first + turn;
      index[at + 1] = first + turn + 1;
      index[at + 2] = first + turn + 2;
      index[at + 3] = first + turn;
      index[at + 4] = first + turn + 2;
      index[at + 5] = first + ((turn + 3) % 4);
    }
    const shape = new THREE.BufferGeometry();
    shape.setIndex(new THREE.BufferAttribute(index, 1));
    shape.setAttribute("position", new THREE.BufferAttribute(this.places.slice(0, count * 12), 3));
    shape.setAttribute("normal", new THREE.BufferAttribute(this.outs.slice(0, count * 16), 4, true));
    shape.setAttribute("tile", new THREE.BufferAttribute(this.tiles.slice(0, count * 16), 4));
    shape.setAttribute("shine", new THREE.BufferAttribute(shines.slice(0, count * 16), 4, true));
    shape.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(CHUNK_SIDE, CAVE_HEIGHT, CHUNK_SIDE));
    shape.boundingSphere = shape.boundingBox.getBoundingSphere(new THREE.Sphere());
    return shape;
  }
}

const blocks = new Uint8Array(WIDE * WIDE * HIGH);
const roofs = new Uint8Array(WIDE * WIDE);
const light = new Uint8Array(LIT_WIDE * LIT_WIDE * HIGH);
/** The daylight at the corners between blocks that was worked out already, 0 for all others. */
const days = new Uint8Array((CHUNK_SIDE + 1) * (CHUNK_SIDE + 1) * HIGH);
const [solid, clear] = [new Quads(), new Quads()];

const OUTSIDE = new Uint8Array(CHUNK_BLOCKS).fill(ROCK);
/** The blocks of the chunk in the middle and of its eight neighbours. */
const around: Uint8Array[] = Array.from({ length: 9 }, () => OUTSIDE);
/** Where the column at a place begins in the list of its chunk, counted from the corner of the one in the middle. */
const chunkOf = (x: number, z: number) => around[(((x + CHUNK_SIDE) / CHUNK_SIDE) | 0) * 3 + (((z + CHUNK_SIDE) / CHUNK_SIDE) | 0)];
const columnOf = (x: number, z: number) =>
  (((x + CHUNK_SIDE) % CHUNK_SIDE) * CHUNK_SIDE + ((z + CHUNK_SIDE) % CHUNK_SIDE)) * CAVE_HEIGHT;

function lookAround(land: CaveLand, left: number, back: number): void {
  for (let i = 0; i < 9; i++) {
    around[i] = land.blocksAt(left + (((i / 3) | 0) - 1) * CHUNK_SIDE, back + ((i % 3) - 1) * CHUNK_SIDE) ?? OUTSIDE;
  }
  for (let column = 0; column < WIDE; column++) {
    for (let row = 0; row < WIDE; row++) {
      const [x, z] = [column - MARGIN, row - MARGIN];
      const at = column * ACROSS + row * ALONG;
      const from = columnOf(x, z);
      blocks[at] = ROCK;
      blocks.set(chunkOf(x, z).subarray(from, from + CAVE_HEIGHT), at + 1);
      blocks[at + HIGH - 1] = AIR;
      roofs[column * WIDE + row] = land.roofAt(left + x, back + z);
    }
  }
}

/** Lets the light of all lamps around flow through the air. False when there are none. */
function spreadLight(land: CaveLand, left: number, back: number): boolean {
  const sources: number[][] = Array.from({ length: GLOW + 1 }, () => []);
  let isLit = false;
  for (let i = 0; i < 9; i++) {
    for (const lamp of land.lampsAt(left + (((i / 3) | 0) - 1) * CHUNK_SIDE, back + ((i % 3) - 1) * CHUNK_SIDE)) {
      const spot = spotOf(lamp);
      const [x, z] = [spot.x - left, spot.z - back];
      if (x < 1 - GLOW || z < 1 - GLOW || x >= CHUNK_SIDE + GLOW - 1 || z >= CHUNK_SIDE + GLOW - 1) continue;
      if (!isLit) light.fill(0);
      isLit = true;
      const at = (x + GLOW) * LIT_ACROSS + (z + GLOW) * LIT_ALONG + spot.y + 1;
      const strength = LIGHTS[chunkOf(x, z)[columnOf(x, z) + spot.y]];
      light[at] = strength;
      sources[strength].push(at);
    }
  }
  const last = CHUNK_SIDE - 1;
  for (let level = GLOW; isLit && level > 1; level--) {
    for (const at of sources[level]) {
      if (light[at] !== level) continue;
      const y = (at % HIGH) - 1;
      const z = (((at / LIT_ALONG) | 0) % LIT_WIDE) - GLOW;
      const x = ((at / LIT_ACROSS) | 0) - GLOW;
      // Light that will be gone before it gets to this chunk does not matter.
      const away = Math.max(0, -x, x - last) + Math.max(0, -z, z - last);
      if (away >= level) continue;
      for (let way = 0; way < 6; way++) {
        const nextX = way === 0 ? x + 1 : way === 1 ? x - 1 : x;
        const nextZ = way === 2 ? z + 1 : way === 3 ? z - 1 : z;
        const nextY = way === 4 ? y + 1 : way === 5 ? y - 1 : y;
        if (nextY < 0 || nextY >= CAVE_HEIGHT || nextX <= -GLOW || nextZ <= -GLOW || nextX >= last + GLOW || nextZ >= last + GLOW) continue;
        const next = (nextX + GLOW) * LIT_ACROSS + (nextZ + GLOW) * LIT_ALONG + nextY + 1;
        if (light[next] >= level - 1 || HIDES[chunkOf(nextX, nextZ)[columnOf(nextX, nextZ) + nextY]]) continue;
        light[next] = level - 1;
        sources[level - 1].push(next);
      }
    }
  }
  return isLit;
}

/** How much daylight gets to a corner between blocks, from 0 to 255. `level` is the layer in front of the side. */
function daylightAt(x: number, level: number, z: number): number {
  const known = (x * (CHUNK_SIDE + 1) + z) * HIGH + level + 1;
  if (days[known] > 0) return days[known];
  let open = 0;
  let all = 0;
  for (let column = x; column < x + 4; column++) {
    for (let row = z; row < z + 4; row++) {
      // Two blocks to every side of the corner. A wall beside it tells nothing about the sky over it.
      if (HIDES[blocks[column * ACROSS + row * ALONG + level + 1]]) continue;
      all++;
      if (roofs[column * WIDE + row] <= level) open++;
    }
  }
  const day = Math.round(255 * (INDOORS + (all === 0 ? 0 : (1 - INDOORS) * (open / all))));
  days[known] = day;
  return day;
}

/** The shapes of a chunk: everything solid, and what one can look through. All neighbours have to be known. */
export function chunkShapes(
  land: CaveLand,
  chunk: number,
  layerOf: (block: number, side: Side) => number
): { solid: THREE.BufferGeometry | null; clear: THREE.BufferGeometry | null } {
  const { x: left, z: back } = cornerOf(chunk);
  lookAround(land, left, back);
  const isLit = spreadLight(land, left, back);
  days.fill(0);
  solid.begin();
  clear.begin();
  for (let x = 0; x < CHUNK_SIDE; x++) {
    for (let z = 0; z < CHUNK_SIDE; z++) {
      const column = (x + MARGIN) * ACROSS + (z + MARGIN) * ALONG;
      const litColumn = (x + GLOW) * LIT_ACROSS + (z + GLOW) * LIT_ALONG;
      let top = HIGH - 2;
      while (top > 0 && blocks[column + top] === AIR) top--;
      for (let y = 0; y < top; y++) {
        const at = column + y + 1;
        const block = blocks[at];
        if (block === AIR) continue;
        const isSolid = HIDES[block] === 1;
        const isShining = LIGHTS[block] > 0;
        const isSurface = block === WATER && blocks[at + 1] !== WATER;
        for (let side = 0; side < 6; side++) {
          const { step, litStep, near, litNear, corners, out, side: name } = FACES[side];
          const front = at + step;
          const beside = blocks[front];
          if (HIDES[beside] || (!isSolid && beside === block) || (block === WATER && beside !== AIR)) continue;
          const layer = layerOf(block, name);
          const quads = isSolid ? solid : clear;
          const first = quads.next();
          for (let i = 0; i < 4; i++) {
            const { at: corner, mark } = corners[i];
            let day = 1;
            let lamp = 1;
            if (!isShining) {
              const [toA, toB, toC] = near[i];
              const a = HIDES[blocks[front + toA]];
              const b = HIDES[blocks[front + toB]];
              const c = a & b ? 1 : HIDES[blocks[front + toC]];
              day = (daylightAt(x + corner[0], y + out[1], z + corner[2]) / 255) * CREVICE[a + b + c];
              lamp = 0;
              if (isLit) {
                const lit = litColumn + y + 1 + litStep;
                const [litA, litB, litC] = litNear[i];
                const bright = light[lit] + light[lit + litA] + light[lit + litB] + (a & b ? 0 : light[lit + litC]);
                const share = Math.min(1, bright / ((4 - a - b - c) * GLOW));
                lamp = share * Math.sqrt(share);
              }
            }
            const high = isSurface && corner[1] === 1 ? WATERLINE : corner[1];
            quads.set(first + i, x + corner[0], y + high, z + corner[2], out, mark[0], mark[1], layer, day, lamp);
          }
        }
        if (block === BLOCK.moss && blocks[at + 1] === AIR) decorate(left + x, back + z, x, y + 1, z, layerOf);
      }
    }
  }
  return { solid: solid.shape(), clear: clear.shape() };
}

const PETALS = [BLOCK.red, BLOCK.yellow, BLOCK.white, BLOCK.violet, BLOCK.pink];

/** A box that is smaller than a block, without the sides nobody sees. It shows a piece of a tile without its edges. */
function addBox(x: number, y: number, z: number, half: number, tall: number, layer: number, day: number, hasTop = false): void {
  for (const { side, corners, out } of FACES) {
    if (side === "bottom" || (side === "top" && !hasTop)) continue;
    const first = solid.next();
    corners.forEach(({ at, mark }, i) => {
      const [u, v] = [0.3 + mark[0] * 0.3, 0.35 + mark[1] * 0.3];
      solid.set(first + i, x + (at[0] * 2 - 1) * half, y + at[1] * tall, z + (at[2] * 2 - 1) * half, out, u, v, layer, day, 0);
    });
  }
}

/** Grass and flowers on the moss. They are only there to be looked at, and go when something is built on them. */
function decorate(placeX: number, placeZ: number, x: number, y: number, z: number, layerOf: (block: number, side: Side) => number): void {
  const luck = chance(placeX, placeZ, 77);
  if (luck > 0.11) return;
  const [midX, midZ] = [x + 0.25 + chance(placeX, placeZ, 78) * 0.5, z + 0.25 + chance(placeX, placeZ, 79) * 0.5];
  const green = layerOf(BLOCK.leaves, "side");
  const day = daylightAt(x, y, z) / 255;
  if (luck > 0.045) {
    for (const [dx, dz, tall] of [[0, 0, 0.42], [0.13, 0.08, 0.3], [-0.1, 0.12, 0.34]]) addBox(midX + dx, y, midZ + dz, 0.035, tall, green, day);
    return;
  }
  const petal = PETALS[Math.floor(luck * 1_000) % PETALS.length];
  addBox(midX, y, midZ, 0.03, 0.3, green, day);
  addBox(midX, y + 0.28, midZ, 0.11, 0.14, layerOf(petal, "side"), day, true);
  addBox(midX, y + 0.42, midZ, 0.05, 0.04, layerOf(petal === BLOCK.yellow ? BLOCK.white : BLOCK.yellow, "side"), day, true);
}
