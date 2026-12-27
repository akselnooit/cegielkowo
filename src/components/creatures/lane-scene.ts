import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CREATURE_COLORS, CreatureBatch, DARK, WHITE } from "@/components/shared/creature-figure";
import { LabelLayer, Sparks } from "@/components/shared/effects";
import { FigureBatch, PartBatch } from "@/components/shared/part-batch";
import type { Fellow } from "@/components/shared/together-link";
import { BossCast } from "@/components/creatures/boss-figure";
import { SIDE_CREATURES, SIDE_SOLDIERS, SideLanes, type SideSquad } from "@/components/creatures/side-lanes";
import { SQUAD_PAINTS, type SquadPaint } from "@/components/skins/skin-paints";
import { crystal, floss, fir, heart, turned } from "@/components/theme/shapes";
import { BOARD } from "@/components/theme/signs";
import { THEME, color, hue, themed } from "@/components/theme/theme";
import { bossSize } from "@/lib/bosses";
import {
  LANES,
  SPAWN_Z,
  type CreatureSize,
  type Entity,
  type GameEvent,
  type GameState,
  type Lane,
  type WeaponId,
} from "@/lib/lane-game";
import type { SquadSkin } from "@/lib/skins";

const LANE_WIDTH = 2.7;
const MAX_SQUAD_DRAWN = 60;
const MAX_STATUE_DRAWN = 9;
const CARPET_SPEED = 34;


const SKY = hue(0xd8e6e4);
const GOLD = color(0xf0b32e);
const SKIN = new THREE.Color(0xf1c9a5);
const WEAPON_COLORS: Record<WeaponId, THREE.Color> = { bow: color(0x7a4a24), blaster: color(0x3f7f8f) };
/** Helmet, head, body, two boots, weapon, two eyes. */
function uniformOf({ helmet, tunic, boots }: SquadPaint, weapon: WeaponId): THREE.Color[] {
  return [new THREE.Color(helmet), SKIN, new THREE.Color(tunic), new THREE.Color(boots), new THREE.Color(boots), WEAPON_COLORS[weapon], DARK, DARK];
}

const SPELL = color(0x8a83a3);
/** The boss has a size of its own on every level, see `bosses.ts`. */
const CREATURE_SCALE: Record<Exclude<CreatureSize, "boss">, number> = { small: 0.72, medium: 1.05, big: 1.5 };
/** Whose boss it is, beside those of friends. */
const OWN = "own";

const STAR = color(0xffd766);

/** Someone who no longer takes part in the rules: a happy creature or a soldier on the way out or in. */
interface Walker {
  kind: "creature" | "soldier" | "boss";
  x: number;
  y: number;
  z: number;
  toX: number;
  toZ: number;
  speed: number;
  scale: number;
  /** Only creatures have one of their own; soldiers wear the uniform. */
  hue: THREE.Color;
  delay: number;
  phase: number;
}

interface Prop {
  group: THREE.Group;
  roll?: THREE.Object3D;
  carpet?: THREE.Mesh;
  unrolled: number;
}

export function laneX(lane: number): number {
  return (lane - 1) * LANE_WIDTH;
}

function hueOf(entity: Entity): THREE.Color {
  return CREATURE_COLORS[entity.id % CREATURE_COLORS.length];
}

