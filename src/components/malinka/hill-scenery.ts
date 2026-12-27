import * as THREE from "three";
import {
  COAL,
  DARK_STONE,
  DARK_WOOD,
  GOLD,
  PINE,
  RED,
  SNOW,
  STEEL,
  TEAM_CSS,
  TEAM_SIGNS,
  TINTS,
  WHITE,
  type Light,
} from "@/components/malinka/hill-paints";
import { farHeight } from "@/components/malinka/hill-ground";
import { softTexture } from "@/components/malinka/hill-sky";
import { HillThings } from "@/components/malinka/hill-things";
import { Pile } from "@/components/malinka/pile";
import { CREATURE_COLORS, CreatureBatch } from "@/components/shared/creature-figure";
import { color, themed } from "@/components/theme/theme";
import { pl } from "@/i18n/pl";
import type { Spot } from "@/lib/cave-grid";
import { chance } from "@/lib/cave-hills";
import { FIELD, ROAD, TRACK, TUNNEL_HALF, cornerHeight, groundHeight } from "@/lib/malinka-ground";
import { CHAIR_COUNT, CHAIR_GAP, HANGER, chairAt, ropeHeight } from "@/lib/malinka-lift";
import { SITE_AREAS } from "@/lib/malinka-places";
import { FLOORS, LIFT_LINE, SOLIDS } from "@/lib/malinka-solids";

const LAMP = new THREE.Color(0xfff0bd);
const css = (paint: THREE.Color) => `#${paint.getHexString()}`;

/** A spruce as one shape: a trunk and four layers of twigs, each with snow on it. The middle of its foot is the zero point. */
function spruce(): THREE.BufferGeometry {
  const pile = new Pile();
  pile.pillar(0, 0, [-0.3, 2.6], [0.24, 0.17], DARK_WOOD, { sides: 6, shade: 0.7 });
  // Below two metres there are no twigs, so that nobody can hide inside of a tree.
  const layers = [[1.75, 2, 3.7], [1.42, 3.1, 4.8], [1.06, 4.2, 5.8], [0.66, 5.2, 6.8]] as const;
  const green = themed(PINE, color(0xff94c4), PINE);
  layers.forEach(([wide, low, high], i) => {
    pile.at(0, 0, 0, i * 0.6);
    pile.pillar(0, 0, [low, high], [wide, 0], green, { sides: 8, shade: 0.55 });
    pile.pillar(0, 0, [low + (high - low) * 0.36, high + 0.06], [wide * 0.68, 0], SNOW, { sides: 8, shade: 0.9 });
  });
  return pile.build();
}

/** Letters and numbers on a wall of lamps: the score of the match can be seen from the whole hill. */
class Screen {
  readonly mesh: THREE.Mesh;
  private readonly canvas = document.createElement("canvas");
  private readonly pen: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private shown = "";

  constructor() {
    this.canvas.width = 512;
    this.canvas.height = 208;
    const pen = this.canvas.getContext("2d");
    if (!pen) throw new Error("Canvas 2D is not available");
    this.pen = pen;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 5.12), new THREE.MeshBasicMaterial({ map: this.texture, fog: false }));
    this.show({ wins: [0, 0], line: pl.malinka.signs.banners[0], isSpecial: false });
  }

  show(news: { wins: readonly [number, number]; line: string; isSpecial: boolean }): void {
    const key = JSON.stringify(news);
    if (key === this.shown) return;
    this.shown = key;
    const { pen } = this;
    pen.fillStyle = "#0c1420";
    pen.fillRect(0, 0, 512, 208);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    const { wins, line, isSpecial } = news;
    [0, 1].forEach((team) => {
      const x = team ? 392 : 120;
      pen.fillStyle = TEAM_CSS[team];
      pen.fillRect(team ? 288 : 16, 14, 208, 118);
      pen.fillStyle = "#ffffff";
      pen.font = "800 92px system-ui, sans-serif";
      pen.fillText(String(wins[team]), x + (team ? 40 : -40), 78);
      pen.font = "64px system-ui, sans-serif";
      pen.fillText(TEAM_SIGNS[team], x + (team ? -46 : 46), 78);
    });
    pen.fillStyle = "#ffffff";
    pen.font = "800 60px system-ui, sans-serif";
    pen.fillText(":", 256, 70);
    pen.fillStyle = isSpecial ? "#ffd34d" : "#dbe8f5";
    pen.font = "700 44px system-ui, sans-serif";
    pen.fillText(line, 256, 174, 488);
    // Small dark lines between the lamps.
    pen.fillStyle = "rgba(0, 0, 0, 0.16)";
    for (let y = 0; y < 208; y += 4) pen.fillRect(0, y, 512, 1);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.texture.dispose();
  }
}

