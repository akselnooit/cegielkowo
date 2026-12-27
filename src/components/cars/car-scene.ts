import * as THREE from "three";
import { BuildingField } from "@/components/village/building-parts";
import { CAR_BACK, CarModel, SlingModel, createFinishGate, createRecordGate } from "@/components/cars/car-model";
import { GroundStrip, PIECE, groundHeight, groundPitch } from "@/components/cars/car-ground";
import { createScenery, type Scenery } from "@/components/cars/car-scenery";
import { FriendCars, type FriendCar } from "@/components/cars/friend-cars";
import { CREATURE_COLORS, CreatureBatch } from "@/components/shared/creature-figure";
import { LabelLayer, Sparks } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import type { Fellow } from "@/components/shared/together-link";
import { NOTE } from "@/components/theme/signs";
import { color, dyedColor, hue } from "@/components/theme/theme";
import { CURB, ROAD_HALF, isOnCurb, isRideOver, metresOf, type CarEvent, type CarRide } from "@/lib/car-game";
import type { CarSkin } from "@/lib/skins";

const WHITE = color(0xffffff);
const CURB_COLORS = [color(0xe0533d), WHITE];
const NOTE_MIDDLE = new THREE.Color(0xe4f5d4);
const GOLD = color(0xf0b32e);
const FIRE = [color(0xf08a2c), GOLD];
const CONFETTI = [0xe0533d, 0xf0b32e, 0x4fae6b, 0x3b7fc4, 0x9b59c9].map(dyedColor);

/** Metres of road drawn in front of the car and behind it. */
const AHEAD = 165;
const BEHIND = 14;
/** One thing stands on each side of the road in every slot. */
const SLOT = 11;
const SIGN_EVERY = 50;
/** Half the depth of what stands behind the small things along the road. */
const HOUSE_HALF = 3.6;
/** How far back the fully stretched slingshot pulls the car. */
const PULL_BACK = 7;
const FAR_AWAY = 175;
const FRIEND_PILL = "rgba(59, 111, 176, 0.95)";

/** The same whole number for the same place on the road, whatever the ride. */
function pickFor(slot: number, side: number, row: number): number {
  const mixed = Math.imul(slot * 4 + side * 2 + row + 1, 2654435761);
  return ((mixed ^ (mixed >>> 15)) >>> 0) % 9973;
}

