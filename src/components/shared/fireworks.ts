import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";
import { crystal, heart } from "@/components/theme/shapes";
import { dyedColor, themed } from "@/components/theme/theme";

const MOST_LIGHTS = 420;
const COLORS = [0xf0b32e, 0xe8574f, 0x5fb3d4, 0x8fd06a, 0xe88aa5, 0x9d7fd1].map(dyedColor);
const RISING_SECONDS = 0.55;
const SHINING_SECONDS = 1.35;
const LIGHTS = 34;

interface Rocket {
  x: number;
  z: number;
  high: number;
  age: number;
  hue: THREE.Color;
}

interface Light {
  place: THREE.Vector3;
  way: THREE.Vector3;
  age: number;
  hue: THREE.Color;
}

/** Rockets that rise and open up into balls of light. */
export class Fireworks {
  private readonly batch = new PartBatch(
    themed(() => new THREE.OctahedronGeometry(0.16), () => heart(0.3, true), () => crystal(0.2, 0.42))(),
    new THREE.MeshBasicMaterial({ fog: false }),
    MOST_LIGHTS,
    false
  );
  private rockets: Rocket[] = [];
  private lights: Light[] = [];
  private shot = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly size = new THREE.Vector3();
  private readonly place = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    scene.add(this.batch.mesh);
  }

  /** Every rocket has another colour than the one before. */
  launch(x: number, z: number, high: number): void {
    this.rockets.push({ x, z, high, age: 0, hue: COLORS[this.shot++ % COLORS.length] });
  }

  private open({ x, z, high, hue }: Rocket): void {
    for (let i = 0; i < LIGHTS && this.lights.length < MOST_LIGHTS; i++) {
      // Evenly over a ball, like the seeds of a sunflower.
      const up = 1 - (2 * (i + 0.5)) / LIGHTS;
      const [flat, angle] = [Math.sqrt(1 - up * up), i * 2.39996];
      const way = new THREE.Vector3(Math.cos(angle) * flat, up, Math.sin(angle) * flat).multiplyScalar(3.4 + (i % 3) * 0.5);
      this.lights.push({ place: new THREE.Vector3(x, high, z), way, age: 0, hue: i % 5 === 0 ? COLORS[0] : hue });
    }
  }

  draw(dt: number): void {
    this.batch.begin();
    this.rockets = this.rockets.filter((rocket) => {
      rocket.age += dt;
      const share = rocket.age / RISING_SECONDS;
      if (share >= 1) {
        this.open(rocket);
        return false;
      }
      // A short tail behind it.
      for (let i = 0; i < 4; i++) {
        const y = rocket.high * (1 - (1 - share) ** 2) - i * 0.34;
        if (y < 0) continue;
        this.batch.add(this.matrix.compose(this.place.set(rocket.x, y, rocket.z), this.turn.identity(), this.size.setScalar(1 - i * 0.22)), rocket.hue);
      }
      return true;
    });
    this.lights = this.lights.filter((light) => {
      light.age += dt;
      if (light.age >= SHINING_SECONDS) return false;
      light.way.multiplyScalar(Math.max(0, 1 - dt * 1.5));
      light.way.y -= 2.1 * dt;
      light.place.addScaledVector(light.way, dt);
      const left = 1 - light.age / SHINING_SECONDS;
      this.turn.setFromEuler(this.euler.set(light.age * 6, light.age * 5, 0));
      this.batch.add(this.matrix.compose(light.place, this.turn, this.size.setScalar(0.35 + left * 1.05)), light.hue);
      return true;
    });
    this.batch.end();
  }

  /** Nothing of a film goes on after it. */
  clear(): void {
    this.rockets = [];
    this.lights = [];
  }

  dispose(): void {
    this.batch.dispose();
  }
}
