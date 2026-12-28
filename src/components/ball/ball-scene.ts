import * as THREE from "three";
import { HEAD_TOP } from "@/components/people/avatar-model";
import { People, type Figure } from "@/components/people/people";
import { CREATURE_COLORS, CreatureBatch } from "@/components/shared/creature-figure";
import { LabelLayer } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import { ACT_SECONDS } from "@/lib/avatar-moves";
import type { Look } from "@/lib/avatar";
import { shareOf } from "@/lib/film-shots";
import { FILM_SECONDS } from "@/lib/films";
import { BEAT_SECONDS, onBeat, spotAt, type DanceId, type Dancers } from "@/lib/ball";

const TILE = 0.95;
const TILES = { left: -7, right: 7, back: -7, front: 6 };
/** Two sets of colours that take turns on the floor. */
const FLOOR = [[0xffd9ec, 0xe3ccff], [0xffb3d9, 0xbfe6ff], [0xffe3a8, 0xffc2e2], [0xc9b2ff, 0xb8f2e6]].map((pair) => pair.map((hex) => new THREE.Color(hex)));
const STARS = [0xffd75e, 0xff8fc7, 0x9fe3ff, 0xc9a4ff].map((hex) => new THREE.Color(hex));
const GOLD = 0xf3c14b;

/** Somebody at the ball. */
export interface Dancer {
  who: number;
  spot: number;
  name: string;
  look: Look;
}

interface Star {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  age: number;
  hue: THREE.Color;
}

