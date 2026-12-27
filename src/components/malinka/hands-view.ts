import * as THREE from "three";
import { COAL, STEEL, teamColor, type Light } from "@/components/malinka/hill-paints";
import { MUZZLE, launcherShape, type InHands } from "@/components/malinka/launcher-models";
import { Pile } from "@/components/malinka/pile";
import { isArm } from "@/lib/malinka-arms";
import type { Team } from "@/lib/malinka-match";
import type { LauncherSkin } from "@/lib/skins";

/** Where the left hand is, in metres in front of the right one. Null when it has nothing to do. */
const SECOND_HAND: Record<InHands, number | null> = {
  shovel: 0.26, flake: 0.02, hail: 0.02, flurry: 0.19, avalanche: 0.43, needle: 0.3, gale: 0.4, frost: 0.41, icicle: 0.38,
  burst: null, flash: null, smoke: null, cannon: 0.16,
};
const { sin, cos, min, max, PI } = Math;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

export interface HandsMotion {
  /** Metres a second. */
  speed: number;
  stands: boolean;
  /** How much the view has turned since the last picture, in radians. */
  turned: number;
  tilted: number;
  isScoped: boolean;
  works: boolean;
  crouch: number;
}

/**
 * The own hands and what they hold. They are drawn on top of everything else with an eye of their own, or
 * the launcher would stick in every wall one stands in front of.
 */
export class HandsView {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(52, 1, 0.02, 6);
  private readonly root = new THREE.Group();
  private readonly held: THREE.Mesh;
  private readonly right: THREE.Mesh;
  private readonly left: THREE.Mesh;
  private readonly sleeves = new Map<string, THREE.BufferGeometry>();
  private what: InHands = "flake";
  private walked = 0;
  private kick = 0;
  private lag = { x: 0, y: 0 };
  /** From 1 right after something was taken out down to 0. */
  private raising = 0;
  private raiseSeconds = 0.5;
  private reload: { age: number; seconds: number } | null = null;
  private swing: { age: number; seconds: number; isThrow: boolean } | null = null;
  private busy = 0;

  constructor(coat: THREE.Material, light: Light) {
    this.scene.add(new THREE.HemisphereLight(light.above, light.below, light.allAround * 1.05));
    const sun = new THREE.DirectionalLight(light.sun, light.sunLight * 0.85);
    sun.position.set(-0.6, 1.4, 0.9);
    this.scene.add(sun);
    const mesh = () => {
      const part = new THREE.Mesh(launcherShape("flake", "launcher-classic"), coat);
      part.frustumCulled = false;
      this.root.add(part);
      return part;
    };
    this.held = mesh();
    this.right = mesh();
    this.left = mesh();
    this.scene.add(this.root);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    // On a phone that is held upright the hands stay at the edge and do not cover the middle.
    this.camera.fov = width < height ? 74 : 52;
    this.camera.updateProjectionMatrix();
  }

  /** A sleeve and a glove, or the arm of a robot, from the elbow to the hand at the zero point. */
  private sleeve(team: Team, isRobot: boolean, isRight: boolean): THREE.BufferGeometry {
    const key = `${team}/${isRobot}/${isRight}`;
    let shape = this.sleeves.get(key);
    if (shape) return shape;
    const pile = new Pile();
    const suit = teamColor(team);
    const side = isRight ? -1 : 1;
    const elbow = [side * 0.13, -0.2, -0.34] as const;
    const wrist = [side * 0.022, -0.035, -0.055] as const;
    if (isRobot) {
      pile.bar(elbow, wrist, 0.034, STEEL, 10);
      const middle = [mix(elbow[0], wrist[0], 0.55), mix(elbow[1], wrist[1], 0.55), mix(elbow[2], wrist[2], 0.55)] as const;
      pile.bar(middle, wrist, 0.05, new THREE.Color(0xdde4ea), 10);
      pile.bar([mix(elbow[0], wrist[0], 0.62), mix(elbow[1], wrist[1], 0.62), mix(elbow[2], wrist[2], 0.62)], [mix(elbow[0], wrist[0], 0.74), mix(elbow[1], wrist[1], 0.74), mix(elbow[2], wrist[2], 0.74)], 0.054, suit, 10);
      for (const [x, y, z] of [[0.03, -0.02, 0.01], [-0.03, -0.02, 0.012], [0, -0.055, 0]]) pile.box([x - 0.014, x + 0.014], [y - 0.02, y + 0.035], [z - 0.03, z + 0.04], new THREE.Color(0x39424e));
    } else {
      pile.bar(elbow, wrist, 0.052, suit, 12);
      for (const share of [0.2, 0.42, 0.64, 0.84]) {
        const [x, y, z] = [mix(elbow[0], wrist[0], share), mix(elbow[1], wrist[1], share), mix(elbow[2], wrist[2], share)];
        pile.ball(x, y, z, [0.061, 0.058, 0.05], share === 0.64 ? new THREE.Color(0xffffff) : suit, 7, 12);
      }
      pile.ball(0, -0.03, 0, [0.044, 0.047, 0.055], COAL, 8, 12);
      for (let finger = 0; finger < 4; finger++) pile.ball(-side * 0.032, -0.045 + finger * 0.018, 0.012 + finger * 0.004, [0.018, 0.0115, 0.021], COAL, 5, 8);
      pile.ball(side * 0.026, 0.008, 0.02, [0.013, 0.014, 0.03], COAL, 5, 8);
    }
    shape = pile.build();
    this.sleeves.set(key, shape);
    return shape;
  }

