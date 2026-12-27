import * as THREE from "three";
import { HAZE } from "@/components/cave/cave-sky";
import { LiftCabin } from "@/components/cave/lift-cabin";
import { People, type Figure } from "@/components/people/people";
import { CREATURE_COLORS, CreatureBatch } from "@/components/shared/creature-figure";
import { Sparks } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import { crystal, cut } from "@/components/theme/shapes";
import { color, hue } from "@/components/theme/theme";
import { BuildingField, put } from "@/components/village/building-parts";
import type { MoveId } from "@/lib/avatar-moves";
import type { Look } from "@/lib/avatar";
import { DANCE_SECONDS } from "@/lib/ball";
import { chance } from "@/lib/cave-hills";
import { JOLTS, paceAt, shakeAt, sunkAt } from "@/lib/lift-ride";

/** How far the walls run past the lift during the whole ride. */
const TRAVEL = 58;
/** The rough wall is made of rows of stones, each so high. */
const ROW = 1.1;
const ROWS = 14;
/** Where a stone is in its row: seven behind the lift and three on each side. */
const STONES = [
  ...Array.from({ length: 7 }, (_, i) => ({ x: (i - 3) * 1.12, z: -3 })),
  ...[-1, 1].flatMap((side) => [-1.7, -0.5, 0.7].map((z) => ({ x: side * 3.3, z }))),
];
/** On a wide screen one sees the earth beside the shaft as if it was cut open. */
const BESIDE = [-1, 1].flatMap((side) => Array.from({ length: 7 }, (_, i) => ({ x: side * (4.3 + i * 1.12), z: 0.5 })));
/** The colours of the earth, from the village down to the cave. */
const EARTH = [0x8a6240, 0xb0704a, 0x8b8da0, 0x7466a6, 0x5a86b8].map(color);
const NUGGETS = [0xf6c945, 0x7fe3ff, 0xff9fd4, 0xb8f07f].map((hex) => new THREE.Color(hex));
const GOLD = color(0xf0b32e);
const LIGHT = new THREE.Color(0xffe7a8);
/** Between two beams of the shaft, each with a lamp. */
const BEAMS = 5.4;
const STREAKS = 26;
const WAITING_PACE = 10;
/** The figure is the star of the film, so it is a little bigger there. */
const CLOSE_UP = 1.5;

