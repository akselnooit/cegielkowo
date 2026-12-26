import * as THREE from "three";
import { LabelLayer, Sparks } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import { cut } from "@/components/theme/shapes";
import { LUMPS } from "@/components/theme/signs";
import { color, hue, themed } from "@/components/theme/theme";
import {
  BELTS,
  HALF_BELT,
  directionOf,
  type BrickworksEvent,
  type BrickworksGame,
} from "@/lib/brickworks";

const BELT_GAP = 2.7;
/** The finished bricks lie in front of the belts, ten in a row. */
const PILE_Z = (BELTS / 2) * BELT_GAP + 0.9;
const PILE_SIZE = 0.68;
const BRICK = color(0xc8643c);
const STRIPE = color(0x6d675f);
const DUST = color(0xe9dcc8);
const FLYING_SECONDS = 0.7;

interface FlyingBrick {
  x: number;
  z: number;
  /** Its place in the pile. */
  slot: number;
  age: number;
  hue: THREE.Color;
}

const slotOf = (slot: number) => ({ x: -3.6 + (slot % 10) * 0.8, y: 0.18 + Math.floor(slot / 10) * 0.36 });

const beltZ = (belt: number) => (belt - (BELTS - 1) / 2) * BELT_GAP;

/** The belts of the brickworks from above, with clay, stones and the finished bricks. */
export class BrickworksScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 1, 80);
  private readonly labels: LabelLayer;
  private readonly sparks: Sparks;
  private readonly lumps: PartBatch;
  private readonly bricks: PartBatch;
  private readonly stripes: PartBatch;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly travel = Array.from({ length: BELTS }, () => 0);
  private readonly squash = new Map<number, number>();
  private flying: FlyingBrick[] = [];
  private readonly pile: THREE.Color[] = [];

  constructor(canvas: HTMLCanvasElement, labelCanvas: HTMLCanvasElement) {
    this.labels = new LabelLayer(labelCanvas, this.camera);
    this.renderer = this.keep(new THREE.WebGLRenderer({ canvas, antialias: true }));
    this.renderer.shadowMap.enabled = true;
    this.scene.background = color(0xe7d3b5);
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0xd9b48c), 2));
    const sun = this.keep(new THREE.DirectionalLight(hue(0xfff1d6), 2));
    sun.position.set(-5, 14, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.002;
    const box = sun.shadow.camera;
    box.left = box.bottom = -10;
    box.right = box.top = 10;
    this.scene.add(sun);

    const block = (size: [number, number, number], at: [number, number, number], hex: number) => {
      const mesh = new THREE.Mesh(
        this.keep(new THREE.BoxGeometry(...size)),
        this.keep(new THREE.MeshLambertMaterial({ color: hue(hex) }))
      );
      mesh.position.set(...at);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    block([80, 0.1, 80], [0, -0.6, 0], 0xe7d3b5);
    block([HALF_BELT * 2 + 0.6, 0.2, 1], [0, -0.1, PILE_Z], 0x8a5f3c);
    for (let belt = 0; belt < BELTS; belt++) {
      block([HALF_BELT * 2 + 4, 0.4, 1.45], [0, -0.3, beltZ(belt)], 0x57524b);
      for (const side of [-1, 1]) block([HALF_BELT * 2 + 4, 0.55, 0.12], [0, -0.25, beltZ(belt) + side * 0.76], 0xc8643c);
    }
    const batch = (shape: THREE.BufferGeometry, capacity: number, shadow = true) => {
      const item = this.keep(new PartBatch(shape, new THREE.MeshLambertMaterial(), capacity, shadow));
      this.scene.add(item.mesh);
      return item;
    };
    this.lumps = batch(themed(() => new THREE.SphereGeometry(0.56, 16, 12), () => new THREE.SphereGeometry(0.56, 16, 12), () => cut(new THREE.IcosahedronGeometry(0.58, 1)))(), 40);
    this.bricks = batch(new THREE.BoxGeometry(1.15, 0.5, 0.7), 60);
    this.stripes = batch(new THREE.BoxGeometry(0.1, 0.02, 1.35), BELTS * 14, false);
    this.sparks = this.keep(new Sparks(this.scene));
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.labels.resize(width, height, ratio);
    this.camera.aspect = width / height;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max((HALF_BELT + 0.3) / (half * this.camera.aspect), ((BELTS * BELT_GAP) / 2 + 2.6) / half);
    this.camera.position.set(0, distance * Math.sin(1.1), 0.4 + distance * Math.cos(1.1));
    this.camera.lookAt(0, 0, 0.4);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** The place on a belt under a finger. */
  beltAt(x: number, y: number): { belt: number; x: number } | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2((x / this.labels.width) * 2 - 1, 1 - (y / this.labels.height) * 2),
      this.camera
    );
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), new THREE.Vector3());
    if (!hit) return null;
    const belt = Math.round(hit.z / BELT_GAP + (BELTS - 1) / 2);
    return belt >= 0 && belt < BELTS ? { belt, x: hit.x } : null;
  }

  react(events: readonly BrickworksEvent[]): void {
    for (const event of events) {
      const z = beltZ(event.belt);
      if (event.type === "shaped") {
        const hue = event.bricks > 1 ? LUMPS.gold : BRICK;
        for (let i = 0; i < event.bricks; i++) {
          this.flying.push({ x: event.x, z, slot: this.pile.length + this.flying.length, age: -i * 0.12, hue });
        }
        this.sparks.burst(event.x, 0.5, z, hue, 24, 4);
        this.labels.float(`+${event.bricks}`, event.x, 0.8, z, true);
      } else {
        this.squash.set(event.belt, 0.2);
        this.sparks.burst(event.x, 0.5, z, event.type === "jammed" ? LUMPS.stone : DUST, 10, 3);
      }
    }
  }

  draw(game: BrickworksGame, dt: number): void {
    this.stripes.begin();
    this.lumps.begin();
    this.bricks.begin();
    const speed = dt > 0 ? 1.3 : 0;
    for (let belt = 0; belt < BELTS; belt++) {
      if (game.jams[belt] === 0) this.travel[belt] = (this.travel[belt] + speed * dt) % 1;
      this.squash.set(belt, Math.max(0, (this.squash.get(belt) ?? 0) - dt));
      for (let i = 0; i < 14; i++) {
        this.stripes.add(this.matrix.makeTranslation(i - 7 + this.travel[belt] * directionOf(belt), -0.09, beltZ(belt)), STRIPE);
      }
    }
    for (const lump of game.lumps) {
      // Clay that was tapped once is flat already and half a brick.
      const flat = lump.kind !== "stone" && lump.taps === 1 ? 0.62 : 1;
      const shake = game.jams[lump.belt] > 0 ? Math.sin(game.jams[lump.belt] * 50) * 0.05 : 0;
      const press = 1 - (this.squash.get(lump.belt) ?? 0);
      this.matrix.makeScale(2.1 - flat, flat * press, 1).setPosition(lump.x + shake, 0.42 * flat, beltZ(lump.belt));
      this.lumps.add(this.matrix, LUMPS[lump.kind]);
    }
    this.flying = this.flying.filter((brick) => {
      brick.age += dt;
      const t = Math.max(0, brick.age / FLYING_SECONDS);
      if (t >= 1) {
        this.pile.push(brick.hue);
        return false;
      }
      const goal = slotOf(brick.slot);
      const size = 1 - t * (1 - PILE_SIZE);
      this.matrix
        .makeRotationY(t * Math.PI * 2)
        .scale(this.size.setScalar(size))
        .setPosition(
          brick.x + (goal.x - brick.x) * t,
          0.5 + (goal.y - 0.5) * t + Math.sin(t * Math.PI) * 2.5,
          brick.z + (PILE_Z - brick.z) * t
        );
      this.bricks.add(this.matrix, brick.hue);
      return true;
    });
    this.pile.forEach((hue, slot) => {
      const { x, y } = slotOf(slot);
      this.matrix.makeScale(PILE_SIZE, PILE_SIZE, PILE_SIZE).setPosition(x, y, PILE_Z);
      this.bricks.add(this.matrix, hue);
    });
    for (const batch of [this.stripes, this.lumps, this.bricks]) batch.end();
    this.sparks.draw(dt);
    this.renderer.render(this.scene, this.camera);
    this.labels.begin();
    this.labels.drawFloats(dt);
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }
}