  take(what: InHands, skin: LauncherSkin, team: Team, isRobot: boolean, seconds: number): void {
    if (what !== this.what) {
      this.raising = 1;
      this.raiseSeconds = max(0.15, seconds);
      this.reload = null;
    }
    this.what = what;
    this.held.geometry = launcherShape(what, skin);
    this.held.scale.setScalar(what === "cannon" ? 0.62 : 1);
    this.held.position.y = what === "cannon" ? -0.24 : 0;
    this.right.geometry = this.sleeve(team, isRobot, true);
    this.left.geometry = this.sleeve(team, isRobot, false);
  }

  recoil(strength: number): void {
    this.kick = min(1.8, this.kick + strength);
  }

  fill(seconds: number): void {
    this.reload = { age: 0, seconds };
  }

  stopFilling(): void {
    this.reload = null;
  }

  /** A stroke with the shovel, or a throw. */
  move(isThrow: boolean): void {
    this.swing = { age: 0, seconds: isThrow ? 0.34 : 0.42, isThrow };
  }

  /** Where the snow leaves the launcher, seen through the eye of the player. */
  muzzle(eye: THREE.PerspectiveCamera, to: THREE.Vector3): THREE.Vector3 {
    this.held.updateWorldMatrix(true, false);
    this.held.localToWorld(to.set(0, 0.045, isArm(this.what) ? MUZZLE[this.what] : 0.2));
    // The two eyes see differently wide, so the point is taken over through the screen.
    to.project(this.camera);
    to.z = 0.5;
    to.unproject(eye);
    return to.sub(eye.position).normalize().multiplyScalar(0.95).add(eye.position);
  }

  draw(renderer: THREE.WebGLRenderer, dt: number, { speed, stands, turned, tilted, isScoped, works, crouch }: HandsMotion): void {
    const pace = min(1, speed / 5) * (stands ? 1 : 0.2);
    this.walked += speed * dt * 1.55;
    this.kick = max(0, this.kick - this.kick * dt * 13 - dt * 0.25);
    this.lag.x += (max(-0.05, min(0.05, turned * 0.55)) - this.lag.x) * min(1, dt * 10);
    this.lag.y += (max(-0.05, min(0.05, tilted * 0.55)) - this.lag.y) * min(1, dt * 10);
    this.raising = max(0, this.raising - dt / this.raiseSeconds);
    this.busy += ((works ? 1 : 0) - this.busy) * min(1, dt * 8);
    const dip = this.raising ** 2 * 0.9 + this.busy * 0.5;
    let [down, roll, lift] = [this.raising ** 2 * 0.34 + this.busy * 0.12, 0, 0];
    if (this.reload) {
      this.reload.age += dt;
      const share = this.reload.age / this.reload.seconds;
      if (share >= 1) this.reload = null;
      else {
        const open = sin(min(1, share * 1.12) * PI) ** 0.6;
        // The opening goes up, so that one sees the hand with the snow.
        down += open * 0.05;
        lift = open * 0.34;
        roll = open * 0.42 + sin(share * 22) * 0.03 * open;
      }
    }
    let [aside, ahead, up] = [0, 0, 0];
    if (this.swing) {
      this.swing.age += dt;
      const share = this.swing.age / this.swing.seconds;
      if (share >= 1) this.swing = null;
      else if (this.swing.isThrow) {
        ahead = sin(share * PI) * 0.3;
        up = sin(share * PI) * 0.14;
      } else {
        aside = -sin(share * PI) * 0.24;
        ahead = sin(share * PI) * 0.16;
        roll = -sin(share * PI) * 0.9;
      }
    }

    const isTall = this.camera.aspect < 1;
    const [baseX, baseY, baseZ] = isTall ? [0.105, -0.27, -0.5] : [0.165, -0.19, -0.5];
    const breath = sin(this.walked * 0.4 + dt) * 0.0015;
    // In the space of the eye the launcher looks along -z, so everything is turned round once.
    this.root.position.set(baseX + sin(this.walked) * 0.013 * pace + this.lag.x + aside, baseY - Math.abs(cos(this.walked)) * 0.014 * pace - down + up + this.lag.y - crouch * 0.008 + breath, baseZ + this.kick * 0.035 - ahead);
    this.root.rotation.set(0, PI + 0.035 + this.lag.x * 0.8, 0);
    this.held.rotation.set(dip - lift - this.kick * 0.055, 0, roll);
    this.root.rotateX(-this.kick * 0.03 + dip * 0.4);
    this.root.rotateZ(roll * 0.6);

    const second = SECOND_HAND[this.what];
    this.right.position.set(0, this.what === "cannon" ? 0.02 : -0.045, this.what === "cannon" ? -0.05 : 0);
    this.left.visible = second !== null;
    if (second !== null) {
      // While it is filled up the left hand goes down to the bag and comes back.
      const away = this.reload ? sin(min(1, (this.reload.age / this.reload.seconds) * 1.05) * PI) : 0;
      this.left.position.set(0.012 + away * 0.05, -0.03 - away * 0.16, second - away * 0.12);
      this.left.rotation.set(-0.25 - second * 0.6, 0.35 + second * 0.5, 0);
    }
    if (isScoped) return;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const shape of this.sleeves.values()) shape.dispose();
  }
}