/** Things that lie in the earth, and at which part of the way one sees them. */
const FINDS: readonly { at: number; build: (group: THREE.Group) => void }[] = [
  {
    // Carrots from the fields above.
    at: 0.1,
    build: (group) => {
      for (const [x, y, size] of [[-1.5, 0.3, 1], [-0.5, 0, 1.25], [0.7, 0.4, 0.9], [1.6, 0.1, 1.1]]) {
        put(group, "cone", "orange", [x, y, 0], [0.42 * size, 1.1 * size, 0.42 * size], [Math.PI, 0, 0.1 * x]);
        put(group, "ball", "green", [x, y + 0.62 * size, 0], [0.4 * size, 0.24 * size, 0.4 * size]);
      }
    },
  },
  {
    // The skull of a dinosaur.
    at: 0.36,
    build: (group) => {
      put(group, "ball", "white", [0.3, 0.1, 0], [1.7, 1.25, 0.9]);
      put(group, "box", "white", [-0.95, -0.1, 0.05], [1.5, 0.6, 0.7]);
      put(group, "box", "white", [-0.8, -0.68, 0.05], [1.5, 0.22, 0.6], [0, 0, -0.16]);
      put(group, "ball", "coal", [0.28, 0.26, 0.42], [0.46, 0.46, 0.3]);
      put(group, "ball", "coal", [-1.45, 0.06, 0.36], [0.18, 0.18, 0.2]);
      for (let i = 0; i < 6; i++) put(group, "cone", "white", [-1.6 + i * 0.25, -0.47, 0.28], [0.18, 0.26, 0.18], [Math.PI, 0, 0]);
    },
  },
  {
    // A chest somebody has forgotten.
    at: 0.56,
    build: (group) => {
      put(group, "box", "wood", [0, -0.2, 0], [1.9, 0.85, 0.9]);
      put(group, "box", "wood", [0, 0.72, -0.4], [1.9, 0.75, 0.16], [-0.35, 0, 0]);
      for (const x of [-0.75, 0.75]) put(group, "box", "gold", [x, -0.2, 0.03], [0.16, 0.9, 0.92]);
      for (const [x, y, z] of [[-0.5, 0.3, 0.1], [0, 0.42, 0], [0.5, 0.3, 0.12], [0.2, 0.32, 0.3], [-0.25, 0.3, 0.3]]) put(group, "ball", "gold", [x, y, z], [0.46, 0.34, 0.4]);
      put(group, "ball", "pink", [0.62, 0.42, 0.25], [0.24, 0.24, 0.24]);
      put(group, "ball", "water", [-0.62, 0.44, 0.2], [0.26, 0.26, 0.26]);
    },
  },
  {
    // Mushrooms with little lights.
    at: 0.86,
    build: (group) => {
      for (const [x, tall, wide] of [[-1.5, 0.9, 1], [-0.4, 0.6, 0.7], [0.6, 1.15, 1.2], [1.6, 0.7, 0.8]]) {
        put(group, "cylinder", "white", [x, tall / 2 - 0.6, 0], [0.24, tall, 0.24]);
        put(group, "ball", x > 0 ? "violet" : "pink", [x, tall - 0.55, 0], [wide, wide * 0.6, wide]);
        put(group, "ball", "gold", [x + 0.16, tall - 0.34, 0.3], [0.14, 0.14, 0.14]);
      }
    },
  },
];
/** Creatures that live in the earth and wave, with their little caves. */
const DENS = [{ at: 0.22, x: 1.5 }, { at: 0.47, x: -1.5 }, { at: 0.72, x: 1.4 }];

/** What the figure does on the way: it waves goodbye and throws up its arms when it goes down fast. */
const JOY: readonly { from: number; id: MoveId; long: number }[] = [
  { from: 0.15, id: "wave", long: 1.8 },
  { from: 2.6, id: "clap", long: DANCE_SECONDS },
  { from: 2.6 + DANCE_SECONDS, id: "clap", long: DANCE_SECONDS },
];