/** Seats of the squad: a sunflower pattern, dense enough for a crowd to stay in its lane. */
function seat(index: number, total: number): [number, number] {
  const spread = Math.min(0.46, 1.75 / Math.sqrt(total));
  // The first seat is the middle one, so small squads of two or three are moved back to the centre.
  if (total < 4) return [(index - (total - 1) / 2) * 0.55, index % 2 === 0 ? 0 : -0.35];
  const radius = spread * Math.sqrt(index);
  const angle = index * 2.39996;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

export class LaneScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labels: LabelLayer;
  private readonly sparks: Sparks;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 140);
  private readonly soldiers: FigureBatch;
  private readonly creatures: CreatureBatch;
  private readonly stars: PartBatch;
  private readonly shafts: PartBatch;
  private readonly tiles: PartBatch;
  private readonly bosses: BossCast;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly props = new Map<number, Prop>();
  private readonly shownX = new Map<number, number>();
  private readonly kit: {
    pedestal: THREE.BufferGeometry;
    roll: THREE.BufferGeometry;
    rollEnd: THREE.BufferGeometry;
    carpet: THREE.BufferGeometry;
    gold: THREE.Material;
    cloth: THREE.Material;
    trim: THREE.Material;
  };
  private readonly uniforms: Record<SquadSkin, THREE.Color[][]>;
  private readonly side: SideLanes;
  private readonly trunks: PartBatch;
  private readonly crowns: PartBatch;
  /** How many friends the trees have made room for. */
  private roomFor = -1;
  private walkers: Walker[] = [];
  private clock = 0;
  private isBossReady = false;
  private readonly matrix = new THREE.Matrix4();
  private readonly mixed = Array.from({ length: 12 }, () => new THREE.Color());

  constructor(
    canvas: HTMLCanvasElement,
    labelCanvas: HTMLCanvasElement,
    private weapon: WeaponId,
    private readonly skin: SquadSkin
  ) {
    this.uniforms = Object.fromEntries(
      Object.entries(SQUAD_PAINTS).map(([id, paints]) => [id, paints.map((paint) => uniformOf(paint, weapon))])
    ) as Record<SquadSkin, THREE.Color[][]>;
    this.labels = new LabelLayer(labelCanvas, this.camera);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 38, 82);

    this.kit = {
      pedestal: this.keep(new THREE.CylinderGeometry(1.02, 1.14, 0.34, 24)),
      roll: this.keep(new THREE.CylinderGeometry(0.62, 0.62, 1.9, 24).rotateZ(Math.PI / 2)),
      rollEnd: this.keep(new THREE.CylinderGeometry(0.42, 0.42, 2.0, 24).rotateZ(Math.PI / 2)),
      carpet: this.keep(new THREE.PlaneGeometry(1.9, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)),
      gold: this.keep(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.35, roughness: 0.35 })),
      cloth: this.keep(new THREE.MeshLambertMaterial({ color: hue(0xb8443f) })),
      trim: this.keep(new THREE.MeshLambertMaterial({ color: hue(0xf0c94b) })),
    };

    this.trunks = this.batch(new THREE.CylinderGeometry(0.16, 0.22, 1, 7), 60);
    this.crowns = this.batch(themed(() => new THREE.ConeGeometry(1.15, 2.9, 8), () => floss(1.2, 2.4), () => fir(1.15, 3.6))(), 60);
    this.addLight();
    this.addLandscape();
    this.plantTrees(0);
    this.soldiers = this.createSoldiers();
    this.creatures = this.keep(new CreatureBatch(this.scene, 110 + SIDE_CREATURES));
    this.sparks = this.keep(new Sparks(this.scene));
    this.stars = this.batch(themed(() => new THREE.OctahedronGeometry(0.15), () => heart(0.4, true), () => crystal(0.2, 0.7).rotateX(Math.PI / 2))(), 320, { glow: true });
    this.shafts = this.batch(new THREE.BoxGeometry(0.045, 0.045, 0.75), 200, { glow: true });
    this.tiles = this.batch(new THREE.BoxGeometry(1.7, 1.15, 0.18), 100);

    this.bosses = this.keep(new BossCast(this.scene, SPELL));
    this.side = this.keep(
      new SideLanes(this.scene, {
        soldiers: this.soldiers,
        creatures: this.creatures,
        stars: this.stars,
        tiles: this.tiles,
        laneWidth: LANE_WIDTH,
        creatureScale: CREATURE_SCALE,
        bosses: this.bosses,
        uniform: (skin, index) => this.uniform(index, skin),
        gold: Array.from({ length: 8 }, () => GOLD),
        hueOf: (id) => CREATURE_COLORS[id % CREATURE_COLORS.length],
        spell: SPELL,
        star: STAR,
        tile: BOARD,
      })
    );
  }

  /** What the soldier with this number wears. */
  private uniform(index: number, skin = this.skin): THREE.Color[] {
    const uniforms = this.uniforms[skin];
    return uniforms[index % uniforms.length];
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private batch(geometry: THREE.BufferGeometry, capacity: number, { glow = false } = {}): PartBatch {
    const material = glow ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial();
    const batch = this.keep(new PartBatch(geometry, material, capacity, !glow));
    this.scene.add(batch.mesh);
    return batch;
  }

  private addLight(): void {
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0xb9c79a), 1.9));
    const sun = this.keep(new THREE.DirectionalLight(hue(0xfff1d6), 2.1));
    sun.position.set(-9, 20, 9);
    sun.target.position.set(0, 0, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.002;
    const box = sun.shadow.camera;
    box.left = -13;
    box.right = 13;
    box.top = 26;
    box.bottom = -22;
    box.near = 1;
    box.far = 70;
    this.scene.add(sun, sun.target);
  }

  private addLandscape(): void {
    const add = (geometry: THREE.BufferGeometry, hex: number, place: [number, number, number]) => {
      const mesh = new THREE.Mesh(
        this.keep(geometry),
        this.keep(new THREE.MeshLambertMaterial({ color: hue(hex) }))
      );
      mesh.position.set(...place);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      return mesh;
    };
    add(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), 0xa3c283, [0, -0.02, -40]);
    const laneLength = SPAWN_Z + 14;
    const lane = new THREE.PlaneGeometry(LANE_WIDTH - 0.35, laneLength).rotateX(-Math.PI / 2);
    for (const index of LANES) {
      add(lane, 0xead9b4, [laneX(index), 0, 10 - laneLength / 2]);
    }

    const stones = this.batch(new THREE.BoxGeometry(0.3, 0.24, 1.0), 200);
    const stone = color(0xc9bda6);
    for (let z = 4; z > -SPAWN_Z; z -= 1.7) {
      for (const edge of [-1.5, -0.5, 0.5, 1.5]) {
        stones.add(this.matrix.makeTranslation(edge * LANE_WIDTH, 0.1, z), stone);
      }
    }
    stones.end();

    const hill = new THREE.SphereGeometry(16, 24, 12);
    for (const [x, y, z] of [
      [-24, -9, -66],
      [4, -11, -72],
      [28, -8, -68],
    ]) {
      add(hill, 0x93b37c, [x, y, z]);
    }
    const arch = new THREE.TorusGeometry(1.25, 0.24, 8, 18, Math.PI);
    for (const index of LANES) add(arch, 0x8a83a3, [laneX(index), 0.1, -SPAWN_Z + 1]);
  }

  /** Trees on both sides of the lanes. They stand farther away where the lanes of a friend are. */
  private plantTrees(friends: number): void {
    if (friends === this.roomFor) return;
    this.roomFor = friends;
    const greens = [0x5f8f5b, 0x6f9f62, 0x4f7f55].map(color);
    const trunk = color(0x7a5a3c);
    for (const batch of [this.trunks, this.crowns]) batch.begin();
    for (let i = 0; i < 48; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const away = 6.6 + ((i * 37) % 11) + (friends > (side + 1) / 2 ? LANE_WIDTH * 2.3 : 0);
      const z = 1 - i * 1.35;
      const size = 0.8 + ((i * 13) % 7) / 10;
      this.matrix.makeScale(size, size, size).setPosition(side * away, 0.5 * size, z);
      this.trunks.add(this.matrix, trunk);
      this.matrix.makeScale(size, size, size).setPosition(side * away, 2.3 * size, z);
      this.crowns.add(this.matrix, greens[i % greens.length]);
    }
    for (const batch of [this.trunks, this.crowns]) batch.end();
  }

  /** A helmet and a tunic, long hair with a dress, or a helmet with a crest and heavy shoulders. */
  private soldierClothes(): { helmet: THREE.BufferGeometry; tunic: THREE.BufferGeometry } {
    const cap = (radius: number) => new THREE.SphereGeometry(radius, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const joined = (...shapes: THREE.BufferGeometry[]) => {
      const whole = mergeGeometries(shapes);
      for (const shape of shapes) shape.dispose();
      return whole;
    };
    const body = new THREE.CapsuleGeometry(0.2, 0.24, 4, 10);
    if (THEME === "doll") {
      const curls = [-1, 1].map((side) => new THREE.SphereGeometry(0.12, 8, 6).scale(0.8, 1.5, 0.8).translate(side * 0.23, -0.12, 0.02));
      const dress = turned([[0.36, -0.36], [0.35, -0.3], [0.2, 0.02], [0.18, 0.2], [0.08, 0.32]], 14);
      body.dispose();
      return { helmet: joined(cap(0.225), ...curls), tunic: dress };
    }
    if (THEME === "heroes") {
      const crest = new THREE.SphereGeometry(0.2, 8, 6).scale(0.22, 1, 1.25).translate(0, 0.17, 0.04);
      const shoulders = [-1, 1].map((side) => new THREE.SphereGeometry(0.13, 8, 6).scale(1, 0.8, 1).translate(side * 0.23, 0.18, 0));
      return { helmet: joined(cap(0.225), crest), tunic: joined(body, ...shoulders) };
    }
    return { helmet: cap(0.215), tunic: body };
  }

  /** A box, a wand with a heart, or a staff with a crystal. */
  private blasterShape(): THREE.BufferGeometry {
    if (THEME === "classic") return new THREE.BoxGeometry(0.12, 0.14, 0.52);
    const stick = new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8).rotateX(Math.PI / 2);
    const tip = THEME === "doll" ? heart(0.3, true) : crystal(0.2, 0.36).rotateX(Math.PI / 2);
    const tipped = [stick, tip].map((shape) => (shape.index ? shape.toNonIndexed() : shape));
    tipped[1].translate(0, 0, -0.38);
    const whole = mergeGeometries(tipped);
    for (const shape of [stick, tip, ...tipped]) shape.dispose();
    return whole;
  }

  private createSoldiers(): FigureBatch {
    const batch = new FigureBatch(this.scene, MAX_SQUAD_DRAWN + 90 + SIDE_SOLDIERS);
    const { helmet, tunic } = this.soldierClothes();
    batch.addPart(helmet, [0, 1.0, 0]);
    batch.addPart(new THREE.SphereGeometry(0.19, 12, 10), [0, 0.96, 0]);
    batch.addPart(tunic, [0, 0.52, 0]);
    batch.addPart(new THREE.BoxGeometry(0.14, 0.24, 0.2), [-0.1, 0.12, 0], { swing: 1 });
    batch.addPart(new THREE.BoxGeometry(0.14, 0.24, 0.2), [0.1, 0.12, 0], { swing: -1 });
    batch.addPart(
      this.weapon === "bow"
        ? new THREE.TorusGeometry(0.4, 0.045, 6, 14, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2 - 0.9)
        : this.blasterShape(),
      this.weapon === "bow" ? [0.2, 0.66, -0.1] : [0.22, 0.6, -0.26]
    );
    for (const side of [-0.075, 0.075]) {
      batch.addPart(new THREE.SphereGeometry(0.035, 8, 6), [side, 0.92, -0.18], { castShadow: false });
    }
    return batch;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.labels.resize(width, height, ratio);

    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 62 : 46;
    // All three lanes have to fit at the line of the squad, on a phone held upright as well.
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * aspect;
    const distance = Math.max(13, (LANE_WIDTH * 1.75) / halfWidth);
    this.camera.position.set(0, distance * 0.66, distance * 0.76);
    this.camera.lookAt(0, 0, aspect < 1 ? -9.5 : -8);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** The lane under a point of the screen, given in pixels from the left edge. */
  laneAtScreen(x: number): Lane {
    const left = this.labels.project(laneX(0), 0, 0).x;
    const right = this.labels.project(laneX(2), 0, 0).x;
    const place = ((x - left) / (right - left)) * 2;
    return Math.min(2, Math.max(0, Math.round(place))) as Lane;
  }

  private statueSeat(index: number, total: number): [number, number] {
    const columns = Math.min(3, total);
    const rows = Math.ceil(total / columns);
    const row = Math.floor(index / columns);
    const inRow = row === rows - 1 ? total - row * columns : columns;
    return [((index % columns) - (inRow - 1) / 2) * 0.52, (row - (rows - 1) / 2) * 0.5];
  }

  private react(state: GameState, events: readonly GameEvent[]): void {
    const squadX = laneX(state.x);
    for (const event of events) {
      if (event.type === "shot" || event.type === "bossCame" || event.type === "won" || event.type === "lost") continue;
      const { entity } = event;
      const x = this.shownX.get(entity.id) ?? laneX(entity.lane);
      const z = -entity.z;
      const scale = entity.size === "boss" ? bossSize(state.level) : CREATURE_SCALE[entity.size];
      if (event.type === "hit") {
        if (entity.kind === "statue") this.sparks.burst(x, 1.3, z, GOLD, 3, 2.4);
        else if (entity.kind === "roll") this.sparks.burst(x, 0.9, z + 0.6, STAR, 2, 2);
        else this.sparks.burst(x, 0.8 * scale, z + 0.5 * scale, STAR, 1, 2);
      } else if (event.type === "tamed") {
        const isBoss = entity.size === "boss";
        if (isBoss) {
          const { own, second } = this.bosses.figure(OWN, state.level);
          for (const hue of [own, second, STAR]) this.sparks.burst(x, 0.8 * scale, z, hue, 32, 7);
        } else {
          this.sparks.burst(x, 0.8 * scale, z, hueOf(entity), 9, 3);
        }
        const side = x === 0 ? (entity.id % 2 === 0 ? -1 : 1) : Math.sign(x);
        this.walkers.push({
          kind: isBoss ? "boss" : "creature",
          x,
          y: 0,
          z,
          toX: side * (isBoss ? 19 : 13),
          toZ: z - 3,
          speed: 6.5,
          scale,
          hue: hueOf(entity),
          delay: 0,
          phase: entity.id,
        });
      } else if (event.type === "opened") {
        this.sparks.burst(x, 0.8, z, STAR, 26, 5);
      } else if (event.type === "freed") {
        this.sparks.burst(x, 1.1, z, GOLD, 46, 5);
        this.labels.float(`+${entity.value}`, x, 2.2, z, true);
        const shown = Math.min(MAX_STATUE_DRAWN, entity.value);
        for (let i = 0; i < shown; i++) {
          const [dx, dz] = this.statueSeat(i, shown);
          this.walkers.push({
            kind: "soldier",
            x: x + dx,
            y: 0,
            z: z + dz,
            toX: squadX,
            toZ: -0.6,
            speed: 17,
            scale: 1,
            hue: WHITE,
            delay: i * 0.05,
            phase: i,
          });
        }
      } else if (event.type === "collected") {
        this.sparks.burst(x, 1, -0.4, BOARD, 10, 3.4);
        this.labels.float(`+${entity.value}`, x, 1.9, 0, true);
      } else if (event.type === "caught") {
        this.sparks.burst(squadX, 0.9, 0, WHITE, 10, 3);
        this.labels.float(`−${event.lost}`, squadX, 1.9, 0, false);
        for (let i = 0; i < Math.min(5, event.lost); i++) {
          this.walkers.push({
            kind: "soldier",
            x: squadX + (i - 2) * 0.3,
            y: 0,
            z: 0.6,
            toX: squadX + (i - 2) * 1.2,
            toZ: 13,
            speed: 6,
            scale: 1,
            hue: WHITE,
            delay: i * 0.08,
            phase: i,
          });
        }
        if (entity.size !== "boss") {
          this.walkers.push({
            kind: "creature",
            x,
            y: 0,
            z,
            toX: x * 1.4,
            toZ: 14,
            speed: 6,
            scale,
            hue: SPELL,
            delay: 0,
            phase: entity.id,
          });
        }
      }
    }
  }

  private syncProps(state: GameState, dt: number): void {
    const present = new Set<number>();
    for (const entity of state.entities) {
      if (entity.kind !== "statue" && entity.kind !== "roll") continue;
      present.add(entity.id);
      let prop = this.props.get(entity.id);
      if (!prop) {
        prop = entity.kind === "statue" ? this.createStatueBase() : this.createRoll();
        this.scene.add(prop.group);
        this.props.set(entity.id, prop);
      }
      prop.group.position.set(laneX(entity.lane), 0, -entity.z);
      if (!prop.roll || !prop.carpet) continue;
      if (!entity.opened) {
        prop.roll.rotation.x += (entity.speed / 0.62) * dt;
        continue;
      }
      prop.unrolled = Math.min(entity.z, prop.unrolled + CARPET_SPEED * dt);
      const left = 1 - prop.unrolled / Math.max(1, entity.z);
      prop.carpet.visible = true;
      prop.carpet.scale.z = Math.max(0.01, prop.unrolled);
      prop.roll.visible = left > 0.02;
      prop.roll.position.set(0, 0.62 * (0.35 + 0.65 * left), prop.unrolled);
      prop.roll.scale.set(1, 0.35 + 0.65 * left, 0.35 + 0.65 * left);
      prop.roll.rotation.x += (CARPET_SPEED / 0.62) * dt;
    }
    for (const [id, prop] of this.props) {
      if (present.has(id)) continue;
      this.scene.remove(prop.group);
      this.props.delete(id);
    }
  }

  private createStatueBase(): Prop {
    const group = new THREE.Group();
    const base = new THREE.Mesh(this.kit.pedestal, this.kit.gold);
    base.position.y = 0.17;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    return { group, unrolled: 0 };
  }

  private createRoll(): Prop {
    const group = new THREE.Group();
    const roll = new THREE.Group();
    const cloth = new THREE.Mesh(this.kit.roll, this.kit.cloth);
    cloth.castShadow = true;
    roll.add(cloth, new THREE.Mesh(this.kit.rollEnd, this.kit.trim));
    roll.position.y = 0.62;
    const carpet = new THREE.Mesh(this.kit.carpet, this.kit.cloth);
    carpet.position.y = 0.03;
    carpet.receiveShadow = true;
    carpet.visible = false;
    group.add(roll, carpet);
    return { group, roll, carpet, unrolled: 0 };
  }

  private drawSquad(state: GameState, moving: boolean): void {
    const shown = Math.min(MAX_SQUAD_DRAWN, state.squad);
    const recoil = Math.max(0, Math.sin(this.clock * 12)) * 0.03;
    const base = laneX(state.x);
    for (let i = 0; i < shown; i++) {
      const [dx, dz] = seat(i, shown);
      this.soldiers.add(
        {
          x: base + dx,
          y: state.status === "won" ? Math.abs(Math.sin(this.clock * 7 + i)) * 0.45 : 0,
          z: dz + (state.status === "playing" ? recoil : 0),
          scale: 0.95,
          turn: state.status === "won" ? Math.PI : 0,
          stride: moving ? this.clock * 16 + i : 0,
        },
        this.uniform(i)
      );
    }
  }

  /** Gold comes off piece by piece, so the crowd inside the statue shows more with every hit. */
  private drawStatue(entity: Entity): void {
    const shown = Math.min(MAX_STATUE_DRAWN, entity.value);
    const parts = this.uniform(0).length;
    const pieces = shown * parts;
    const bare = Math.floor((1 - entity.hp / entity.maxHp) * pieces);
    const look = this.mixed.slice(0, parts);
    for (let i = 0; i < shown; i++) {
      const [dx, dz] = this.statueSeat(i, shown);
      this.uniform(i).forEach((own, part) => {
        const order = ((i * parts + part) * 7) % pieces;
        look[part].copy(order < bare ? own : GOLD);
      });
      this.soldiers.add(
        { x: laneX(entity.lane) + dx, y: 0.34, z: -entity.z + dz, scale: 1, turn: Math.PI, stride: 0 },
        look
      );
    }
  }

  private drawEntities(state: GameState, dt: number): void {
    for (const entity of state.entities) {
      const goal = laneX(entity.lane);
      const before = this.shownX.get(entity.id) ?? goal;
      const x = before + (goal - before) * Math.min(1, dt * 6);
      this.shownX.set(entity.id, x);
      if (entity.kind === "statue" && entity.hp > 0) {
        this.drawStatue(entity);
      } else if (entity.kind === "pickup") {
        const bob = Math.sin(this.clock * 5 + entity.id) * 0.06;
        this.tiles.add(this.matrix.makeTranslation(x, 0.85 + bob, -entity.z), BOARD);
      } else if (entity.size === "boss" && entity.hp > 0) {
        const freed = 1 - entity.hp / entity.maxHp;
        this.bosses.add(OWN, state.level, { x, z: -entity.z, scale: 1, turn: 0, clock: this.clock, freed });
      } else if (entity.kind === "creature" && entity.size !== "boss" && entity.hp > 0) {
        const scale = CREATURE_SCALE[entity.size];
        const stride = this.clock * 11 + entity.id;
        const hop = Math.abs(Math.sin(stride)) * 0.12 * scale;
        // The own colour of a creature comes back as the spell wears off.
        const body = this.mixed[10].copy(SPELL).lerp(hueOf(entity), 0.75 * (1 - entity.hp / entity.maxHp));
        this.creatures.add({ x, y: hop, z: -entity.z, scale, turn: 0, stride }, body);
      }
    }
    if (this.shownX.size > state.entities.length) {
      const present = new Set(state.entities.map((entity) => entity.id));
      for (const id of this.shownX.keys()) if (!present.has(id)) this.shownX.delete(id);
    }
  }

  private drawShots(state: GameState): void {
    const perShot = Math.min(12, state.squad);
    const straight = new THREE.Quaternion();
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.clock * 9, this.clock * 7, 0));
    const place = new THREE.Vector3();
    const size = new THREE.Vector3(1, 1, 1);
    for (const shot of state.shots) {
      for (let i = 0; i < perShot; i++) {
        const seed = shot.id * 31 + i * 17;
        const spread = perShot === 1 ? 0 : (((seed * 13) % 100) / 100 - 0.5) * 1.7;
        const z = -shot.z + ((seed * 29) % 100) / 100;
        if (z > 0) continue;
        place.set(laneX(shot.lane) + spread, 0.75 + ((seed * 7) % 40) / 100, z);
        this.stars.add(this.matrix.compose(place, turn, size), STAR);
        if (this.weapon === "bow") {
          place.z += 0.4;
          this.shafts.add(this.matrix.compose(place, straight, size), WEAPON_COLORS.bow);
        }
      }
    }
  }

  private drawWalkers(level: number, dt: number): void {
    this.walkers = this.walkers.filter((walker) => {
      if (walker.delay > 0) walker.delay -= dt;
      const dx = walker.toX - walker.x;
      const dz = walker.toZ - walker.z;
      const left = Math.hypot(dx, dz);
      const step = walker.delay > 0 ? 0 : walker.speed * dt;
      if (left <= step) return false;
      walker.x += (dx / left) * step;
      walker.z += (dz / left) * step;
      const stride = this.clock * 15 + walker.phase;
      const heading = Math.atan2(dx, dz);
      if (walker.kind === "boss") {
        this.bosses.add(OWN, level, { x: walker.x, z: walker.z, scale: 1, turn: heading * 0.5, clock: this.clock * 1.6, freed: 1 });
      } else if (walker.kind === "creature") {
        const y = Math.abs(Math.sin(this.clock * 9 + walker.phase)) * 0.6;
        // Turned halfway to the camera, so that the happy face stays visible.
        this.creatures.add({ ...walker, y, turn: heading * 0.5, stride }, walker.hue);
      } else {
        this.soldiers.add({ ...walker, turn: heading + Math.PI, stride }, this.uniform(walker.phase));
      }
      return true;
    });
  }

  private drawLabels(state: GameState, friends: readonly SideSquad[], dt: number): void {
    this.labels.begin();
    for (const { friend, x, z, squad } of friends) {
      const at = this.labels.project(x, 0, z + 1.1);
      // On a narrow screen the name stays inside the picture.
      const { text, size } = this.labels.fitted(friend.name, 104, 13, 10);
      const middle = Math.min(this.labels.width - 54, Math.max(54, at.x));
      this.labels.write(String(squad), { x: middle, y: at.y }, 15, "#ffffff", "rgba(59, 111, 176, 0.95)");
      this.labels.write(text, { x: middle, y: at.y + 21 }, size, "#1c1b19", "rgba(255, 255, 255, 0.88)");
    }
    for (const entity of [...state.entities].sort((p, q) => q.z - p.z)) {
      const x = this.shownX.get(entity.id) ?? laneX(entity.lane);
      if (entity.kind === "pickup") {
        const at = this.labels.project(x, 0.85, -entity.z + 0.1);
        this.labels.write(`+${entity.value}`, at, at.scale * 0.85, "#ffffff", null);
      } else if (entity.hp > 0 && (entity.kind !== "creature" || entity.size === "big" || entity.size === "boss")) {
        const top =
          entity.kind === "statue"
            ? 2.1
            : entity.kind === "roll"
              ? 1.75
              : entity.size === "boss"
                ? this.bosses.figure(OWN, state.level).height
                : CREATURE_SCALE[entity.size] * 1.95;
        const at = this.labels.project(x, top, -entity.z);
        const pill = entity.kind === "creature" ? "rgba(92, 84, 122, 0.92)" : "rgba(28, 27, 25, 0.82)";
        this.labels.write(String(entity.hp), at, Math.max(13, at.scale * 0.55), "#ffffff", pill);
      }
    }
    this.labels.drawFloats(dt);
  }

  /** One picture of the level. `others` are the friends on the lanes beside the own ones. */
  draw(state: GameState, events: readonly GameEvent[], dt: number, others: readonly Fellow<"creatures">[] = []): void {
    this.clock += dt;
    this.plantTrees(others.length);
    this.react(state, events);
    const batches = [this.soldiers, this.creatures, this.stars, this.shafts, this.tiles, this.bosses];
    for (const batch of batches) batch.begin();
    if (!this.isBossReady) {
      // Too small to be seen, only so that the graphics card has it ready and the game does not stop when it comes.
      this.isBossReady = true;
      this.bosses.add(OWN, state.level, { x: 0, z: 0, scale: 0.0001, turn: 0, clock: 0, freed: 0 });
    }
    this.syncProps(state, dt);
    this.drawSquad(state, Math.abs(state.targetLane - state.x) > 0.02);
    this.drawEntities(state, dt);
    this.drawShots(state);
    this.drawWalkers(state.level, dt);
    const friends = this.side.draw(others, performance.now() / 1000, performance.now());
    this.sparks.draw(dt);
    for (const batch of batches) batch.end();
    this.renderer.render(this.scene, this.camera);
    this.drawLabels(state, friends, dt);
  }

  dispose(): void {
    this.soldiers.dispose();
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
  }
}