/** The hall of the ball: a floor that lights up with the music, a chandelier, and creatures who dance along. */
export class BallScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(44, 1, 0.3, 60);
  private readonly labels: LabelLayer;
  private readonly people: People;
  private readonly creatures: CreatureBatch;
  private readonly floor: PartBatch;
  private readonly bits: PartBatch;
  private readonly hall = new THREE.Group();
  private readonly chandelier = new THREE.Group();
  private readonly dances = new Map<number, { id: DanceId; seconds: number; waiting: boolean }>();
  private stars: Star[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private beat = -1;
  /** How exactly the last picture was on a beat, see `onBeat`. */
  beatNow = 0;
  private readonly disposables: { dispose(): void }[] = [];
  /** Seconds since the doors have opened. */
  private age = 0;

  constructor(
    canvas: HTMLCanvasElement,
    labelCanvas: HTMLCanvasElement,
    /** The camera comes down from the chandelier. Meanwhile one can dance already. */
    private readonly isOpening: boolean
  ) {
    this.labels = new LabelLayer(labelCanvas, this.camera);
    this.renderer = this.keep(new THREE.WebGLRenderer({ canvas, antialias: true }));
    this.renderer.shadowMap.enabled = true;
    this.scene.background = new THREE.Color(0x7b3f98);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xffb8de, 2));
    const lamp = this.keep(new THREE.DirectionalLight(0xfff1d6, 1.6));
    lamp.position.set(2.5, 9, 6);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.bias = -0.002;
    Object.assign(lamp.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, far: 24 });
    this.scene.add(lamp);
    const count = (TILES.right - TILES.left + 1) * (TILES.front - TILES.back + 1);
    this.floor = this.keep(new PartBatch(new THREE.BoxGeometry(TILE * 0.97, 0.1, TILE * 0.97), new THREE.MeshLambertMaterial(), count, false));
    this.floor.mesh.receiveShadow = true;
    this.bits = this.keep(new PartBatch(starShape(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 160, false));
    this.scene.add(this.floor.mesh, this.bits.mesh, this.hall, this.chandelier);
    this.people = this.keep(new People(this.scene));
    this.creatures = this.keep(new CreatureBatch(this.scene, 10));
    this.furnish();
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private add(parent: THREE.Object3D, shape: THREE.BufferGeometry, hex: number, [x, y, z]: [number, number, number], glows = false): void {
    const material = this.keep(glows ? new THREE.MeshBasicMaterial({ color: hex }) : new THREE.MeshLambertMaterial({ color: hex }));
    const mesh = new THREE.Mesh(this.keep(shape), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
  }

  private furnish(): void {
    const { hall, chandelier } = this;
    this.add(hall, new THREE.BoxGeometry(18, 9, 0.3), 0xffc4e1, [0, 4.4, -7.2]);
    this.add(hall, new THREE.BoxGeometry(18, 0.5, 0.5), GOLD, [0, 0.3, -7]);
    this.add(hall, new THREE.BoxGeometry(18, 0.35, 0.5), GOLD, [0, 6.6, -7]);
    for (const x of [-4.5, -1.5, 1.5, 4.5]) {
      // A tall window with the night behind it, and curtains.
      this.add(hall, new THREE.PlaneGeometry(1.5, 3), 0x3b2f7d, [x, 3, -7.02], true);
      this.add(hall, new THREE.CircleGeometry(0.75, 20, 0, Math.PI), 0x3b2f7d, [x, 4.5, -7.02], true);
      for (const [dx, y] of [[-0.35, 3.8], [0.3, 4.6], [0.15, 2.6], [-0.2, 4.9]]) this.add(hall, new THREE.CircleGeometry(0.05, 6), 0xfff3b0, [x + dx, y, -7], true);
      for (const side of [-1, 1]) this.add(hall, new THREE.CylinderGeometry(0.16, 0.26, 3.5, 10), 0xe0569f, [x + side * 0.85, 3, -6.9]);
    }
    for (const x of [-6, -3, 0, 3, 6]) {
      this.add(hall, new THREE.CylinderGeometry(0.3, 0.34, 6.2, 14), 0xffffff, [x, 3.3, -6.7]);
      this.add(hall, new THREE.CylinderGeometry(0.46, 0.4, 0.3, 14), GOLD, [x, 6.3, -6.7]);
      this.add(hall, new THREE.CylinderGeometry(0.42, 0.48, 0.3, 14), GOLD, [x, 0.3, -6.7]);
    }
    // Balloons in the corners.
    for (const [x, y, z, hex] of [[-4.4, 2.3, -4.6, 0xff8fc7], [-3.9, 2.9, -4.9, 0x9fe3ff], [-4.8, 3.1, -5, 0xffd75e], [4.4, 2.4, -4.6, 0xc9a4ff], [3.9, 3, -4.9, 0xffd75e], [4.8, 3.2, -5, 0xff8fc7]] as const) {
      this.add(hall, new THREE.SphereGeometry(0.4, 14, 12).scale(1, 1.2, 1), hex, [x, y, z]);
      this.add(hall, new THREE.CylinderGeometry(0.012, 0.012, y, 4), 0xffffff, [x, y / 2, z]);
    }
    // Low enough to be seen on an upright phone.
    chandelier.position.set(0, 3.95, -4.3);
    this.add(chandelier, new THREE.CylinderGeometry(0.04, 0.04, 3, 6), GOLD, [0, 1.6, 0]);
    this.add(chandelier, new THREE.TorusGeometry(1.25, 0.07, 8, 28).rotateX(Math.PI / 2), GOLD, [0, 0, 0]);
    this.add(chandelier, new THREE.TorusGeometry(0.7, 0.06, 8, 22).rotateX(Math.PI / 2), GOLD, [0, 0.45, 0]);
    this.add(chandelier, new THREE.SphereGeometry(0.22, 14, 12), 0xfff3b0, [0, 0, 0], true);
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      this.add(chandelier, new THREE.SphereGeometry(0.11, 10, 8), 0xfffbe0, [Math.sin(angle) * 1.25, 0.16, Math.cos(angle) * 1.25], true);
      this.add(chandelier, new THREE.OctahedronGeometry(0.1).scale(0.7, 1.6, 0.7), 0xcdf3ff, [Math.sin(angle) * 1.25, -0.26, Math.cos(angle) * 1.25], true);
    }
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.labels.resize(width, height, ratio);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.placeCamera();
  }

  private placeCamera(): void {
    // On an upright phone the eye steps back until everybody fits, and the buttons below cover only the floor.
    const isUpright = this.camera.aspect < 1;
    const share = this.isOpening ? shareOf(this.age, 0.5, FILM_SECONDS.ball) : 1;
    const mix = (from: number, to: number) => from + (to - from) * share;
    const bow = Math.sin(share * Math.PI) * 2.4;
    this.camera.position.set(mix(1.6, 0) + bow, mix(5.4, isUpright ? 3.6 : 2.6), mix(0.4, isUpright ? 9.6 : 7.4));
    this.camera.lookAt(0, mix(3.9, isUpright ? 0.35 : 0.75), mix(-4.3, isUpright ? -0.4 : -0.6));
    this.camera.updateMatrixWorld();
  }

  /** Somebody begins a dance; it starts with the next beat, so that it always goes with the music. */
  dance(who: number, id: DanceId): void {
    this.dances.set(who, { id, seconds: 0, waiting: true });
  }

  /** Stars for somebody who has hit the beat. */
  cheer(spot: number, count: number): void {
    const { x, z } = spotAt(spot);
    for (let i = 0; i < count && this.stars.length < 160; i++) {
      this.stars.push({ x, y: 1.1, z, vx: (Math.random() - 0.5) * 3.2, vy: 2 + Math.random() * 2.4, age: 0, hue: STARS[i % STARS.length] });
    }
  }

  /** One picture. `seconds` is how long the music has been playing. */
  draw(dancers: readonly Dancer[], me: number, seconds: number, dt: number): void {
    const beats = seconds / BEAT_SECONDS;
    const beat = Math.floor(beats);
    const isNew = beat !== this.beat;
    this.beat = beat;
    this.beatNow = onBeat(seconds);
    const pulse = 1 - (beats - beat);

    this.floor.begin();
    const colors = FLOOR[Math.floor(beat / 4) % FLOOR.length];
    for (let column = TILES.left; column <= TILES.right; column++) {
      for (let row = TILES.back; row <= TILES.front; row++) {
        const lit = (((column + row + beat) % 2) + 2) % 2;
        this.matrix.makeTranslation(column * TILE, -0.05, row * TILE);
        this.floor.add(this.matrix, colors[lit]);
      }
    }
    this.floor.end();
    this.chandelier.rotation.y = seconds * 0.35;
    this.age += dt;
    if (this.isOpening && this.age < FILM_SECONDS.ball + 0.2) this.placeCamera();

    this.creatures.begin();
    [[-3.3, -3.4], [3.3, -3.4], [-2.6, -5], [2.6, -5], [-0.9, -5.4], [0.9, -5.4]].forEach(([x, z], i) => {
      const hop = Math.abs(Math.sin((beats + (i % 2) * 0.5) * Math.PI)) * 0.32;
      const turn = Math.sin(beats * Math.PI * 0.5 + i) * 0.6;
      this.creatures.add({ x, y: hop, z, scale: 0.75, turn, stride: 0 }, CREATURE_COLORS[i % CREATURE_COLORS.length]);
    });
    this.creatures.end();

    const figures = dancers.map(({ who, spot, name, look }): Figure => {
      const dance = this.dances.get(who);
      if (dance?.waiting && isNew) dance.waiting = false;
      if (dance && !dance.waiting && (dance.seconds += dt) >= ACT_SECONDS[dance.id]) this.dances.delete(who);
      const act = dance && !dance.waiting ? { id: dance.id, seconds: dance.seconds } : null;
      // In between everybody bobs up and down a little.
      const bounce = act ? 0 : Math.abs(Math.sin((beats + (spot % 2) * 0.5) * Math.PI)) * 0.14;
      return { who, name, look, ...spotAt(spot), heading: 0, speed: 0, act, emote: null, tool: "wand", bounce };
    });
    this.people.draw(figures, dt, seconds, 1);
    this.drawStars(dt);
    this.renderer.render(this.scene, this.camera);

    this.labels.begin();
    for (const { who, name, x, z } of figures) {
      const at = this.labels.project(x, HEAD_TOP + 0.3 + this.people.liftOf(who), z);
      if (who === me) this.labels.write("⭐", at, 22 + pulse * 5, "#1c1b19", null);
      else this.labels.write(name, at, 14, "#1c1b19", "rgba(255, 255, 255, 0.85)");
    }
  }

  private drawStars(dt: number): void {
    this.bits.begin();
    const [place, size] = [new THREE.Vector3(), new THREE.Vector3()];
    this.stars = this.stars.filter((star) => {
      star.age += dt;
      if (star.age > 1.1) return false;
      star.vy -= 4.5 * dt;
      star.x += star.vx * dt;
      star.y += star.vy * dt;
      this.turn.setFromEuler(this.euler.set(0, 0, star.age * 5 + star.vx));
      this.bits.add(this.matrix.compose(place.set(star.x, star.y, star.z + 0.4), this.turn, size.setScalar(0.24 * (1.1 - star.age))), star.hue);
      return true;
    });
    this.bits.end();
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }
}

/** A flat star with five points. */
function starShape(): THREE.BufferGeometry {
  const outline = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const [radius, angle] = [i % 2 ? 0.42 : 1, (i / 10) * Math.PI * 2 + Math.PI / 2];
    const [x, y] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  return new THREE.ShapeGeometry(outline);
}

/** Everybody at the ball, with the names of those whom the device knows. */
export function dancersOf(dancers: Dancers, known: (who: number) => { name: string; look: Look } | null): Dancer[] {
  return dancers.flatMap(([who, spot]) => {
    const person = known(who);
    return person ? [{ who, spot, name: person.name, look: person.look }] : [];
  });
}
