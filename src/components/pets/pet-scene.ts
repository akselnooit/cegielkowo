import * as THREE from "three";
import { LabelLayer, Sparks } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import { Carers, type Carer, type CarerView } from "@/components/pets/carers";
import { PetKit, PetModel } from "@/components/pets/pet-model";
import { floss, fir, heart } from "@/components/theme/shapes";
import { color, hue, themed } from "@/components/theme/theme";
import {
  NEEDS,
  canHelp,
  chosenPet,
  type Need,
  type Pet,
  type PetEvent,
  type PetKind,
  type PetYard,
} from "@/lib/pet-care";
import { createRandom } from "@/lib/random";

const SPARK_COLORS: Partial<Record<PetEvent["type"], THREE.Color[]>> = {
  munch: [color(0x9a6a3c), color(0xc98a4b)],
  scrub: [color(0xffffff), color(0xbfe4f2)],
  blow: [color(0xdff1f7), color(0x8ccbe0)],
};
const GOLD = color(0xf0b32e);
const PINK = color(0xe88aa5);

/** Pictures for the tools. They are glyphs, because the same ones float over the meadow and on the buttons. */
export function toolPicture(tool: Need, kind: PetKind): string {
  if (tool === "food") return kind === "dog" ? "🦴" : "🐟";
  return { bath: "🧽", dry: "💨", trim: "✂️" }[tool];
}

export interface Touch {
  x: number;
  y: number;
}

