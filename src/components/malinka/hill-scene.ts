import * as THREE from "three";
import { FighterModel, type Stand } from "@/components/malinka/fighter-model";
import { HandsView, type HandsMotion } from "@/components/malinka/hands-view";
import { HillGround } from "@/components/malinka/hill-ground";
import type { Drop, Seen } from "@/components/malinka/hill-link";
import { LIGHTS, TEAM_COLORS, type Light, type Weather } from "@/components/malinka/hill-paints";
import { HillScenery } from "@/components/malinka/hill-scenery";
import { Flakes, HillSky } from "@/components/malinka/hill-sky";
import { snowman } from "@/components/malinka/hill-things";
import { MUZZLE, forgetLaunchers, launcherShape } from "@/components/malinka/launcher-models";
import { Pile } from "@/components/malinka/pile";
import { SnowEffects } from "@/components/malinka/snow-effects";
import type { Look } from "@/lib/avatar";
import type { Spot } from "@/lib/cave-grid";
import { isArm, wayOf, type ThrowId } from "@/lib/malinka-arms";
import { TABLE, TRACK, TRACK_HALF, groundHeight, heightOn } from "@/lib/malinka-ground";
import type { Cannon, Team } from "@/lib/malinka-match";
import { FLAG } from "@/lib/malinka-words";
import type { Cloud } from "@/lib/malinka-throws";
import type { LauncherSkin } from "@/lib/skins";

/** How well everything is drawn. A phone that is too slow for one way gets the next one: aiming smoothly is worth more. */
export const QUALITIES = [
  { sharpness: 1, shadows: 0, flakes: 0.35, antialias: false },
  { sharpness: 1.35, shadows: 1024, flakes: 0.7, antialias: true },
  { sharpness: 2, shadows: 2048, flakes: 1, antialias: true },
] as const;
export type Quality = 0 | 1 | 2;

/** Slower than so many seconds for a picture is too slow, when it goes on for so long. */
const SLOW = 1 / 27;
const SLOW_FOR = 3.5;
/** How far from the eye shadows are drawn. */
const SHADOWS = 36;

/** One of the ten with everything one can see of them. */
export interface ShownFighter {
  seen: Seen;
  /** Null for the body of a robot. */
  look: Look | null;
  launcher: LauncherSkin;
  /** For somebody in a film; for all others the hill tells whether they have boards under their feet. */
  skis?: Stand["skis"];
}

/** From where one looks at the hill. */
export interface View {
  eye: Spot;
  turn: number;
  tilt: number;
  /** To the side, for a moment after a hit. */
  roll: number;
  /** How much closer everything comes through a scope. */
  zoom: number;
}

interface Known {
  model: FighterModel;
  look: Look | null;
  team: Team;
}

/** Whether somebody is on the track or in the air behind it, and has boards under their feet. */
export function skisOf({ x, y, z, speedZ, flags }: Pick<Seen, "x" | "y" | "z" | "speedZ" | "flags">): Stand["skis"] {
  if (Math.abs(x) > TRACK_HALF + 6 || speedZ < 4) return "none";
  if (z <= TABLE.z && Math.abs(x) <= TRACK_HALF + 0.2 && z >= TRACK[0][0] && y > heightOn(TRACK, z) - 0.7) return "track";
  return z > TABLE.z && z < 24 && (flags & FLAG.stands) === 0 && speedZ > 7 ? "air" : "none";
}

