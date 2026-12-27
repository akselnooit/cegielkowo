import * as THREE from "three";
import type { CaveScene } from "@/components/cave/cave-scene";
import type { Digger } from "@/components/cave/digger";
import { LiftScene } from "@/components/cave/lift-scene";
import type { LabelLayer } from "@/components/shared/effects";
import { color } from "@/components/theme/theme";
import { CAVE_HEIGHT } from "@/lib/cave-grid";
import { LIFT } from "@/lib/cave-travel";
import { CAVE_SECONDS, DEEPEST, EARTH_SECONDS, JOLTS, UP_SECONDS, heightAt, risenAt, shakeAt, sunkAt } from "@/lib/lift-ride";

/** From the ground at the lift to the ceiling. */
const HIGH = CAVE_HEIGHT - LIFT.y;
/** Seconds the gate takes, and for going from one part of the film to the next. */
const GATE_SECONDS = 0.55;
const VEIL_SECONDS = 0.45;
/** Whoever holds the button wants to be there now. */
const HURRY = 4;
const DUST = color(0xcbb79a);
/** Where the empty lift waits, and how far the player has to be before it leaves. */
const WAITING = { high: 11, pace: 10, away: 1.7 };

type Part = "earth" | "landing" | "over" | "rising" | "gone";

/** The ride in the lift: down through the earth and into the cave, and later up again. */
export class LiftShow {
  part: Part = "earth";
  isHurried = false;
  private earth: LiftScene | null;
  private seconds = 0;
  private waited = 0;
  private clock = 0;
  /** How high the empty lift is. */
  private waiting = 0;
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 360);
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();

  constructor(
    renderer: THREE.WebGLRenderer,
    private readonly digger: Digger,
    private readonly cave: CaveScene,
    private readonly sound: (type: string) => void
  ) {
    this.earth = new LiftScene(renderer);
  }

  resize(width: number, height: number): void {
    this.earth?.resize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** How much it rumbles right now, from 0 to 1. */
  get rumble(): number {
    if (this.part === "earth") return shakeAt(this.seconds);
    if (this.part === "landing") return 0.14 * Math.min(1, heightAt(this.seconds) * 4);
    return this.part === "rising" ? 0.12 : 0;
  }

  /** Empty, the lift goes up a little and waits there, where it is in nobody's way. */
  rest(dt: number): void {
    const { digger, cave } = this;
    if (this.waiting >= WAITING.high || Math.hypot(digger.x - LIFT.x, digger.z - LIFT.z) < WAITING.away) return;
    this.waiting = Math.min(WAITING.high, this.waiting + dt * WAITING.pace);
    cave.cabin.place(LIFT.x, LIFT.y + this.waiting, LIFT.z, Math.PI, 1);
  }

  goUp(): void {
    this.part = "rising";
    this.waiting = 0;
    this.seconds = 0;
    this.isHurried = false;
    this.sound("clanked");
  }

  /** One picture. `isReady` tells whether there is a cave to arrive in. Returns which part of the film comes next. */
  draw(dt: number, isReady: boolean): Part {
    const before = this.seconds;
    this.clock += dt;
    this.seconds += dt * (this.isHurried ? HURRY : 1);
    if (this.part === "earth") this.drawEarth(before, dt, isReady);
    else if (this.part === "landing") this.drawLanding(before, dt);
    else if (this.part === "rising") this.drawRising(dt);
    return this.part;
  }

  private drawEarth(before: number, dt: number, isReady: boolean): void {
    const { labels } = this.cave;
    for (const { at } of JOLTS) if (before < at && this.seconds >= at) this.sound("clanked");
    if (this.seconds >= EARTH_SECONDS && !isReady) {
      this.waited += this.seconds - EARTH_SECONDS;
      this.seconds = EARTH_SECONDS;
    }
    this.earth?.draw(this.digger.look, this.seconds, this.waited, this.clock, dt);
    labels.begin();
    this.drawSign(sunkAt(this.seconds), labels);
    labels.veil("#1c1626", 1 - this.seconds / VEIL_SECONDS);
    if (!isReady) return;
    labels.veil("#fff3d6", (this.seconds - EARTH_SECONDS + VEIL_SECONDS) / VEIL_SECONDS);
    if (this.seconds < EARTH_SECONDS) return;
    this.part = "landing";
    this.seconds = 0;
    this.earth?.dispose();
    this.earth = null;
  }

  /** How deep the lift is, as a number and as a way with a light that sinks. */
  private drawSign(share: number, labels: LabelLayer): void {
    const { width, height } = labels;
    // On a phone that is held sideways there is no room below the button.
    const top = height < 500 ? 38 : Math.max(120, height * 0.16);
    labels.write(`↓ ${Math.round(share * DEEPEST)} m`, { x: width / 2, y: top }, 34, "#1c1b19", "rgba(255, 255, 255, 0.95)");
    labels.gauge({ x: width - 30, y: top - 18 }, height * (height < 500 ? 0.8 : 0.46), share);
  }

  /** The lift comes out of the ceiling and sinks to the ground, with the whole cave around it. */
  private drawLanding(before: number, dt: number): void {
    const { digger, cave, seconds } = this;
    const y = LIFT.y + heightAt(seconds) * HIGH;
    const open = Math.min(1, Math.max(0, (seconds - CAVE_SECONDS) / GATE_SECONDS));
    if (before < CAVE_SECONDS && seconds >= CAVE_SECONDS) {
      this.sound("arrived");
      for (const [x, z] of [[-2, 0], [1.4, 0], [0, -2], [0, 1.4]]) cave.crumble({ x: LIFT.x + x, y: LIFT.y - 0.4, z: LIFT.z + z }, DUST, 12);
    }
    digger.carry({ ...LIFT, y }, LIFT.heading);
    cave.cabin.place(LIFT.x, y, LIFT.z, Math.PI, open);
    this.watch(y, Math.min(1, seconds / CAVE_SECONDS));
    cave.drawRide(digger, this.camera, dt);
    cave.labels.veil("#fff3d6", 1 - seconds / (VEIL_SECONDS * 1.6));
    if (open === 1) this.part = "over";
  }

  private drawRising(dt: number): void {
    const { digger, cave, seconds } = this;
    const y = LIFT.y + risenAt(seconds) * HIGH;
    digger.carry({ ...LIFT, y }, LIFT.heading);
    cave.cabin.place(LIFT.x, y, LIFT.z, Math.PI, Math.max(0, 1 - seconds / 0.3));
    this.watch(y, 1 - Math.min(1, seconds / UP_SECONDS) * 0.7);
    cave.drawRide(digger, this.camera, dt);
    cave.labels.veil("#1c1626", (seconds - UP_SECONDS + VEIL_SECONDS) / VEIL_SECONDS);
    if (seconds >= UP_SECONDS) this.part = "gone";
  }

  /**
   * The camera goes around the lift while it moves, so that one sees the cave behind it. At the end it is
   * where the eye of the player will be, behind the figure. `share` is 1 at the ground.
   */
  private watch(y: number, share: number): void {
    const near = share * share * (3 - 2 * share);
    const angle = (1 - near) * 1.05;
    const away = 6.2 + (1 - near) * 10;
    const { camera, eye, look } = this;
    const shake = this.rumble * 0.12;
    eye.set(
      LIFT.x + Math.sin(angle) * away + Math.sin(this.clock * 41) * shake,
      y + 1.35 + 1.9 * near + (1 - near) * 4.5 + Math.sin(this.clock * 53) * shake,
      LIFT.z + Math.cos(angle) * away
    );
    camera.position.copy(eye);
    camera.lookAt(look.set(LIFT.x, y + 1.35 - (1 - near) * 2.2, LIFT.z - (1 - near) * 5));
    camera.fov = camera.aspect < 1 ? 66 : 52;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  dispose(): void {
    this.earth?.dispose();
  }
}
