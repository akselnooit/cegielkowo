import * as THREE from "three";
import { FightMemory, type FightReplay } from "@/components/arena/fight-replay";
import { StrikeShow } from "@/components/arena/strike-show";
import { blockMaterial } from "@/components/cave/block-material";
import { tileTexture, type Side } from "@/components/cave/block-tiles";
import { CaveEye } from "@/components/cave/cave-eye";
import type { CaveLand } from "@/components/cave/cave-land";
import { CaveSky } from "@/components/cave/cave-sky";
import { chunkShapes } from "@/components/cave/chunk-shape";
import type { Digger } from "@/components/cave/digger";
import { LiftCabin } from "@/components/cave/lift-cabin";
import { HEAD_TOP } from "@/components/people/avatar-model";
import { People, type Figure } from "@/components/people/people";
import { LabelLayer, Sparks } from "@/components/shared/effects";
import { color, hue } from "@/components/theme/theme";
import { CHUNK_SIDE, chunksAround, cornerOf, spotOf, type Spot } from "@/lib/cave-grid";
import { firstBlock } from "@/lib/cave-sight";
import type { Free } from "@/lib/film-shots";
import { FULL_LIFE, reached, type AttackId } from "@/lib/duel";
import type { Hit } from "@/lib/live";

/**
 * How well the cave is drawn. Behind `sight` everything is lost in the haze, so nothing further is drawn. A
 * phone that is too slow for the best way gets the next one, because walking smoothly is worth more.
 */
const WAYS = [
  { sight: 84, sharpness: 2, hasShadows: true },
  { sight: 64, sharpness: 1.5, hasShadows: true },
  { sight: 46, sharpness: 1.2, hasShadows: false },
] as const;
/** For the light at the edge of a chunk its neighbours have to be known as well, also those across the corner. */
export const SIGHT_KNOWN = WAYS[0].sight + CHUNK_SIDE * 1.5;
/** Slower than so many seconds for a picture is too slow, when it goes on for so long. */
const SLOW = 1 / 24;
const SLOW_FOR = 4;
/** Milliseconds for new chunks in every picture; the rest has to wait for the next one. */
const PATIENCE = 5;
const NAME_DISTANCE = 45;
const FIGURES_IN_SIGHT = 60;
/** How far from the figure shadows are drawn. */
const SHADOWS = 32;
const GOLD = color(0xf0b32e);
const STRUCK = new THREE.Color(0xff7a59);

/** The block under the finger: one that would go, or the place where a new one would be. */
export interface Aim {
  spot: Spot;
  digs: boolean;
}

interface Drawn {
  solid: THREE.Mesh | null;
  clear: THREE.Mesh | null;
}