/** Everything one sees on the ski jump. */
export class HillScene {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.07, 900);
  readonly scene = new THREE.Scene();
  readonly scenery: HillScenery;
  readonly effects: SnowEffects;
  readonly hands: HandsView;
  private readonly light: Light;
  private readonly sun: THREE.DirectionalLight;
  private readonly ground: HillGround;
  private readonly sky: HillSky;
  private readonly flakes: Flakes;
  private readonly coat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly fighters = new Map<number, Known>();
  private readonly snowShapes = new Map<string, THREE.BufferGeometry>();
  private readonly snowmen = new Map<number, THREE.Mesh>();
  private readonly drops = new Map<number, THREE.Mesh>();
  private readonly blobs: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly point = new THREE.Vector3();
  private readonly size = { width: 1, height: 1, ratio: 1 };
  private slow = 0;
  private pictures = 0;
  private wide = 74;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    readonly weather: Weather,
    private quality: Quality,
    /** The device cannot keep up, and from now on less is drawn. */
    private readonly onSlow: (quality: Quality) => void
  ) {
    this.light = LIGHTS[weather];
    const { light } = this;
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.scene.add(new THREE.HemisphereLight(light.above, light.below, light.allAround));
    this.sun = new THREE.DirectionalLight(light.sun, light.sunLight);
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { left: -SHADOWS, right: SHADOWS, top: SHADOWS, bottom: -SHADOWS, near: 1, far: 190 });
    this.scene.add(this.sun, this.sun.target);
    this.sky = new HillSky(this.scene, light);
    this.ground = new HillGround();
    this.scene.add(this.ground.group);
    this.scenery = new HillScenery(this.scene, light);
    this.effects = new SnowEffects(this.scene, light, this.coat);
    this.hands = new HandsView(this.coat, light);
    this.flakes = new Flakes(this.scene, light.flakes);
    // Without real shadows every figure still stands on a dark spot, or it would seem to float.
    this.blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.36, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5d7896, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 12);
    this.blobs.frustumCulled = false;
    this.scene.add(this.blobs);
    this.useQuality();
  }

  private useQuality(): void {
    const { shadows } = QUALITIES[this.quality];
    this.sun.castShadow = shadows > 0;
    if (shadows > 0 && this.sun.shadow.mapSize.x !== shadows) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(shadows, shadows);
    }
    this.blobs.visible = shadows === 0;
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    this.slow = 0;
    this.useQuality();
    this.resize(this.size.width, this.size.height, this.size.ratio);
  }

  resize(width: number, height: number, ratio: number): void {
    Object.assign(this.size, { width, height, ratio });
    this.renderer.setPixelRatio(Math.min(QUALITIES[this.quality].sharpness, ratio));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Held upright one sees as much as possible to the sides, without everything getting bent.
    this.wide = width < height ? 88 : Math.min(74, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(98 / 2)) / this.camera.aspect)));
    this.hands.resize(width, height);
  }

  /** Draws less from now on when the device has been too slow for a while. */
  private keepUp(dt: number): void {
    this.slow = dt > SLOW ? this.slow + dt : Math.max(0, this.slow - dt * 1.5);
    if (this.slow < SLOW_FOR || this.quality === 0) return;
    this.setQuality((this.quality - 1) as Quality);
    this.onSlow(this.quality);
  }

  // Figures ---------------------------------------------------------------------------------------------------

  private modelOf(who: number, team: Team, look: Look | null): FighterModel {
    const known = this.fighters.get(who);
    if (known && known.team === team && JSON.stringify(known.look) === JSON.stringify(look)) return known.model;
    known?.model.dispose();
    const model = new FighterModel(team, look, this.coat);
    this.scene.add(model.root);
    this.fighters.set(who, { model, look, team });
    return model;
  }

  recoil(who: number): void {
    this.fighters.get(who)?.model.recoil();
  }

  /** Where a shot of somebody begins to be seen. */
  muzzleOf(who: number, hands: Seen["hands"]): THREE.Vector3 | null {
    const known = this.fighters.get(who);
    return known && known.model.root.visible ? known.model.muzzle(isArm(hands) ? MUZZLE[hands] : 0.3, this.point) : null;
  }

  private drawFighters(fighters: readonly ShownFighter[], dt: number, clock: number): void {
    for (const { model } of this.fighters.values()) model.root.visible = false;
    let blobs = 0;
    for (const { seen, look, launcher, skis = skisOf(seen) } of fighters) {
      const { who, team, x, y, z, turn, tilt, crouch, speedX, speedZ, flags, hands } = seen;
      const model = this.modelOf(who, team, look);
      model.root.visible = true;
      model.take(hands, launcher);
      model.place(
        { x, y, z, turn, tilt, crouch, speedX, speedZ, stands: (flags & FLAG.stands) > 0, reloads: (flags & FLAG.reloads) > 0, works: (flags & FLAG.works) > 0, skis },
        dt,
        clock + who
      );
      if (this.blobs.visible && blobs < 12) this.blobs.setMatrixAt(blobs++, this.matrix.makeTranslation(x, Math.max(groundHeight(x, z), y - 0.4) + 0.03, z));
    }
    this.blobs.count = blobs;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  /** Snowmen where somebody has run out of warmth. That of a robot has an antenna. */
  showSnowmen(places: ReadonlyMap<number, Spot>, teamOf: (who: number) => Team, isRobot: (who: number) => boolean): void {
    for (const [who, mesh] of this.snowmen) {
      if (places.has(who)) continue;
      mesh.removeFromParent();
      this.snowmen.delete(who);
    }
    for (const [who, { x, y, z }] of places) {
      if (this.snowmen.has(who)) continue;
      const [team, robot] = [teamOf(who), isRobot(who)];
      const key = `${team}/${robot}`;
      let shape = this.snowShapes.get(key);
      if (!shape) {
        const pile = new Pile();
        snowman(pile, 0, 0, 0, 0, TEAM_COLORS[team], !robot);
        if (robot) {
          pile.bar([0.08, 1.64, 0], [0.12, 1.92, -0.03], 0.012, new THREE.Color(0x39424e), 5);
          pile.ball(0.12, 1.95, -0.03, [0.045, 0.045, 0.045], TEAM_COLORS[team], 6, 8);
          pile.box([-0.17, 0.17], [1.45, 1.54], [0.2, 0.262], new THREE.Color(0x12171f), { shade: 1 });
        }
        shape = pile.build();
        this.snowShapes.set(key, shape);
      }
      const mesh = new THREE.Mesh(shape, this.coat);
      mesh.castShadow = true;
      mesh.position.set(x, y - 0.06, z);
      mesh.rotation.y = who * 2.1;
      this.scene.add(mesh);
      this.snowmen.set(who, mesh);
    }
  }

  showDrops(drops: readonly Drop[]): void {
    const here = new Set(drops.map(({ id }) => id));
    for (const [id, mesh] of this.drops) {
      if (here.has(id)) continue;
      mesh.removeFromParent();
      this.drops.delete(id);
    }
    for (const { id, arm, at } of drops) {
      if (this.drops.has(id)) continue;
      const mesh = new THREE.Mesh(launcherShape(arm, "launcher-classic"), this.coat);
      mesh.position.set(at.x, at.y + 0.09, at.z);
      mesh.rotation.set(0, id * 1.7, Math.PI / 2 - 0.12);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.drops.set(id, mesh);
    }
  }

  // One picture -------------------------------------------------------------------------------------------------

  private moveSun({ x, y, z }: Spot, turn: number): void {
    // The shadows are drawn a little in front of the eye, where one looks. In whole metres, or their edges would tremble.
    const [cx, cy, cz] = [Math.round(x + Math.sin(turn) * 16), Math.round(y), Math.round(z + Math.cos(turn) * 16)];
    const [fx, fy, fz] = this.light.from;
    this.sun.position.set(cx + fx, cy + fy, cz + fz);
    this.sun.target.position.set(cx, cy, cz);
  }

  draw({
    view,
    fighters,
    hands,
    clouds,
    thrown,
    cannon,
    hurry,
    rope,
    now,
    clock,
    dt,
  }: {
    view: View;
    fighters: readonly ShownFighter[];
    /** Null while one does not look through the eyes of the own figure. */
    hands: HandsMotion | null;
    clouds: readonly Cloud[];
    thrown: readonly { what: ThrowId; at: Spot }[];
    cannon: Cannon;
    /** How close the cannon is to its end, from 0 to 1. */
    hurry: number;
    /** Metres the rope of the lift has come. */
    rope: number;
    now: number;
    clock: number;
    dt: number;
  }): void {
    const { eye, turn, tilt, roll, zoom } = view;
    const { camera } = this;
    const fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(this.wide / 2)) / zoom));
    if (Math.abs(camera.fov - fov) > 0.001) camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(eye.x, eye.y, eye.z);
    const way = wayOf(turn, tilt);
    camera.up.set(0, 1, 0);
    camera.lookAt(eye.x + way.x, eye.y + way.y, eye.z + way.z);
    if (roll !== 0) camera.rotateZ(roll);
    camera.updateMatrixWorld();

    this.drawFighters(fighters, dt, clock);
    const isRunning = cannon.state === "set";
    this.effects.showCannon(cannon.state === "set" || cannon.state === "lying" || cannon.state === "disarmed" ? cannon.at : null, isRunning, hurry, clock, dt);
    this.effects.draw(dt, camera.position, clouds, now, thrown);
    this.scenery.draw(dt, clock, rope, [eye, ...fighters.map(({ seen }) => seen)]);
    this.sky.draw(camera.position);
    if (QUALITIES[this.quality].flakes > 0.5 || this.pictures % 2 === 0) this.flakes.draw(camera.position, dt * (QUALITIES[this.quality].flakes > 0.5 ? 1 : 2), clock);
    this.moveSun(eye, turn);
    // Every second picture is enough for the shadows; it is the most expensive part of all.
    this.renderer.shadowMap.needsUpdate = this.sun.castShadow && this.pictures % 2 === 0;
    this.pictures++;
    this.renderer.clear();
    this.renderer.render(this.scene, camera);
    if (hands) this.hands.draw(this.renderer, dt, hands);
    if (this.pictures > 60) this.keepUp(dt);
  }

  dispose(): void {
    for (const { model } of this.fighters.values()) model.dispose();
    for (const shape of this.snowShapes.values()) shape.dispose();
    this.hands.dispose();
    this.effects.dispose();
    this.flakes.dispose();
    this.scenery.dispose();
    this.ground.dispose();
    this.sky.dispose();
    this.sun.dispose();
    this.blobs.geometry.dispose();
    (this.blobs.material as THREE.Material).dispose();
    this.blobs.dispose();
    this.coat.dispose();
    forgetLaunchers();
  }
}