/** The meadow with all pets, and a close view of the one that is being cared for. */
export class PetScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 160);
  private readonly labels: LabelLayer;
  private readonly sparks: Sparks;
  private readonly kit = new PetKit();
  private readonly models: PetModel[];
  private readonly carers: Carers;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private aspect = 1;
  private clock = 0;
  private settled = false;
  private heartIn = 0;

  constructor(canvas: HTMLCanvasElement, labelCanvas: HTMLCanvasElement, yard: PetYard) {
    this.labels = new LabelLayer(labelCanvas, this.camera);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = color(0xd3e8ee);
    this.scene.fog = new THREE.Fog(hue(0xd3e8ee), 45, 95);
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0xc3d3a4), 2));
    const sun = this.keep(new THREE.DirectionalLight(hue(0xfff1d6), 2));
    sun.position.set(-8, 18, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.002;
    const box = sun.shadow.camera;
    box.left = box.bottom = -13;
    box.right = box.top = 13;
    box.far = 50;
    this.scene.add(sun);
    this.plantMeadow();
    this.sparks = this.keep(new Sparks(this.scene));
    this.models = yard.pets.map((pet) => new PetModel(this.kit, pet.id, pet.kind));
    for (const model of this.models) this.scene.add(model.group);
    this.carers = this.keep(new Carers(this.scene));
  }

  /** Where somebody stands who has not chosen a pet yet: between the pets, where nobody covers their wishes. */
  private idleAt(place: number): { x: number; z: number } {
    const front = Math.max(...this.models.map((model) => model.group.position.z));
    return this.aspect < 1 ? { x: 0, z: front - 1.6 - place * 4.5 } : { x: [0, -3.3, 3.3][place] ?? 0, z: front - 1.6 };
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private plantMeadow(): void {
    const ground = new THREE.Mesh(
      this.keep(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2)),
      this.keep(new THREE.MeshLambertMaterial({ color: hue(0xb2d08e) }))
    );
    ground.receiveShadow = true;
    this.scene.add(ground);
    const random = createRandom(5);
    const batch = (shape: THREE.BufferGeometry, capacity: number, shadow: boolean) => {
      const item = this.keep(new PartBatch(shape, new THREE.MeshLambertMaterial(), capacity, shadow));
      this.scene.add(item.mesh);
      return item;
    };
    const flowers = batch(themed(() => new THREE.SphereGeometry(0.11, 8, 6), () => heart(0.26, true), () => new THREE.OctahedronGeometry(0.12))(), 260, false);
    const trunks = batch(new THREE.CylinderGeometry(0.2, 0.28, 1.4, 7), 40, true);
    const crowns = batch(themed(() => new THREE.SphereGeometry(1.5, 12, 10), () => floss(1.5, 2.8), () => fir(1.4, 4.2).translate(0, 0.4, 0))(), 40, true);
    const petals = [0xffffff, 0xf6d565, 0xe9a3b8, 0xb79ddb].map(color);
    const greens = [0x6f9f62, 0x7fb06a, 0x5f8f5b].map(color);
    const wood = color(0x7a5a3c);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 260; i++) {
      matrix.makeTranslation((random() * 2 - 1) * 16, 0.08, (random() * 2 - 1) * 16);
      flowers.add(matrix, petals[i % petals.length]);
    }
    for (let i = 0; i < 40; i++) {
      const x = -34 + (i * 68) / 39;
      const z = -15 - random() * 9;
      const size = 0.8 + random() * 0.7;
      trunks.add(matrix.makeScale(size, size, size).setPosition(x, 0.7 * size, z), wood);
      crowns.add(matrix.makeScale(size, size, size).setPosition(x, 2.4 * size, z), greens[i % 3]);
    }
    for (const item of [flowers, trunks, crowns]) item.end();
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.labels.resize(width, height, ratio);
    this.aspect = width / height;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    // Two pets side by side on a phone held upright, four on a wide screen.
    const columns = this.aspect < 1 ? 2 : 4;
    const rows = this.models.length / columns;
    this.models.forEach((model, i) => {
      const column = i % columns;
      const row = Math.floor(i / columns);
      model.group.position.set(
        (column - (columns - 1) / 2) * 3.3,
        0,
        (row - (rows - 1) / 2) * (columns === 2 ? 4.5 : 4.4)
      );
      model.group.rotation.y = (column - (columns - 1) / 2) * -0.16;
    });
    this.settled = false;
  }

  /** Where the camera stands and looks: at the whole meadow, or at one pet. */
  private view(yard: PetYard): { eye: THREE.Vector3; look: THREE.Vector3 } {
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const pet = chosenPet(yard);
    if (pet) {
      const { x, z } = this.models[pet.id].group.position;
      const distance = Math.max(1.9 / (half * this.aspect), 2.6 / half);
      return {
        eye: new THREE.Vector3(x + distance * 0.32, 1.3 + distance * 0.26, z + distance * 0.9),
        look: new THREE.Vector3(x, this.aspect < 1 ? 0.85 : 0.95, z + 0.2),
      };
    }
    const portrait = this.aspect < 1;
    const distance = portrait
      ? Math.max(3.9 / (half * this.aspect), 8.6 / half)
      : Math.max(7.6 / (half * this.aspect), 5.2 / half);
    const tilt = portrait ? 0.78 : 0.5;
    return {
      eye: new THREE.Vector3(0, distance * Math.sin(tilt), distance * Math.cos(tilt)),
      look: new THREE.Vector3(0, 0.6, portrait ? 0.4 : 0),
    };
  }

  private aim(touch: Touch): void {
    this.ray.setFromCamera(
      new THREE.Vector2((touch.x / this.labels.width) * 2 - 1, 1 - (touch.y / this.labels.height) * 2),
      this.camera
    );
  }

  /** The pet under a finger; close to one is enough, as small fingers miss a little. */
  petAt(touch: Touch): number | null {
    this.aim(touch);
    const middle = new THREE.Vector3();
    let best: number | null = null;
    let bestGap = 1.7;
    this.models.forEach((model, id) => {
      middle.copy(model.group.position).setY(1.2);
      const gap = this.ray.ray.distanceToPoint(middle);
      if (gap < bestGap) {
        best = id;
        bestGap = gap;
      }
    });
    return best;
  }

  /** The point of the chosen pet, or of its bowl, that a finger touches. */
  touchPoint(yard: PetYard, touch: Touch): THREE.Vector3 | null {
    const pet = chosenPet(yard);
    if (!pet) return null;
    this.aim(touch);
    const hit = this.ray.intersectObject(this.models[pet.id].group, true).find((item) => item.object.visible);
    if (hit) return hit.point;
    const middle = this.models[pet.id].group.position.clone().setY(1.2);
    return this.ray.ray.distanceToPoint(middle) < 1.5
      ? this.ray.ray.closestPointToPoint(middle, new THREE.Vector3())
      : null;
  }

  /** The tuft to cut at a point of the pet, or -1 when none grows within reach. */
  nearestTuft(pet: Pet, point: THREE.Vector3, reach: number): number {
    return this.models[pet.id].nearestTuft(pet, point, reach);
  }

  /** Shows what a touch did, at the place it was done. */
  react(yard: PetYard, events: readonly PetEvent[], point: THREE.Vector3 | null): void {
    const pet = chosenPet(yard);
    if (!pet) return;
    const model = this.models[pet.id];
    const at = point ?? model.group.position.clone().setY(1.4);
    for (const { type } of events) {
      if (type === "munch") {
        model.munch();
        const { x, z } = model.group.position;
        for (const hue of SPARK_COLORS.munch!) this.sparks.burst(x, 0.45, z + 1.35, hue, 1, 1.4);
      } else if (type === "scrub" || type === "blow") {
        for (const hue of SPARK_COLORS[type]!) this.sparks.burst(at.x, at.y, at.z, hue, 1, 2);
      } else if (type === "snip") {
        this.sparks.burst(at.x, at.y, at.z, color(0xc9a67a), 14, 2.4);
      } else if (type === "cuddle") {
        model.rejoice(0.3);
        if (this.heartIn > 0) continue;
        this.heartIn = 0.28;
        this.labels.float("♥", at.x, at.y + 0.3, at.z, false);
      } else if (type === "cared") {
        model.rejoice(3);
        this.sparks.burst(at.x, 2, at.z, GOLD, 60, 5);
        this.sparks.burst(at.x, 2, at.z, PINK, 50, 5);
      } else {
        model.rejoice(0.8);
      }
    }
  }

  /** The names of friends, and a heart now and then over whoever is busy with a pet. */
  private drawCarers(carers: readonly CarerView[]): void {
    for (const { who, name, x, y, z, isBusy } of carers) {
      // The player knows their own name.
      if (who === 0) continue;
      const at = this.labels.project(x, y, z);
      const fitted = this.labels.fitted(name, 116, Math.min(16, Math.max(11, at.scale * 0.24)), 10);
      this.labels.write(fitted.text, at, fitted.size, "#ffffff", "rgba(59, 111, 176, 0.95)");
      const beat = (this.clock * 0.9 + who * 0.4) % 1;
      if (isBusy && beat < 0.7) {
        this.labels.write("♥", { x: at.x, y: at.y - 18 - beat * 22 }, 22, "#d9607e", null);
      }
    }
  }

  private drawLabels(yard: PetYard, tool: Need, touch: Touch | null, carers: readonly CarerView[], dt: number): void {
    this.labels.begin();
    this.drawCarers(carers);
    const chosen = chosenPet(yard);
    if (!chosen) {
      for (const pet of yard.pets) {
        const { x, z } = this.models[pet.id].group.position;
        const at = this.labels.project(x, 3.05, z);
        const size = Math.min(24, Math.max(13, at.scale * 0.34));
        const wishes = NEEDS.filter((need) => need !== "dry" && canHelp(pet, need));
        const text = wishes.map((need) => toolPicture(need, pet.kind)).join("") || "❤️";
        this.labels.write(text, at, size, "#1c1b19", "rgba(255, 255, 255, 0.88)");
      }
    } else if (touch) {
      // Above the finger, which would hide it otherwise.
      this.labels.write(toolPicture(tool, chosen.kind), { x: touch.x, y: touch.y - 46 }, 52, "#1c1b19", null);
    }
    this.labels.drawFloats(dt);
  }

  /** One picture of the meadow. `carers` are the player and the friends beside them. */
  draw(yard: PetYard, tool: Need, touch: Touch | null, dt: number, carers: readonly Carer[] = []): void {
    this.clock += dt;
    this.heartIn = Math.max(0, this.heartIn - dt);
    const { eye, look } = this.view(yard);
    const share = this.settled ? Math.min(1, dt * 5) : 1;
    this.settled = true;
    this.eye.lerp(eye, share);
    this.look.lerp(look, share);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
    for (const pet of yard.pets) {
      const model = this.models[pet.id];
      const close = yard.chosen === pet.id;
      model.group.visible = yard.chosen === null || close;
      model.update(pet, this.clock, dt, close);
    }
    const figures = this.carers.draw(
      carers,
      yard.chosen,
      (pet) => this.models[pet].group.position,
      (place) => this.idleAt(place),
      this.clock,
      dt
    );
    this.sparks.draw(dt);
    this.renderer.render(this.scene, this.camera);
    this.drawLabels(yard, tool, touch, figures, dt);
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
    this.kit.dispose();
    this.renderer.dispose();
  }
}