/** Everything one sees down in the cave. */
export class CaveScene {
  readonly eye = new CaveEye();
  readonly scene = new THREE.Scene();
  readonly labels: LabelLayer;
  private readonly sun = new THREE.DirectionalLight(hue(0xfff1d6), 2.2);
  private readonly sky: CaveSky;
  private readonly people: People;
  private readonly sparks: Sparks;
  private readonly strikes: StrikeShow;
  readonly cabin: LiftCabin;
  private readonly solid: THREE.MeshLambertMaterial;
  private readonly clear: THREE.MeshLambertMaterial;
  private readonly layerOf: (block: number, side: Side) => number;
  private readonly chunks = new Map<number, Drawn>();
  /** Chunks that do not look any more like what is known about them. The urgent ones are right in front of somebody. */
  private readonly stale = new Set<number>();
  private readonly urgent = new Set<number>();
  private readonly frame: THREE.LineSegments;
  private readonly ghost: THREE.Mesh;
  private readonly flag = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private clock = 0;
  private way = 0;
  private slow = 0;
  private size = { width: 1, height: 1, ratio: 1 };
  private readonly fights = new FightMemory();
  /** A fight the player has won is shown once more, and how far that is. */
  private replay: { film: FightReplay; seconds: number } | null = null;
  /** Asked a moment after somebody was beaten: whether the player shall see it once more. */
  wantsReplay: () => boolean = () => false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    labelCanvas: HTMLCanvasElement,
    private readonly land: CaveLand
  ) {
    this.labels = new LabelLayer(labelCanvas, this.eye.camera);
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0xb9c79a), 1.85));
    this.keep(this.sun);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.04;
    Object.assign(this.sun.shadow.camera, { left: -SHADOWS, right: SHADOWS, top: SHADOWS, bottom: -SHADOWS, near: 1, far: 170 });
    this.scene.add(this.sun, this.sun.target);
    this.sky = this.keep(new CaveSky(this.scene));
    this.people = this.keep(new People(this.scene));
    this.sparks = this.keep(new Sparks(this.scene));
    this.strikes = this.keep(new StrikeShow(this.scene));
    this.cabin = this.keep(new LiftCabin(this.scene));
    const { texture, layerOf } = tileTexture();
    this.keep(texture);
    this.layerOf = layerOf;
    this.solid = this.keep(blockMaterial(texture, false));
    this.clear = this.keep(blockMaterial(texture, true));

    const box = this.keep(new THREE.BoxGeometry(1.01, 1.01, 1.01));
    this.frame = new THREE.LineSegments(
      this.keep(new THREE.EdgesGeometry(box)),
      this.keep(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }))
    );
    this.ghost = new THREE.Mesh(box, this.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false })));
    this.scene.add(this.frame, this.ghost, this.flag);
    const part = (shape: THREE.BufferGeometry, hex: number, x: number, y: number) => {
      const mesh = new THREE.Mesh(this.keep(shape), this.keep(new THREE.MeshLambertMaterial({ color: hue(hex) })));
      mesh.position.set(x, y, 0);
      mesh.castShadow = true;
      this.flag.add(mesh);
    };
    part(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 8), 0xf6f3ee, 0, 1.3);
    part(new THREE.SphereGeometry(0.11, 12, 9), 0xf0b32e, 0, 2.66);
    part(new THREE.BoxGeometry(1.05, 0.62, 0.05), 0xd9443f, 0.55, 2.2);
    this.flag.visible = false;
  }

  /** Where the flag of the player is. Nobody else sees it. */
  showFlag(spot: Spot | null): void {
    this.flag.visible = spot !== null;
    if (spot) this.flag.position.set(spot.x, spot.y, spot.z);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.size = { width, height, ratio: Math.min(2, pixelRatio) };
    this.renderer.setPixelRatio(Math.min(WAYS[this.way].sharpness, pixelRatio));
    this.renderer.setSize(width, height, false);
    this.eye.resize(width, height);
    this.labels.resize(width, height, this.size.ratio);
  }

  /** Draws less from now on when the device has been too slow for a while. */
  private keepUp(dt: number): void {
    this.slow = dt > SLOW ? this.slow + dt : Math.max(0, this.slow - dt * 2);
    if (this.slow < SLOW_FOR || this.way === WAYS.length - 1) return;
    this.slow = 0;
    const { sight, hasShadows } = WAYS[++this.way];
    this.sun.castShadow = hasShadows;
    this.sky.setSight(sight);
    this.resize(this.size.width, this.size.height, this.size.ratio);
  }

  // The blocks ------------------------------------------------------------------------------------------

  /** A block is different now, and with it the light so many blocks around it. */
  hasChanged(place: number, around: number): void {
    const { x, z } = spotOf(place);
    const near = chunksAround(x + 0.5, z + 0.5, 1);
    for (const chunk of chunksAround(x + 0.5, z + 0.5, Math.max(1, around))) (near.includes(chunk) ? this.urgent : this.stale).add(chunk);
  }

  /** A chunk has come in from the server, once more or for the first time. */
  hasLearned(chunk: number): void {
    const { x, z } = cornerOf(chunk);
    for (const near of chunksAround(x + CHUNK_SIDE / 2, z + CHUNK_SIDE / 2, CHUNK_SIDE)) this.stale.add(near);
  }

  private canDraw(chunk: number): boolean {
    const { x, z } = cornerOf(chunk);
    return chunksAround(x + CHUNK_SIDE / 2, z + CHUNK_SIDE / 2, CHUNK_SIDE).every((near) => this.land.isKnown(near));
  }

  private build(chunk: number): void {
    this.stale.delete(chunk);
    this.urgent.delete(chunk);
    if (!this.canDraw(chunk)) return;
    this.drop(chunk);
    const shapes = chunkShapes(this.land, chunk, this.layerOf);
    const { x, z } = cornerOf(chunk);
    const place = (shape: THREE.BufferGeometry | null, material: THREE.Material) => {
      if (!shape) return null;
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.set(x, 0, z);
      mesh.castShadow = mesh.receiveShadow = material === this.solid;
      mesh.updateMatrixWorld();
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      return mesh;
    };
    this.chunks.set(chunk, { solid: place(shapes.solid, this.solid), clear: place(shapes.clear, this.clear) });
  }

  private drop(chunk: number): void {
    const drawn = this.chunks.get(chunk);
    for (const mesh of [drawn?.solid, drawn?.clear]) {
      mesh?.removeFromParent();
      mesh?.geometry.dispose();
    }
    this.chunks.delete(chunk);
  }

  /** Brings the chunks around a place up to date, the closest first. True when nothing is left to do. */
  buildAround(x: number, z: number, patience = PATIENCE): boolean {
    for (const chunk of [...this.urgent]) this.build(chunk);
    const near = chunksAround(x, z, WAYS[this.way].sight);
    const end = performance.now() + patience;
    let isDone = true;
    for (const chunk of near) {
      if (this.chunks.has(chunk) && !this.stale.has(chunk)) continue;
      if (!this.canDraw(chunk)) {
        isDone = false;
        continue;
      }
      if (performance.now() > end) return false;
      this.build(chunk);
    }
    const inSight = new Set(near);
    for (const chunk of [...this.chunks.keys()]) if (!inSight.has(chunk)) this.drop(chunk);
    return isDone;
  }

  // What happens ----------------------------------------------------------------------------------------

  /** Bits of a block that was dug out or put down. */
  crumble({ x, y, z }: Spot, tint: THREE.Color, count: number): void {
    this.sparks.burst(x + 0.5, y + 0.5, z + 0.5, tint, count, 2.6);
  }

  /** The figure of the player attacks. Small hands do not aim, so it turns to the closest one by itself. */
  attack(attack: AttackId, digger: Digger, others: readonly Figure[]): void {
    const standing = others.filter(({ life, y = 0 }) => life !== 0 && Math.abs(y - digger.y) < 3).map((figure) => ({ step: figure }));
    const targets = reached(attack, digger, standing).map(({ step }) => step);
    if (targets[0]) digger.heading = Math.atan2(targets[0].x - digger.x, targets[0].z - digger.z);
    digger.start(attack);
    this.strike(attack, digger, targets);
  }

  /** Shows an attack and remembers it. While a fight is shown once more, everything else has to wait. */
  private strike(attack: AttackId, { x, y, z, heading }: Pick<Figure, "x" | "y" | "z" | "heading">, targets: readonly Pick<Figure, "x" | "y" | "z">[]): void {
    if (this.replay) return;
    const goals = targets.map((goal) => ({ x: goal.x, y: goal.y, z: goal.z }));
    this.show(() => this.strikes.show(attack, { x, y, z, heading }, goals));
  }

  private show(what: () => void): void {
    this.fights.note(this.clock, what);
    what();
  }

  /** What others do in a fight, and what the attack of anybody has done. */
  showAttack(attack: AttackId, by: Figure | null, hits: readonly Hit[], placeOf: (who: number) => Pick<Figure, "x" | "y" | "z"> | undefined): void {
    if (by) this.strike(attack, by, hits.flatMap(({ who }) => placeOf(who) ?? []));
    if (this.replay) return;
    for (const { who, harm, life } of hits) {
      const at = placeOf(who);
      if (!at) continue;
      const { x, y = 0, z } = at;
      this.show(() => {
        this.sparks.burst(x, y + 0.9, z, life === 0 ? GOLD : STRUCK, life === 0 ? 50 : 16, life === 0 ? 6 : 4);
        this.labels.float(life === 0 ? "👻" : `-${harm}`, x, y + 1.5, z, false);
      });
      if (!by && life === 0) this.fights.hasBeaten(who, this.clock);
    }
  }

  float(text: string, { x, y, z }: Spot): void {
    this.labels.float(text, x, y, z, true);
  }

  // Drawing ---------------------------------------------------------------------------------------------

  private moveSun({ x, y, z }: Spot): void {
    const [cx, cy, cz] = [Math.round(x), Math.round(y), Math.round(z)];
    this.sun.position.set(cx - 34, cy + 80, cz + 42);
    this.sun.target.position.set(cx, cy, cz);
  }

  private point(aim: Aim | null): void {
    this.frame.visible = aim !== null;
    this.ghost.visible = aim !== null && !aim.digs;
    if (!aim) return;
    const { x, y, z } = aim.spot;
    for (const mark of [this.frame, this.ghost]) mark.position.set(x + 0.5, y + 0.5, z + 0.5);
    (this.ghost.material as THREE.MeshBasicMaterial).opacity = 0.3 + Math.sin(this.clock * 6) * 0.1;
  }

  /** One picture of the cave behind the figure of the player. */
  draw(digger: Digger, others: readonly Figure[], aim: Aim | null, dt: number): void {
    this.clock += dt;
    this.eye.follow(digger, dt, this.land.blockAt);
    // As long as chunks come in every device is slow for a moment.
    if (this.buildAround(digger.x, digger.z)) this.keepUp(dt);
    const near = others.filter(({ x, z }) => Math.hypot(x - digger.x, z - digger.z) < FIGURES_IN_SIGHT);
    const figures = this.eye.isInside ? near : [digger.figure, ...near];
    this.people.draw(figures, dt, this.clock, 1);
    this.sparks.draw(dt);
    this.strikes.draw(dt);
    this.flag.rotation.y = Math.sin(this.clock * 1.6) * 0.22;
    this.point(aim);
    this.render(this.eye.camera, digger);

    this.labels.begin();
    this.drawNames(digger, figures);
    this.labels.drawFloats(dt);
    if (digger.life === null) return;
    const film = this.fights.watch(this.clock, [digger.figure, ...near], this.size.height > this.size.width, this.free);
    if (film && this.wantsReplay()) this.replay = { film, seconds: 0 };
  }

  get isReplaying(): boolean {
    return this.replay !== null;
  }

  /** The replay ends here, whether it has been seen or not. */
  endReplay(): void {
    if (!this.replay) return;
    this.replay = null;
    this.fights.forget();
    // The eye behind the figure has another angle than the camera of a film.
    this.eye.resize(this.size.width, this.size.height);
  }

  /** How far a camera can go from a place before a block is in the way. */
  private readonly free: Free = (from, turn, pitch, most) => {
    const way = { x: Math.sin(turn) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(turn) * Math.cos(pitch) };
    return Math.max(0.5, Math.min(most, (firstBlock(this.land.blockAt, from, way, most + 0.4)?.far ?? Infinity) - 0.35));
  };

  /** One picture of the replay. The player is where they were, and `dt` is how much of it passes. */
  drawReplay(digger: Digger, dt: number): void {
    const { film, seconds } = this.replay!;
    this.clock += dt;
    this.replay!.seconds += dt;
    const { shot, figures } = film.frame(seconds + dt, seconds);
    const { camera } = this.eye;
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    camera.position.copy(shot.eye);
    camera.lookAt(shot.look.x, shot.look.y, shot.look.z);
    camera.updateMatrixWorld();
    this.point(null);
    this.people.draw(figures, dt, this.clock, 1);
    this.sparks.draw(dt);
    this.strikes.draw(dt);
    this.render(camera, digger);
    this.labels.begin();
    this.drawNames(digger, figures);
    this.labels.drawFloats(dt);
    this.labels.veil("#ffffff", 1 - (seconds + dt) / 0.3);
    if (seconds + dt >= film.seconds) this.endReplay();
  }

  /** One picture of the figure in the lift, seen from somewhere else than from behind it. */
  drawRide(digger: Digger, camera: THREE.PerspectiveCamera, dt: number): void {
    this.clock += dt;
    this.point(null);
    this.people.draw([digger.figure], dt, this.clock, 1);
    this.sparks.draw(dt);
    this.render(camera, digger);
    this.labels.begin();
  }

  /** Draws the cave through any eye, with the light and the sky around a place. */
  private render(camera: THREE.PerspectiveCamera, around: Spot): void {
    this.moveSun(around);
    const { x, y, z } = camera.position;
    this.sky.draw(x, y, z, this.clock);
    this.renderer.render(this.scene, camera);
  }

  /** Names and pictures over the heads. */
  private drawNames(digger: Digger, figures: readonly Figure[]): void {
    for (const { who, name, x, y = 0, z, emote, life = null } of figures) {
      const at = this.labels.project(x, y + HEAD_TOP + 0.25 + this.people.liftOf(who), z);
      const isOnScreen = at.ahead && at.x > -60 && at.x < this.labels.width + 60 && at.y > -40 && at.y < this.labels.height + 40;
      if (!isOnScreen) continue;
      const own = who === 0;
      const letters = Math.min(18, Math.max(12, at.scale * 0.24));
      const isNear = Math.hypot(x - digger.x, z - digger.z) < NAME_DISTANCE;
      if (!own && isNear) this.labels.write(name, at, letters, "#1c1b19", "rgba(255, 255, 255, 0.85)");
      if (life !== null && isNear) {
        const barY = own ? at.y : at.y + letters * 1.05;
        if (life === 0) this.labels.write("👻", { x: at.x, y: own ? barY : barY + 6 }, Math.max(18, letters * 1.4), "#1c1b19", null);
        else this.labels.lifeBar({ x: at.x, y: barY }, Math.min(own ? 84 : 70, Math.max(34, at.scale * (own ? 0.75 : 0.62))), life / FULL_LIFE);
      }
      if (!emote) continue;
      const big = Math.min(own ? 44 : 54, Math.max(28, at.scale * 0.62));
      this.labels.write(emote, { x: at.x, y: at.y - (own || !isNear ? big * 0.5 : letters + big * 0.75) }, big, "#1c1b19", "rgba(255, 255, 255, 0.95)");
    }
  }

  dispose(): void {
    for (const chunk of [...this.chunks.keys()]) this.drop(chunk);
    for (const item of this.disposables) item.dispose();
  }
}