/** Everything on the hill that nobody can touch but everybody can see, and what moves there by itself. */
export class HillScenery {
  readonly group = new THREE.Group();
  readonly screen = new Screen();
  private readonly crowd: CreatureBatch;
  private readonly seats: { x: number; y: number; z: number; turn: number; hue: THREE.Color; late: number }[] = [];
  private readonly chairs: THREE.InstancedMesh;
  private readonly wheels: THREE.Mesh[] = [];
  private readonly flags: THREE.Mesh[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3(1, 1, 1);
  private static readonly UP = new THREE.Vector3(0, 1, 0);
  private readonly disposables: { dispose(): void }[] = [];
  /** How loud the crowd is, from 0 to 1. It calms down by itself. */
  private joy = 0;

  constructor(
    scene: THREE.Scene,
    private readonly light: Light
  ) {
    const coat = this.keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide }));
    const things = new HillThings();
    this.decorate(things.pile);
    this.hangSigns(things);
    const still = new THREE.Mesh(this.keep(things.pile.build()), coat);
    still.castShadow = still.receiveShadow = true;
    const { shape, texture } = things.signs.build();
    this.keep(texture);
    const signs = new THREE.Mesh(this.keep(shape), this.keep(new THREE.MeshLambertMaterial({ map: texture })));
    this.group.add(still, signs, this.net(), this.village(coat), ...this.trees(coat));
    if (light.lamps) this.group.add(this.halos());
    for (const mesh of [still, signs]) mesh.matrixAutoUpdate = false;

    this.screen.mesh.position.set(0, 9.6, 61.2);
    this.screen.mesh.rotation.y = Math.PI;
    this.group.add(this.screen.mesh);
    this.keep(this.screen);
    this.chairs = this.hangChairs(coat);
    this.crowd = this.keep(new CreatureBatch(scene, 96));
    this.seatCrowd();
    this.raiseFlags();
    scene.add(this.group);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  // Small things that stand still -------------------------------------------------------------------------

  private decorate(pile: Pile): void {
    pile.at();
    // Lamps under the roof of the tunnel, and the line in the middle of the road.
    for (let x = -12; x <= 12; x += 4) pile.box([x - 0.5, x + 0.5], [-1.02, -0.9], [26.9, 27.1], LAMP, { shade: 1 });
    for (let x = -44; x <= 44; x += 3) {
      const y = Math.max(groundHeight(x, 27), groundHeight(x + 1.4, 27)) + 0.02;
      if (Math.abs(x) < 36) pile.quad([x, y, 27.08], [x + 1.4, y, 27.08], [x + 1.4, y, 26.92], [x, y, 26.92], WHITE);
    }
    // A bright band along the walls below, so that one sees where they are.
    for (const [z, inner] of [[ROAD.back, ROAD.back + 0.02], [ROAD.front - 0.02, ROAD.front]] as const) {
      for (let x = -36; x < 36; x += 2) pile.box([x, x + 2], [ROAD.level + 1.05, ROAD.level + 1.35], [z, inner], Math.round(x / 2) % 2 ? GOLD : COAL, { shade: 1 });
    }
    // The front of the tunnel.
    for (const side of [-1, 1]) {
      const x = side * TUNNEL_HALF;
      pile.box([Math.min(x, x + side * 0.25), Math.max(x, x + side * 0.25)], [-0.95, 0.02], [ROAD.back - 1, ROAD.front + 1], DARK_STONE);
      pile.box([Math.min(x, x + side * 0.3), Math.max(x, x + side * 0.3)], [-0.5, -0.3], [ROAD.back, ROAD.front], GOLD, { shade: 1 });
    }

    // The gate at the end of the outrun, blown up with air.
    const beams = 10;
    for (let i = 0; i < beams; i++) {
      const [a, b] = [-5.4 + (10.8 * i) / beams, -5.4 + (10.8 * (i + 1)) / beams];
      pile.bar([a, 4.5, 42], [b, 4.5, 42], 0.5, i % 2 ? WHITE : RED, 12);
    }

    // The bar at the top of the track, and a lamp for the jumper: green means go.
    const [topZ, topY] = TRACK[0];
    for (const side of [-1, 1]) {
      // In the middle it is open, because here nobody has to wait for the wind.
      pile.box([Math.min(side * 2.9, side * 1.15), Math.max(side * 2.9, side * 1.15)], [topY + 0.5, topY + 0.62], [topZ - 0.55, topZ - 0.35], GOLD, { shade: 1 });
      for (const x of [side * 2.85, side * 1.2]) pile.box([x - 0.05, x + 0.05], [topY, topY + 0.6], [topZ - 0.55, topZ - 0.35], STEEL);
    }
    pile.pillar(3.4, topZ - 0.2, [topY, topY + 2.6], [0.07, 0.07], STEEL, { sides: 6 });
    [RED, GOLD, color(0x35c36b)].forEach((paint, i) => pile.box([3.24, 3.56], [topY + 2.6 - i * 0.36, topY + 2.9 - i * 0.36], [topZ - 0.3, topZ - 0.1], i === 2 ? paint : paint.clone().multiplyScalar(0.45), { shade: 1 }));

    // On the roof of the judges: a mast with a camera.
    const roof = FLOORS[3] + 0.6;
    pile.pillar(16.5, -1.5, [roof, roof + 3], [0.08, 0.05], STEEL, { sides: 6 });
    pile.box([16.2, 16.8], [roof + 2.9, roof + 3.2], [-1.7, -1.1], COAL);
    // Frames around the windows of the tower.
    for (const y of [FLOORS[1] + 1, FLOORS[2] + 1]) {
      pile.box([12.96, 20.04], [y - 0.08, y + 0.02], [1.98, 2.06], RED, { shade: 1 });
      pile.box([12.94, 13.02], [y - 0.08, y + 0.02], [-5, 2], RED, { shade: 1 });
    }

    // Skis in the snow in front of the hire shop, the hut at the top and the inn.
    const skis = (x: number, z: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const [px, paint] = [x + i * 0.42, TINTS[(i * 2 + Math.floor(x + 50)) % TINTS.length]];
        const y = groundHeight(px, z);
        for (const aside of [-0.06, 0.06]) pile.at(px + aside, y, z, 0.2, 1, 0.12 + chance(i, 1, 85) * 0.1).box([-0.045, 0.045], [-0.1, 1.7], [-0.015, 0.015], paint, { shade: 1 });
      }
      pile.at();
    };
    skis(-17.2, 14.9, 3);
    skis(14.4, -54.4, 5);
    skis(21.2, 49.6, 5);

    // The rope of the lift, and the posts the lamps of the hill hang on.
    for (const side of [-LIFT_LINE.half, LIFT_LINE.half]) {
      for (let z = LIFT_LINE.back; z < LIFT_LINE.front; z += 1.6) {
        const next = Math.min(LIFT_LINE.front, z + 1.6);
        pile.bar([LIFT_LINE.x + side, ropeHeight(z), z], [LIFT_LINE.x + side, ropeHeight(next), next], 0.035, COAL, 4);
      }
    }
    for (const [x, z] of MASTS) {
      const y = farHeight(x, z) - 1;
      const inward = x < 0 ? 1 : -1;
      pile.pillar(x, z, [y, y + 19], [0.36, 0.18], STEEL, { sides: 8 });
      for (let row = 0; row < 3; row++) {
        for (let column = -2; column <= 2; column++) {
          pile.box([x + inward * 0.3 - 0.1, x + inward * 0.3 + 0.1], [y + 17.2 + row * 0.8, y + 17.8 + row * 0.8], [z + column * 0.9 - 0.34, z + column * 0.9 + 0.34], this.light.lamps ? WHITE : STEEL, { shade: 1 });
        }
      }
    }
    // The posts of the big screen.
    for (const x of [-5, 5]) pile.pillar(x, 61.6, [-3, 12], [0.3, 0.3], DARK_STONE, { sides: 8 });
    pile.box([-6.6, 6.6], [6.8, 12.4], [61.3, 61.9], COAL);

    // Lines in the snow show where the cannon can be set up.
    for (const area of Object.values(SITE_AREAS)) {
      const paint = color(0xf28c3a);
      const dash = (x: number, z: number, isAlongX: boolean) => {
        const y = Math.max(groundHeight(x, z), groundHeight(x + (isAlongX ? 0.8 : 0), z + (isAlongX ? 0 : 0.8))) + 0.025;
        const [wide, deep] = isAlongX ? [0.8, 0.14] : [0.14, 0.8];
        pile.quad([x, y, z + deep], [x + wide, y, z + deep], [x + wide, y, z], [x, y, z], paint);
      };
      for (let x = area.left; x < area.right - 0.6; x += 1.3) for (const z of [area.back, area.front]) dash(x, z, true);
      for (let z = area.back; z < area.front - 0.6; z += 1.3) for (const x of [area.left, area.right]) dash(x, z, false);
    }
  }

  private hangSigns({ signs, pile }: HillThings): void {
    const text = pl.malinka.signs;
    const { a, b } = SITE_AREAS;
    // The letters of the two sites are painted into the snow and stand on boards beside it.
    for (const [letter, area, level] of [["A", a, 3], ["B", b, 0]] as const) {
      const [x, z] = [(area.left + area.right) / 2 - (letter === "B" ? -3.4 : 0), (area.back + area.front) / 2 + (letter === "B" ? 2.6 : -2.4)];
      const y = level + 0.03;
      signs.hang({ text: letter, paint: css(SNOW), letters: "#ee7a1c", shape: 1 }, [x - 1.5, y, z + 1.5], [x + 1.5, y, z + 1.5], [x + 1.5, y, z - 1.5], [x - 1.5, y, z - 1.5]);
    }
    const board = (letter: string, x: number, z: number, y: number, looks: "north" | "south" | "east" | "west") => {
      pile.at().pillar(x, z, [y - 0.3, y + 2.6], [0.05, 0.05], STEEL, { sides: 6 });
      signs.upright({ text: letter, paint: "#ee7a1c", letters: "#ffffff", shape: 1 }, x, y + 2.75, z + (looks === "north" ? -0.07 : looks === "south" ? 0.07 : 0), 0.8, 0.8, looks);
    };
    for (const looks of ["north", "south"] as const) {
      board("A", 33.6, -11.6, groundHeight(33.6, -11.6), looks);
      board("B", -35, -3, groundHeight(-35, -3), looks);
      board("A", 34.4, 31.8, 0, looks);
      board("B", -34.4, 31.8, 0, looks);
    }
    signs.upright({ text: text.judges, paint: css(RED), letters: "#ffffff", shape: 6 }, 16.5, FLOORS[2] - 0.35, 2.09, 5.4, 0.62, "south");
    signs.upright({ text: text.judges, paint: css(RED), letters: "#ffffff", shape: 6 }, 12.9, FLOORS[2] - 0.35, -1.5, 5.4, 0.62, "west");
    signs.upright({ text: text.coaches, paint: css(TINTS[1]), letters: "#ffffff", shape: 6 }, -14, 13.5, -10.98, 4.6, 0.7, "south");
    signs.upright({ text: text.inn, paint: "#6b4527", letters: "#ffe9b8", shape: 5 }, 26, 3.6, 50.32, 4.4, 0.8, "north");
    signs.upright({ text: text.inn, paint: "#6b4527", letters: "#ffe9b8", shape: 5 }, 26, 3.6, 56.48, 4.4, 0.8, "south");
    for (const [z, looks] of [[8.18, "north"], [17.82, "south"]] as const) signs.upright({ text: "MALINKA", paint: css(TINTS[1]), letters: "#ffffff", shape: 6 }, -31.5, 4.58, z, 4.8, 0.62, looks);
    signs.upright({ text: "MALINKA", paint: css(TINTS[1]), letters: "#ffffff", shape: 6 }, -31.5, 24.6, -49.38, 4.8, 0.62, "south");
    for (const [x, looks] of [[-TUNNEL_HALF - 0.27, "west"], [TUNNEL_HALF + 0.27, "east"]] as const) {
      signs.upright({ text: text.road[x < 0 ? 0 : 1], paint: "#1f7a46", letters: "#ffffff", shape: 5 }, x, 0.62, 27, 3.6, 0.72, looks);
      signs.upright({ text: "942", paint: "#f2c230", letters: "#1c1b19", shape: 1.8 }, x, 0.62, 30, 1.1, 0.6, looks);
    }
    signs.upright({ text: "META", paint: css(RED), letters: "#ffffff", shape: 4 }, 0, 4.5, 41.47, 3.6, 0.8, "north");
    signs.upright({ text: "META", paint: css(RED), letters: "#ffffff", shape: 4 }, 0, 4.5, 42.53, 3.6, 0.8, "south");
    for (const [x, z] of [[-37, 40], [37, 40]] as const) signs.upright({ text: "P", paint: "#2f6fc4", letters: "#ffffff", shape: 1 }, x, 2, z, 0.7, 0.7, "north");
    // The tower of the jump is the first thing one sees at the top.
    for (const [x, looks] of [[-4.17, "west"], [6.57, "east"]] as const) signs.upright({ text: "K 120", paint: css(RED), letters: "#ffffff", shape: 3, motif: "peaks" }, x, 23.4, -52, 7.8, 2.6, looks);
    signs.upright({ text: "MALINKA", paint: css(TINTS[1]), letters: "#ffffff", shape: 5, motif: "stripes" }, 1.2, 24, -59.17, 9, 1.8, "north");
    signs.upright({ text: pl.malinka.place, paint: "#ffffff", letters: css(RED), shape: 9 }, 0, 21.8, -46.94, 7.2, 0.8, "south");
  }

  /** An orange net around the field, so that one sees why one cannot go on. */
  private net(): THREE.Mesh {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("Canvas 2D is not available");
    pen.strokeStyle = "#ffffff";
    pen.lineWidth = 7;
    for (const at of [0, 32, 64]) {
      pen.beginPath();
      pen.moveTo(at, 0);
      pen.lineTo(at, 64);
      pen.moveTo(0, at);
      pen.lineTo(64, at);
      pen.stroke();
    }
    const texture = this.keep(new THREE.CanvasTexture(canvas));
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    const [places, pictures, index]: number[][] = [[], [], []];
    const tall = 2.5;
    const line = (x: number, z: number, long: number) => {
      const y = cornerHeight(x, z);
      const isRoad = z >= ROAD.back && z <= ROAD.front;
      places.push(x, y - 0.4, z, x, Math.max(y, isRoad ? 0 : y) + tall, z);
      pictures.push(long / 0.7, 0, long / 0.7, (tall + 0.4) / 0.7);
    };
    const { left, right, back, front } = FIELD;
    const corners = [[left + 1, back + 1], [right - 1, back + 1], [right - 1, front - 1], [left + 1, front - 1], [left + 1, back + 1]] as const;
    let long = 0;
    for (let i = 1; i < corners.length; i++) {
      const [[fromX, fromZ], [toX, toZ]] = [corners[i - 1], corners[i]];
      const steps = Math.max(Math.abs(toX - fromX), Math.abs(toZ - fromZ));
      for (let step = 0; step <= steps; step++) {
        const first = places.length / 3;
        line(fromX + ((toX - fromX) * step) / steps, fromZ + ((toZ - fromZ) * step) / steps, long + step);
        if (step > 0) index.push(first - 2, first, first - 1, first, first + 1, first - 1);
      }
      long += steps;
    }
    const shape = this.keep(new THREE.BufferGeometry());
    shape.setIndex(index);
    shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(pictures, 2));
    return new THREE.Mesh(shape, this.keep(new THREE.MeshBasicMaterial({ map: texture, color: color(0xf2822e), alphaTest: 0.5, side: THREE.DoubleSide })));
  }

  /** The houses of the valley with light in their windows, and a church between them. */
  private village(coat: THREE.Material): THREE.Mesh {
    const pile = new Pile();
    const roofs = [RED, DARK_WOOD, TINTS[1], TINTS[2]];
    for (let i = 0; i < 34; i++) {
      const [x, z] = [(chance(i, 1, 86) - 0.5) * 230, 78 + chance(i, 2, 86) * 78];
      const [wide, deep, tall] = [5 + chance(i, 3, 86) * 3, 5 + chance(i, 4, 86) * 2, 2.8 + chance(i, 5, 86) * 1.6];
      pile.at(x, farHeight(x, z) - 0.3, z, chance(i, 6, 86) * 3);
      const wall = [WHITE, color(0xf4e2c0), color(0xcf9f6c)][i % 3];
      pile.box([-wide / 2, wide / 2], [0, tall], [-deep / 2, deep / 2], wall);
      for (const side of [-1, 1]) {
        const [a, b] = side > 0 ? [-wide / 2 - 0.4, wide / 2 + 0.4] : [wide / 2 + 0.4, -wide / 2 - 0.4];
        pile.quad([a, tall - 0.2, side * (deep / 2 + 0.5)], [b, tall - 0.2, side * (deep / 2 + 0.5)], [b, tall + deep * 0.5, 0], [a, tall + deep * 0.5, 0], SNOW.clone().lerp(roofs[i % 4], 0.22));
        for (const at of [-0.28, 0.2]) pile.box([at * wide, at * wide + 0.9], [1.1, 2], [side * (deep / 2) - 0.02, side * (deep / 2) + 0.02], this.light.lamps ? LAMP : COAL, { shade: 1 });
        pile.face([side * (wide / 2), tall - 0.05, side * (deep / 2)], [side * (wide / 2), tall - 0.05, -side * (deep / 2)], [side * (wide / 2), tall + deep * 0.46, 0], wall);
      }
    }
    const [x, z] = [-44, 118];
    pile.at(x, farHeight(x, z) - 0.4, z, 0.3);
    pile.box([-4, 4], [0, 5.4], [-7, 7], WHITE);
    pile.box([-2.2, 2.2], [0, 12], [-10.6, -6.6], WHITE);
    pile.pillar(0, -8.6, [12, 20], [2.7, 0], RED, { sides: 8 });
    pile.quad([-4.6, 5.2, 7.2], [0, 9.6, 7.2], [0, 9.6, -7], [-4.6, 5.2, -7], SNOW);
    pile.quad([4.6, 5.2, -7], [0, 9.6, -7], [0, 9.6, 7.2], [4.6, 5.2, 7.2], SNOW);
    const mesh = new THREE.Mesh(this.keep(pile.build()), coat);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  // Trees -----------------------------------------------------------------------------------------------------

  private trees(coat: THREE.Material): THREE.InstancedMesh[] {
    const shape = this.keep(spruce());
    const plant = (places: readonly { x: number; y: number; z: number; tall: number; turn: number }[], castShadow: boolean) => {
      const mesh = new THREE.InstancedMesh(shape, coat, places.length);
      const tint = new THREE.Color();
      places.forEach(({ x, y, z, tall, turn }, i) => {
        const size = tall / 6.8;
        this.matrix.compose(this.place.set(x, y, z), this.turn.setFromAxisAngle(HillScenery.UP, turn), this.size.set(size * 0.92, size, size * 0.92));
        mesh.setMatrixAt(i, this.matrix);
        mesh.setColorAt(i, tint.setScalar(0.84 + ((i * 7) % 5) * 0.05));
      });
      mesh.castShadow = castShadow;
      mesh.computeBoundingSphere();
      return mesh;
    };
    const inside = SOLIDS.filter(({ is }) => is === "tree").map(({ left, right, back, front, top }) => {
      const [x, z] = [(left + right) / 2, (back + front) / 2];
      const y = groundHeight(x, z);
      // The twigs always begin above the heads, whatever the size of the tree.
      return { x, y, z, tall: Math.max(6.8, top - y), turn: x * 3 };
    });
    const outside: { x: number; y: number; z: number; tall: number; turn: number }[] = [];
    for (let i = 0; i < 1500 && outside.length < 430; i++) {
      const [x, z] = [(chance(i, 1, 87) - 0.5) * 230, -165 + chance(i, 2, 87) * 330];
      const away = Math.max(FIELD.left - x, x - FIELD.right, FIELD.back - z, z - FIELD.front);
      if (away < 1.6) continue;
      const isRoad = z > ROAD.back - 5 && z < ROAD.front + 5;
      // The forest is thick around the jump, and in the valley there are only a few trees.
      const isWanted = z > FIELD.front ? chance(i, 3, 87) < 0.12 : chance(i, 3, 87) < 1.05 - away / 110;
      if (isRoad || !isWanted) continue;
      outside.push({ x, y: farHeight(x, z) - 0.2, z, tall: 6.5 + chance(i, 4, 87) * 5, turn: i });
    }
    return [plant(inside, true), plant(outside, false)];
  }

  // Lamps -------------------------------------------------------------------------------------------------------

  /** In the evening the lamps glow. */
  private halos(): THREE.Group {
    const group = new THREE.Group();
    const texture = this.keep(softTexture(0.05));
    const soft = (tint: number, opacity: number) => this.keep(new THREE.SpriteMaterial({ map: texture, color: tint, blending: THREE.AdditiveBlending, transparent: true, opacity, depthWrite: false, fog: false }));
    const [big, small] = [soft(0xdfe9ff, 0.75), soft(0xffd98a, 0.5)];
    const glow = (material: THREE.SpriteMaterial, x: number, y: number, z: number, size: number) => {
      const sprite = new THREE.Sprite(material);
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(size);
      group.add(sprite);
    };
    for (const [x, z] of MASTS) glow(big, x + (x < 0 ? 0.6 : -0.6), farHeight(x, z) + 17.2, z, 13);
    for (const x of [-10, 0, 10]) glow(small, x, -1.4, 27, 5);
    for (const [x, y, z] of [[-31.5, 3.6, 13], [-31.5, 23.8, -54], [26, 2, 49.6], [28.4, 14.8, -29], [16.5, 12, 2.6]]) glow(small, x, y, z, 6);
    return group;
  }

  // What moves ----------------------------------------------------------------------------------------------------

  private hangChairs(coat: THREE.Material): THREE.InstancedMesh {
    const pile = new Pile();
    pile.bar([0, 0, 0], [0, -HANGER + 0.9, -0.1], 0.035, STEEL, 5);
    pile.bar([-0.72, -HANGER + 0.9, -0.1], [0.72, -HANGER + 0.9, -0.1], 0.035, STEEL, 5);
    for (const x of [-0.72, 0.72]) pile.bar([x, -HANGER + 0.9, -0.1], [x, -HANGER, 0.05], 0.03, STEEL, 5);
    pile.box([-0.72, 0.72], [-HANGER - 0.06, -HANGER + 0.02], [-0.1, 0.42], DARK_WOOD, { top: TINTS[1] });
    pile.box([-0.72, 0.72], [-HANGER + 0.1, -HANGER + 0.62], [-0.16, -0.1], TINTS[1]);
    const chairs = new THREE.InstancedMesh(this.keep(pile.build()), coat, CHAIR_COUNT);
    chairs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    chairs.frustumCulled = false;
    this.group.add(chairs);
    const wheel = new Pile();
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2];
      const radius = LIFT_LINE.half;
      wheel.bar([Math.sin(a) * radius, 0, Math.cos(a) * radius], [Math.sin(b) * radius, 0, Math.cos(b) * radius], 0.08, RED, 5);
      if (i % 4 === 0) wheel.bar([0, 0, 0], [Math.sin(a) * radius, 0, Math.cos(a) * radius], 0.06, STEEL, 5);
    }
    const ring = this.keep(wheel.build());
    for (const z of [LIFT_LINE.front, LIFT_LINE.back]) {
      const mesh = new THREE.Mesh(ring, coat);
      mesh.position.set(LIFT_LINE.x, ropeHeight(z) + 0.02, z);
      this.wheels.push(mesh);
      this.group.add(mesh);
    }
    return chairs;
  }

  /** The creatures of the villages have come to watch. They sit on the upper steps of both stands. */
  private seatCrowd(): void {
    const steps = SOLIDS.filter(({ is, tint }) => is === "stand" && tint >= 1);
    for (const { left, right, back, front, top } of steps) {
      const isWest = right < 0;
      for (let z = back + 0.6; z < front - 0.4; z += 1.05) {
        const luck = chance(Math.round(z * 10), Math.round(left), 88);
        if (luck > 0.86) continue;
        this.seats.push({ x: isWest ? left + 0.62 : right - 0.62, y: top, z: z + luck * 0.2, turn: isWest ? Math.PI / 2 : -Math.PI / 2, hue: CREATURE_COLORS[Math.floor(luck * 97) % CREATURE_COLORS.length], late: luck * 6 });
      }
    }
  }

  private raiseFlags(): void {
    const material = this.keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const pile = new Pile();
    const stripes: [THREE.Color, THREE.Color][] = [[WHITE, RED], [TINTS[1], WHITE], [TINTS[3], RED], [WHITE, RED], [TINTS[2], WHITE], [WHITE, RED]];
    stripes.forEach(([up, down], i) => {
      const x = -12.5 + i * 5;
      pile.pillar(x, 57.2, [-0.2, 6.4], [0.06, 0.04], STEEL, { sides: 6 });
      const cloth = new Pile();
      const parts = 6;
      for (let part = 0; part < parts; part++) {
        const [a, b] = [(part / parts) * 1.9, ((part + 1) / parts) * 1.9];
        const [wa, wb] = [Math.sin(a * 2.6) * 0.16 * a, Math.sin(b * 2.6) * 0.16 * b];
        cloth.quad([a, -0.6, wa], [b, -0.6, wb], [b, 0, wb], [a, 0, wa], up);
        cloth.quad([a, -1.2, wa], [b, -1.2, wb], [b, -0.6, wb], [a, -0.6, wa], down);
      }
      const flag = new THREE.Mesh(this.keep(cloth.build()), material);
      flag.position.set(x + 0.05, 6.3, 57.2);
      this.flags.push(flag);
      this.group.add(flag);
    });
    const poles = new THREE.Mesh(this.keep(pile.build()), material);
    poles.matrixAutoUpdate = false;
    this.group.add(poles);
  }

  /** The crowd jumps for joy. */
  cheer(strength = 1): void {
    this.joy = Math.min(1.6, this.joy + strength);
  }

  get cheering(): number {
    return Math.min(1, this.joy);
  }

  /** `turned` is how far the rope has come, in metres; `near` are figures the creatures make room for. */
  draw(dt: number, clock: number, turned: number, near: readonly Spot[]): void {
    this.joy = Math.max(0, this.joy - dt * 0.42);
    for (let i = 0; i < CHAIR_COUNT; i++) {
      const { x, y, z, turn } = chairAt(turned + i * CHAIR_GAP);
      this.turn.setFromAxisAngle(HillScenery.UP, turn);
      this.chairs.setMatrixAt(i, this.matrix.compose(this.place.set(x, y, z), this.turn, this.size.set(1, 1, 1)));
    }
    this.chairs.instanceMatrix.needsUpdate = true;
    for (const wheel of this.wheels) wheel.rotation.y = -turned / LIFT_LINE.half;
    this.flags.forEach((flag, i) => {
      flag.rotation.y = 0.3 + Math.sin(clock * 1.7 + i * 1.3) * 0.28;
      flag.scale.z = 1 + Math.sin(clock * 5 + i) * 0.7;
    });
    this.crowd.begin();
    for (const { x, y, z, turn, hue, late } of this.seats) {
      if (near.some((spot) => Math.abs(spot.x - x) < 1.3 && Math.abs(spot.z - z) < 1.3)) continue;
      const lively = 0.12 + this.joy * 0.9;
      const hop = Math.abs(Math.sin(clock * (4 + this.joy * 3) + late)) * 0.36 * lively;
      this.crowd.add({ x, y: y + hop, z, scale: 0.62, turn: turn + Math.sin(clock * 0.9 + late) * 0.3, stride: this.joy > 0.2 ? clock * 10 + late : 0 }, hue);
    }
    this.crowd.end();
  }

  dispose(): void {
    this.group.removeFromParent();
    this.chairs.dispose();
    for (const item of this.disposables) item.dispose();
  }
}

/** The four masts with lamps stand outside of the field. */
const MASTS: readonly (readonly [x: number, z: number])[] = [[-48.5, -16], [48.5, -16], [-48.5, 38], [48.5, 38]];