/** Draws one ride. The road runs towards -z, and the metres of the ride are the units of the scene. */
export class CarScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 260);
  private readonly labels: LabelLayer;
  private readonly sparks: Sparks;
  private readonly creatures: CreatureBatch;
  private readonly things: BuildingField;
  private readonly stripes: PartBatch;
  private readonly notes: PartBatch;
  private readonly noteMiddles: PartBatch;
  private readonly scenery: Scenery;
  private readonly car: CarModel;
  private readonly sling: SlingModel;
  private readonly finishGate = createFinishGate();
  private readonly recordGate = createRecordGate();
  private readonly friends = new FriendCars();
  private drawnAt = 0;
  private readonly strips: GroundStrip[];
  private readonly sunDisc = new THREE.Group();
  private readonly light = new THREE.DirectionalLight(hue(0xfff1d6), 2.3);
  private readonly disposables: { dispose(): void }[] = [];
  private clock = 0;
  /** Seconds since the shot and since the end of the ride. */
  private flying = 0;
  private resting = 0;
  /** What is left of the pull, in metres behind the starting line. */
  private back = 0;
  private viewX = 0;
  private viewY = 0;
  /** How far the nose of the car points up. */
  private pitch = 0;
  /** What is left of the bounce after a jump, from 1 to 0. */
  private bounce = 0;
  /** The camera steps back with the pulled car and catches up smoothly after the shot. */
  private viewBack = 0;
  private distance = 12;
  private fov = 50;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, labelCanvas: HTMLCanvasElement, ride: CarRide, skin: CarSkin) {
    this.labels = new LabelLayer(labelCanvas, this.camera);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scenery = createScenery(ride.place);
    this.scene.background = color(this.scenery.sky);
    this.scene.fog = new THREE.Fog(hue(this.scenery.sky), 70, 210);
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(this.scenery.ground), 2.1));
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.bias = -0.002;
    const box = this.light.shadow.camera;
    box.left = box.bottom = -30;
    box.right = box.top = 30;
    box.far = 90;
    this.keep(this.light);
    this.scene.add(this.light, this.light.target);

    this.strips = [
      new GroundStrip(500, 40, AHEAD + 10, -0.06, hue(this.scenery.ground)),
      new GroundStrip(ROAD_HALF * 2, 40, AHEAD + 10, 0, hue(this.scenery.road)),
    ];
    for (const strip of this.strips) this.scene.add(this.keep(strip).mesh);
    this.addSun();

    this.things = this.keep(new BuildingField(this.scene, 1500));
    this.creatures = this.keep(new CreatureBatch(this.scene, 30));
    this.sparks = this.keep(new Sparks(this.scene, (z) => groundHeight(-z)));
    this.stripes = this.batch(new THREE.BoxGeometry(1, 0.06, 1), 160, false);
    this.notes = this.batch(new THREE.BoxGeometry(1.15, 0.66, 0.08), 90);
    this.noteMiddles = this.batch(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14).rotateX(Math.PI / 2), 90, false);
    this.car = new CarModel(ride.upgrades.car, skin);
    this.sling = new SlingModel(ride.upgrades.sling);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private batch(geometry: THREE.BufferGeometry, capacity: number, shadow = true): PartBatch {
    const batch = this.keep(new PartBatch(geometry, new THREE.MeshLambertMaterial(), capacity, shadow));
    batch.mesh.receiveShadow = true;
    this.scene.add(batch.mesh);
    return batch;
  }

  private addSun(): void {
    const glow = (radius: number, hex: number, opacity: number, z: number) => {
      const disc = new THREE.Mesh(
        this.keep(new THREE.CircleGeometry(radius, 40)),
        this.keep(
          new THREE.MeshBasicMaterial({ color: hue(hex), opacity, transparent: true, fog: false, depthWrite: false })
        )
      );
      disc.position.z = z;
      disc.renderOrder = -1;
      this.sunDisc.add(disc);
    };
    glow(26, 0xfff6cf, 0.28, -0.2);
    glow(17, 0xffefab, 0.45, -0.1);
    glow(10.5, 0xffd84f, 1, 0);
    this.scene.add(this.sunDisc);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.labels.resize(width, height, ratio);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.fov = aspect < 1 ? 60 : 46;
    // The whole road and a little of both sides have to fit where the car is, also on a phone held upright.
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(this.fov / 2)) * aspect;
    this.distance = Math.max(13.5, (ROAD_HALF * 1.3) / halfWidth);
  }

  private aim({ distance, x, speed, air }: CarRide, dt: number): void {
    // Following the car only half the way keeps the edges of the road where the finger expects them.
    this.viewX += (x * 0.5 - this.viewX) * Math.min(1, dt * 8);
    this.viewBack += (this.back - this.viewBack) * Math.min(1, dt * 7);
    // It comes down a little after the car, so that a slope is felt, and rises only half as high as a jump.
    const road = groundHeight(distance);
    this.viewY += (road + air * 0.5 - this.viewY) * Math.min(1, dt * 6);
    const z = this.viewBack - distance;
    const upright = this.camera.aspect < 1;
    const eye = this.distance * (upright ? 0.5 : 0.42);
    const target = z - (upright ? 13 : 11);
    this.camera.fov = this.fov * (1 + Math.min(0.2, speed / 350));
    const behind = z + this.distance * 0.86;
    const eyeY = Math.max(this.viewY + eye, groundHeight(-behind) + 2.5);
    const targetY = this.viewY + 0.6 + (groundHeight(-target) - road) * 0.6;
    this.camera.position.set(this.viewX, eyeY, behind);
    this.camera.lookAt(this.viewX * 0.8, targetY, target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const down = Math.atan2(eyeY - targetY, this.camera.position.z - target);
    const top = THREE.MathUtils.degToRad(this.fov / 2) - down;
    this.sunDisc.position.set(
      this.viewX + (upright ? -16 : -30),
      eyeY + Math.tan(Math.max(0.06, top * 0.55)) * FAR_AWAY,
      z - FAR_AWAY
    );
    this.light.position.set(x - 14, road + 34, z + 2);
    this.light.target.position.set(x, road, z - 14);
    for (const strip of this.strips) strip.lay(distance);
  }

  /** The place across the road, at the car, under a point of the screen given in pixels from the left. */
  roadAtScreen(ride: CarRide, x: number): number {
    const z = -ride.distance;
    const y = groundHeight(ride.distance);
    const left = this.labels.project(-1, y, z).x;
    const right = this.labels.project(1, y, z).x;
    return ((x - left) / (right - left)) * 2 - 1;
  }

  private react(ride: CarRide, events: readonly CarEvent[]): void {
    const z = -ride.distance;
    const y = groundHeight(ride.distance);
    for (const event of events) {
      if (event.type === "launched") {
        this.sparks.burst(0, 0.4, PULL_BACK * ride.pull + CAR_BACK, WHITE, 40, 5);
      } else if (event.type === "collected") {
        this.sparks.burst(event.note.x, y + ride.air + 0.9, z - 1, NOTE, 7, 3);
      } else if (event.type === "rumbled") {
        this.sparks.burst(ride.x + Math.sign(ride.x) * 0.8, y + 0.2, z, CURB_COLORS[0], 1, 2);
      } else if (event.type === "leftRoad") {
        this.sparks.burst(ride.x, y + 0.4, z, color(this.scenery.ground).multiplyScalar(0.8), 50, 5);
      } else if (event.type === "flew") {
        for (const side of [-0.7, 0.7]) this.sparks.burst(ride.x + side, y + ride.air + 0.3, z + 1, GOLD, 8, 2.5);
      } else if (event.type === "landed") {
        this.bounce = 1;
        this.sparks.burst(ride.x, y + 0.2, z, WHITE, 22, 4.5);
      } else if (event.type === "record") {
        this.celebrate(z - 6, 22);
      } else if (event.type === "finished") {
        this.celebrate(z - 1, event.record ? 40 : 16);
      }
    }
  }

  private celebrate(z: number, count: number): void {
    CONFETTI.forEach((hue, i) => {
      const side = (i / (CONFETTI.length - 1)) * 2 - 1;
      this.sparks.burst(side * ROAD_HALF, groundHeight(-z) + 3.4, z, hue, count, 4);
    });
  }

  /** Puts a thing on the ground, tipped as the ground is, or upright when it has to stand straight. */
  private show(thing: THREE.Object3D, x: number, z: number, turn = 0, pitch = groundPitch(-z)): void {
    thing.position.set(x, groundHeight(-z), z);
    thing.rotation.set(pitch, turn, 0);
    this.draw3D(thing);
  }

  private draw3D(thing: THREE.Object3D): void {
    thing.updateMatrixWorld(true);
    this.things.add(thing);
  }

  private drawSides(at: number): void {
    const { near, far, horizon } = this.scenery;
    const first = Math.floor((at - BEHIND) / SLOT);
    const last = Math.floor((at + AHEAD) / SLOT);
    for (let slot = first; slot <= last; slot++) {
      for (const side of [-1, 1]) {
        const turn = (-side * Math.PI) / 2;
        const z = -(slot + 0.5) * SLOT;
        const big = pickFor(slot, side, 1);
        this.showHouse(far[big % far.length], side * (ROAD_HALF + 10.5 + (big % 4)), z, turn);
        const small = pickFor(slot, side, 0);
        if (small % 4 === 0) this.cheer(small, side, z);
        else this.show(near[small % near.length], side * (ROAD_HALF + 2.4), z + SLOT / 2, turn);
      }
    }
    this.show(horizon, 0, -at - FAR_AWAY + 15, 0, 0);
  }

  /** A big thing stands upright, and deep enough in a slope that no corner hangs in the air. */
  private showHouse(thing: THREE.Object3D, x: number, z: number, turn: number): void {
    const y = Math.min(groundHeight(-z - HOUSE_HALF), groundHeight(-z + HOUSE_HALF));
    thing.position.set(x, y, z);
    thing.rotation.set(0, turn, 0);
    this.draw3D(thing);
  }

  /** Two creatures that jump and watch the car go by. */
  private cheer(pick: number, side: number, z: number): void {
    for (const i of [0, 1]) {
      const at = z + i * 1.5;
      const phase = this.clock * 6 + pick + i * 1.7;
      this.creatures.add(
        {
          x: side * (ROAD_HALF + 2 + i * 0.4),
          y: groundHeight(-at) + Math.abs(Math.sin(phase)) * 0.5,
          z: at,
          scale: 0.85,
          turn: -side * 0.8,
          stride: phase,
        },
        CREATURE_COLORS[(pick + i) % CREATURE_COLORS.length]
      );
    }
  }

  private strip(x: number, z: number, width: number, length: number, hue: THREE.Color): void {
    this.turn.setFromEuler(this.euler.set(groundPitch(-z), 0, 0));
    this.matrix.compose(this.place.set(x, groundHeight(-z) + 0.01, z), this.turn, this.size.set(width, 1, length));
    this.stripes.add(this.matrix, hue);
  }

  private drawRoad(at: number): void {
    const first = Math.floor((at - BEHIND) / PIECE);
    const last = Math.floor((at + AHEAD) / PIECE);
    for (let piece = first; piece <= last; piece++) {
      const z = -(piece + 0.5) * PIECE;
      const hue = CURB_COLORS[Math.abs(piece) % 2];
      for (const side of [-1, 1]) this.strip(side * (ROAD_HALF - CURB / 2), z, CURB, PIECE, hue);
      if (piece % 3 === 0) this.strip(0, z, 0.2, 3, WHITE);
    }
    for (const metres of this.signs(at)) this.strip(0, -metres, (ROAD_HALF - CURB) * 2, 0.4, WHITE);
  }

  /** The round distances that are in sight, closest first. */
  private signs(at: number): number[] {
    const next = Math.max(1, Math.ceil((at - 2) / SIGN_EVERY)) * SIGN_EVERY;
    return [next, next + SIGN_EVERY].filter((metres) => metres < at + 110);
  }

  private drawNotes(ride: CarRide): void {
    for (const note of ride.notes) {
      this.euler.set(-0.25, Math.sin(this.clock * 3 + note.id) * 0.5, 0);
      this.place.set(note.x, groundHeight(note.at) + 0.85 + Math.sin(this.clock * 4 + note.id) * 0.08, -note.at);
      this.matrix.compose(this.place, this.turn.setFromEuler(this.euler), this.size.setScalar(1));
      this.notes.add(this.matrix, NOTE);
      this.noteMiddles.add(this.matrix, NOTE_MIDDLE);
    }
  }

  /** The car after the ride left the road: a hop into whatever grows there, a spin and a stop. */
  private strayed(ride: CarRide): { x: number; y: number; z: number; spin: number } {
    if (ride.status !== "off") return { x: 0, y: 0, z: 0, spin: 0 };
    const side = Math.sign(ride.x);
    const eased = 1 - Math.exp(-this.resting * 2.6);
    const hop = Math.min(1, this.resting / 0.55);
    return {
      x: side * eased * 1.9,
      y: Math.sin(hop * Math.PI) * 0.9,
      z: -eased * Math.min(9, 2 + ride.speed * 0.2),
      spin: -side * eased * 2.2,
    };
  }

  private drawCar(ride: CarRide, dt: number): { x: number; y: number; z: number } {
    this.back = ride.status === "waiting" ? ride.pull * PULL_BACK : Math.max(0, this.back - dt * 45);
    const stray = this.strayed(ride);
    const x = ride.x + stray.x;
    const z = -ride.distance + this.back + stray.z;
    const shaking = ride.status === "rolling" && isOnCurb(ride.x) ? Math.sin(this.clock * 70) * 0.05 : 0;
    this.bounce = Math.max(0, this.bounce - dt * 2.6);
    const dip = Math.sin(this.bounce * Math.PI * 2) * this.bounce * 0.16;
    // A car that left the road in the middle of a jump still has to come down.
    const air = ride.air * Math.max(0, 1 - this.resting * 2.5);
    const y = groundHeight(-z) + air + stray.y + Math.abs(shaking) + dip;
    const nose = air > 0.05 ? Math.atan2(ride.rise, Math.max(8, ride.speed)) * 0.7 : groundPitch(-z);
    this.pitch += (nose - this.pitch) * Math.min(1, dt * 9);
    const heading = -ride.slide * 0.05 + stray.spin;
    const { group } = this.car;
    group.position.set(x, y, z);
    group.rotation.set(this.pitch, heading, ride.slide * 0.018 + shaking);
    this.car.roll(ride.distance - this.back);
    this.draw3D(group);
    const happy = isRideOver(ride) ? Math.abs(Math.sin(this.clock * 8)) * 0.25 : 0;
    this.creatures.add(
      { x, ...this.seat(y, z, this.pitch, happy), scale: 0.72, turn: Math.PI + heading, stride: 0 },
      CREATURE_COLORS[0]
    );

    if (this.car.fiery && ride.status === "rolling" && ride.speed > 8 && dt > 0) {
      for (const side of [-0.42, 0.42]) {
        this.sparks.burst(x + side, y + 0.5, z + CAR_BACK + 0.3, FIRE[side > 0 ? 0 : 1], 1, 1.4);
      }
    }
    return { x, y, z };
  }

  /** The driver sits a little behind the middle of the car and is tipped together with it. */
  private seat(y: number, z: number, pitch: number, hop: number): { y: number; z: number } {
    const [up, back] = [0.5 + hop, 0.25];
    return {
      y: y + up * Math.cos(pitch) - back * Math.sin(pitch),
      z: z + up * Math.sin(pitch) + back * Math.cos(pitch),
    };
  }

  /** The cars of the others, each with a creature at the wheel, and a flag where their last ride ended. */
  private drawFriends(friends: readonly FriendCar[], ride: CarRide): void {
    for (const { friend, model, x, at, heading, isOver, finish } of friends) {
      const isInSight = (metres: number) => metres > ride.distance - BEHIND && metres < ride.distance + AHEAD;
      if (finish !== null && isInSight(finish)) this.show(this.friends.flag, -ROAD_HALF - 0.9 - friend.place * 0.5, -finish);
      if (!isInSight(at)) continue;
      this.show(model.group, x, -at, heading);
      const happy = isOver ? Math.abs(Math.sin(this.clock * 8 + friend.place)) * 0.25 : 0;
      this.creatures.add(
        { x, ...this.seat(groundHeight(at), -at, groundPitch(at), happy), scale: 0.72, turn: Math.PI + heading, stride: 0 },
        CREATURE_COLORS[(friend.place + 1) % CREATURE_COLORS.length]
      );
    }
  }

  private drawFriendLabels(friends: readonly FriendCar[], ride: CarRide): void {
    // From the back to the front, so that the closest name is on top.
    for (const { friend, x, at, isOver, finish } of [...friends].sort((a, b) => b.at - a.at)) {
      if (at > ride.distance + AHEAD || at < ride.distance - 4) continue;
      const over = this.labels.project(x, groundHeight(at) + 2.75, -at);
      const { text, size } = this.labels.fitted(friend.name, 120, Math.min(17, Math.max(11, over.scale * 0.5)), 10);
      this.labels.write(text, over, size, "#1c1b19", "rgba(255, 255, 255, 0.9)");
      if (isOver) this.labels.write(`${finish} m`, { x: over.x, y: over.y - size * 1.5 }, size * 1.15, "#ffffff", FRIEND_PILL);
    }
  }

  private drawSling(ride: CarRide, carZ: number, dt: number): void {
    if (ride.status !== "waiting") this.flying += dt;
    if (ride.distance > BEHIND + 10) return;
    if (carZ + CAR_BACK > 0) this.sling.stretch(ride.x, carZ + CAR_BACK, 0.7);
    else this.sling.release(this.flying);
    this.draw3D(this.sling.group);
  }

  private drawGates(ride: CarRide): void {
    if (ride.best > 0 && ride.best < ride.distance + AHEAD && ride.best > ride.distance - BEHIND) {
      this.show(this.recordGate, 0, -ride.best);
    }
    if (ride.status !== "stopped") return;
    // The gate drops from the sky and settles with one small bounce.
    const fall = Math.min(1, this.resting / 0.35);
    const bounce = this.resting > 0.35 ? Math.abs(Math.sin((this.resting - 0.35) * 12)) * Math.exp(-this.resting * 5) : 0;
    this.finishGate.position.set(0, groundHeight(ride.distance + 2.6) + (1 - fall * fall) * 14 + bounce, -ride.distance - 2.6);
    this.draw3D(this.finishGate);
  }

  private drawLabels(ride: CarRide, car: { x: number; y: number; z: number }, friends: readonly FriendCar[], dt: number): void {
    this.labels.begin();
    this.drawFriendLabels(friends, ride);
    for (const metres of this.signs(ride.distance)) {
      const at = this.labels.project(ROAD_HALF + 1.6, groundHeight(metres) + 1.3, -metres);
      this.labels.write(String(metres), at, Math.min(40, Math.max(13, at.scale * 1.1)), "#ffffff", "rgba(74, 107, 83, 0.95)");
    }
    const toRecord = ride.best - ride.distance;
    if (ride.best > 0 && toRecord > -2 && toRecord < 120) {
      const at = this.labels.project(0, groundHeight(ride.best) + 5.4, -ride.best);
      this.labels.write(`★ ${ride.best}`, at, Math.min(40, Math.max(14, at.scale * 1.1)), "#ffffff", "rgba(154, 123, 79, 0.95)");
    }
    if (isRideOver(ride)) {
      const at = this.labels.project(car.x, car.y + 3.6, car.z);
      const size = Math.min(64, Math.max(34, at.scale * 1.3)) * Math.min(1, this.resting * 4);
      if (size > 1) this.labels.write(`${metresOf(ride)} m`, at, size, "#ffffff", "rgba(28, 27, 25, 0.88)");
    }
    this.labels.drawFloats(dt);
  }

  /** One picture of the ride. `others` are the friends on the same road. */
  draw(ride: CarRide, events: readonly CarEvent[], dt: number, others: readonly Fellow<"cars">[] = []): void {
    this.clock += dt;
    if (isRideOver(ride)) this.resting += dt;
    this.react(ride, events);

    const batches = [this.things, this.creatures, this.stripes, this.notes, this.noteMiddles];
    for (const batch of batches) batch.begin();
    const car = this.drawCar(ride, dt);
    // Friends drive on also while this ride is paused.
    const now = performance.now();
    const friends = this.friends.update(others, { x: car.x, at: -car.z }, Math.min(0.1, (now - this.drawnAt) / 1000), now);
    this.drawnAt = now;
    this.drawFriends(friends, ride);
    this.aim(ride, dt);
    this.drawSling(ride, car.z, dt);
    this.drawSides(ride.distance);
    this.drawRoad(ride.distance);
    this.drawNotes(ride);
    this.drawGates(ride);
    for (const batch of batches) batch.end();

    this.sparks.draw(dt);
    this.renderer.render(this.scene, this.camera);
    this.drawLabels(ride, car, friends, dt);
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
  }
}