/** The film of the ride: the lift from the front, with the earth running past behind it. */
export class LiftScene {
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.2, 60);
  private readonly scene = new THREE.Scene();
  private readonly cabin: LiftCabin;
  private readonly people: People;
  private readonly creatures: CreatureBatch;
  private readonly sparks: Sparks;
  private readonly stones: PartBatch;
  private readonly nuggets: PartBatch;
  private readonly beams: PartBatch;
  private readonly bulbs: PartBatch;
  private readonly streaks: PartBatch;
  private readonly field: BuildingField;
  private readonly finds = FINDS.map(({ at, build }) => {
    const group = new THREE.Group();
    build(group);
    return { at, group };
  });
  private readonly lamp = new THREE.PointLight(hue(0xffd9a0), 26, 16, 1.6);
  private readonly glow = new THREE.DirectionalLight(LIGHT, 0);
  private readonly dark = new THREE.Color(hue(0x2b2036));
  private readonly backdrop = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly disposables: { dispose(): void }[] = [];
  private last = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.scene.background = this.backdrop;
    this.scene.fog = new THREE.Fog(this.backdrop, 8, 19);
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0x8a7a6a), 1.15));
    const front = new THREE.DirectionalLight(0xffffff, 0.9);
    front.position.set(-2, 5, 8);
    this.lamp.position.set(0, 2.4, 0.5);
    this.glow.position.set(0.5, -6, 3);
    this.scene.add(front, this.lamp, this.glow, this.glow.target);
    this.cabin = this.keep(new LiftCabin(this.scene));
    this.people = this.keep(new People(this.scene));
    this.creatures = this.keep(new CreatureBatch(this.scene, DENS.length));
    this.sparks = this.keep(new Sparks(this.scene));
    this.field = this.keep(new BuildingField(this.scene, 80));
    const batch = (shape: THREE.BufferGeometry, material: THREE.Material, count: number) => {
      const item = this.keep(new PartBatch(shape, material, count, false));
      this.scene.add(item.mesh);
      return item;
    };
    this.stones = batch(cut(new THREE.IcosahedronGeometry(0.82, 0)), new THREE.MeshLambertMaterial(), ROWS * (STONES.length + BESIDE.length));
    this.nuggets = batch(crystal(0.5, 0.75), new THREE.MeshBasicMaterial(), 120);
    this.beams = batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 24);
    this.bulbs = batch(new THREE.SphereGeometry(0.2, 12, 9), new THREE.MeshBasicMaterial(), 6);
    this.streaks = batch(new THREE.BoxGeometry(0.03, 1.8, 0.03), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false }), STREAKS);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private get isWide(): boolean {
    return this.camera.aspect > 1;
  }

  private put(batch: PartBatch, x: number, y: number, z: number, sizes: [number, number, number], tint: THREE.Color, turn = 0): void {
    this.turn.setFromEuler(this.euler.set(turn, turn * 1.7, turn * 0.6));
    batch.add(this.matrix.compose(this.place.set(x, y, z), this.turn, this.size.set(...sizes)), tint);
  }

  /**
   * One picture of the film. `seconds` counts from its beginning, and `clock` never stands still. As long as
   * the cave is not ready the lift goes on and on, and `waited` tells for how many seconds.
   */
  draw(look: Look, seconds: number, waited: number, clock: number, dt: number): void {
    const sunk = sunkAt(seconds);
    const gone = sunk * TRAVEL + waited * WAITING_PACE;
    const pace = paceAt(seconds);
    this.drawEarth(gone);
    this.drawFinds(gone, clock);

    this.streaks.begin();
    for (let i = 0; i < STREAKS && pace > 0.25; i++) {
      const x = (chance(i, 1, 90) * 2 - 1) * 2.7;
      const y = ((chance(i, 2, 90) * 14 + clock * 26 * pace) % 14) - 6;
      this.put(this.streaks, x, y, chance(i, 3, 90) * 3.4 - 2.4, [1, pace, 1], LIGHT);
    }
    this.streaks.end();

    for (const { at, force } of JOLTS) {
      if (this.last >= at || seconds < at) continue;
      for (const x of [-1.5, 1.5]) this.sparks.burst(x, 1.4 + force, 1.4, GOLD, Math.round(26 * force), 4.5);
      this.sparks.burst(0, 2.9, 0.6, EARTH[Math.min(EARTH.length - 1, Math.floor(sunk * EARTH.length))], 14, 1.6);
    }
    this.last = seconds;

    const shake = shakeAt(seconds);
    const [swayX, swayY] = [Math.sin(clock * 47) + Math.sin(clock * 31.7), Math.sin(clock * 53) + Math.sin(clock * 37.3)];
    this.cabin.place(swayX * shake * 0.03, swayY * shake * 0.035, 0, 0, 0);
    const joy = JOY.find(({ from, long }) => seconds >= from && seconds < from + long);
    const figure: Figure = {
      who: 0,
      name: "",
      look,
      x: 0,
      y: Math.max(0, shake * 0.16 * Math.abs(swayY)),
      z: 0.15,
      heading: Math.sin(clock * 0.9) * 0.3,
      speed: 0,
      act: joy ? { id: joy.id, seconds: seconds - joy.from } : null,
      emote: null,
      tool: "pickaxe",
    };
    this.people.draw([figure], dt, clock, CLOSE_UP);
    this.sparks.draw(dt);

    // It gets light from below when the cave comes closer.
    const dawn = Math.max(0, (sunk - 0.8) / 0.2);
    this.glow.intensity = dawn * dawn * 3.4;
    this.backdrop.copy(this.dark).lerp(HAZE, dawn * dawn);
    this.camera.position.set(swayX * shake * 0.07, 1.75 + swayY * shake * 0.09, 7.6);
    this.camera.lookAt(0, 1.55 - dawn * 0.4, 0);
    this.camera.rotateZ(swayX * shake * 0.012);
    this.renderer.render(this.scene, this.camera);
  }

  private drawEarth(gone: number): void {
    this.stones.begin();
    this.nuggets.begin();
    const first = Math.floor((gone - 6) / ROW);
    const stones = this.isWide ? [...STONES, ...BESIDE] : STONES;
    for (let row = first; row < first + ROWS; row++) {
      const y = gone - row * ROW;
      const deep = Math.min(1, Math.max(0, (row * ROW) / TRAVEL));
      const layer = deep * (EARTH.length - 1);
      const from = Math.min(EARTH.length - 2, Math.floor(layer));
      const tint = new THREE.Color();
      stones.forEach(({ x, z }, i) => {
        const luck = chance(row + 50, i, 91);
        // The layers change over from one to the next, stone by stone.
        tint.copy(EARTH[Math.min(EARTH.length - 1, from + (layer - from > luck ? 1 : 0))]).multiplyScalar(0.82 + luck * 0.36);
        const aside = (row % 2) * 0.5;
        const isInFront = i >= 7 && i < STONES.length;
        const [atX, atZ] = isInFront ? [x, z + aside] : [x + aside, z];
        this.put(this.stones, atX, y, atZ, [0.95, 0.85, 0.9], tint, luck * 6);
        if (deep > 0.3 && luck > 0.86) {
          const shine = deep < 0.55 ? NUGGETS[0] : NUGGETS[1 + (i % 3)];
          this.put(this.nuggets, isInFront ? atX * 0.86 : atX, y + 0.2, atZ + 0.75, [1, 1, 1], shine, luck * 9);
        }
      });
    }
    this.stones.end();
    this.nuggets.end();

    this.beams.begin();
    this.bulbs.begin();
    const wood = color(0x7a5638);
    let closest = Infinity;
    const next = Math.floor((gone - 7) / BEAMS);
    for (let i = next; i < next + 4; i++) {
      const y = gone - i * BEAMS;
      this.put(this.beams, 0, y, -2, [6.4, 0.34, 0.3], wood);
      for (const x of [-2.35, 2.35]) this.put(this.beams, x, y - BEAMS / 2, -1.95, [0.3, BEAMS, 0.3], wood);
      for (const x of [-1.75, 1.75]) this.put(this.bulbs, x, y - 0.34, -1.75, [1, 1, 1], LIGHT);
      closest = Math.min(closest, Math.abs(y - 1.6));
    }
    this.beams.end();
    this.bulbs.end();
    // Every lamp that comes past throws its light into the lift.
    this.lamp.intensity = 15 + 26 * Math.max(0, 1 - closest / 2.4);
  }

  private drawFinds(gone: number, clock: number): void {
    this.field.begin();
    for (const [i, { at, group }] of this.finds.entries()) {
      const y = gone - at * TRAVEL;
      if (Math.abs(y) > 9) continue;
      // Beside the shaft there is more room for them, first on one side and then on the other.
      if (this.isWide) group.position.set(i % 2 ? -5.6 : 5.6, y + 1.2, 1.5);
      else group.position.set(0, y + 1.2, -1.75);
      group.updateMatrixWorld(true);
      this.field.add(group);
    }
    this.creatures.begin();
    for (const [i, { at, x }] of DENS.entries()) {
      const y = gone - at * TRAVEL;
      if (Math.abs(y) > 9) continue;
      const hop = Math.abs(Math.sin(clock * 8 + i)) * 0.16;
      this.creatures.add({ x, y: y + hop, z: -1.55, scale: 0.8, turn: Math.sin(clock * 5 + i) * 0.35 - x * 0.2, stride: clock * 9 }, CREATURE_COLORS[(i * 2 + 1) % CREATURE_COLORS.length]);
    }
    this.creatures.end();
    this.field.end();
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }
}
