import * as THREE from "three";
import type { Light } from "@/components/malinka/hill-paints";
import { color, themed } from "@/components/theme/theme";
import { createRandom } from "@/lib/random";

const FAR = 420;
const mixed = (from: THREE.Color, to: THREE.Color, share: number) => from.clone().lerp(to, Math.min(1, Math.max(0, share)));

/** A bright disc that fades to its edge, for the sun, the lamps and everything soft. */
export function softTexture(core = 0.1): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Canvas 2D is not available");
  const light = pen.createRadialGradient(64, 64, 64 * core, 64, 64, 64);
  light.addColorStop(0, "rgba(255, 255, 255, 1)");
  light.addColorStop(0.5, "rgba(255, 255, 255, 0.42)");
  light.addColorStop(1, "rgba(255, 255, 255, 0)");
  pen.fillStyle = light;
  pen.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** The sky over the hill with the mountains around it. It comes along with whoever looks at it. */
export class HillSky {
  private readonly root = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];

  constructor(scene: THREE.Scene, light: Light) {
    scene.background = light.haze;
    scene.fog = new THREE.Fog(light.haze, ...light.fog);
    const random = createRandom(5);
    this.root.add(this.dome(light), this.ridges(light, random));
    if (light.lamps && light.flakes < 300) this.root.add(this.stars(random));
    if (light.flakes < 300) this.root.add(this.sun(light));
    if (!light.lamps) this.root.add(this.clouds(random));
    scene.add(this.root);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private dome(light: Light): THREE.Mesh {
    const shape = this.keep(new THREE.SphereGeometry(FAR, 32, 20));
    const at = shape.getAttribute("position");
    const colors = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const high = at.getY(i) / FAR;
      // In the evening there is still a warm line where the sun has gone down.
      const glow = light.lamps && light.flakes < 300 ? Math.max(0, 1 - Math.abs(high - 0.06) * 9) * Math.max(0, -at.getX(i) / FAR) : 0;
      const paint = mixed(mixed(light.haze, light.sky, (high - 0.03) / 0.5), new THREE.Color(themed(0xf2a25c, 0xff9cc0, 0xc98240)), glow * 0.75);
      colors.set([paint.r, paint.g, paint.b], i * 3);
    }
    shape.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return this.painted(shape, THREE.BackSide, -9);
  }

  private painted(shape: THREE.BufferGeometry, side: THREE.Side, order: number): THREE.Mesh {
    const mesh = new THREE.Mesh(shape, this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side, depthWrite: false })));
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** The round mountains of the Beskids, one row behind the other, each a little paler. */
  private ridges(light: Light, random: () => number): THREE.Mesh {
    const [places, colors, index]: number[][] = [[], [], []];
    const forest = light.lamps ? color(0x33466b) : color(0x6f92a8);
    for (const [radius, tall, share] of [[390, 78, 0.24], [360, 56, 0.4], [330, 36, 0.58]] as const) {
      const steps = 96;
      const waves = Array.from({ length: 5 }, (_, i) => ({ often: 2 + i * 2, late: random() * 6.3, size: 1 / (i + 1.4) }));
      const first = places.length / 3;
      const top = mixed(light.haze, forest, share);
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const high = waves.reduce((sum, { often, late, size }) => sum + Math.sin(angle * often + late) * size, 0);
        const [x, z] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
        places.push(x, -30, z, x, tall * (0.55 + high * 0.24), z);
        colors.push(light.haze.r, light.haze.g, light.haze.b, top.r, top.g, top.b);
        if (i < steps) {
          const at = first + i * 2;
          index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
        }
      }
    }
    const shape = this.keep(new THREE.BufferGeometry());
    shape.setIndex(index);
    shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
    shape.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return this.painted(shape, THREE.DoubleSide, -8);
  }

  private stars(random: () => number): THREE.Points {
    const places: number[] = [];
    for (let i = 0; i < 260; i++) {
      const [angle, high] = [random() * Math.PI * 2, 0.22 + random() * 1.3];
      places.push(Math.sin(angle) * Math.cos(high) * FAR * 0.96, Math.sin(high) * FAR * 0.96, Math.cos(angle) * Math.cos(high) * FAR * 0.96);
    }
    const shape = this.keep(new THREE.BufferGeometry());
    shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
    const points = new THREE.Points(shape, this.keep(new THREE.PointsMaterial({ color: 0xeaf1ff, size: 2.1, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false })));
    points.renderOrder = -8.5;
    points.frustumCulled = false;
    return points;
  }

  private sun(light: Light): THREE.Sprite {
    const sprite = new THREE.Sprite(
      this.keep(new THREE.SpriteMaterial({ map: this.keep(softTexture(0.28)), color: light.lamps ? 0xe9f0ff : 0xfff3cf, blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }))
    );
    const way = new THREE.Vector3(...light.from).normalize().multiplyScalar(FAR * 0.9);
    sprite.position.copy(way);
    sprite.scale.setScalar(light.lamps ? 34 : 92);
    sprite.renderOrder = -8.2;
    return sprite;
  }

  private clouds(random: () => number): THREE.Mesh {
    const puffs: THREE.Matrix4[] = [];
    for (let cloud = 0; cloud < 13; cloud++) {
      const [angle, high, away] = [random() * Math.PI * 2, 88 + random() * 70, 220 + random() * 120];
      for (let puff = 0; puff < 5; puff++) {
        const size = 15 + random() * 15 - Math.abs(puff - 2) * 3;
        const aside = angle + (puff - 2) * 0.055;
        puffs.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(aside) * away, high + random() * 5, Math.cos(aside) * away), new THREE.Quaternion(), new THREE.Vector3(size * 1.3, size * 0.42, size)));
      }
    }
    const mesh = new THREE.InstancedMesh(
      this.keep(new THREE.SphereGeometry(1, 10, 7)),
      this.keep(new THREE.MeshBasicMaterial({ color: themed(0xffffff, 0xfff1f8, 0x52708c), fog: false, transparent: true, opacity: 0.82, depthWrite: false })),
      puffs.length
    );
    puffs.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.renderOrder = -7;
    mesh.frustumCulled = false;
    return mesh;
  }

  draw(eye: THREE.Vector3): void {
    this.root.position.set(eye.x, 0, eye.z);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const item of this.disposables) item.dispose();
  }
}

/** Snowflakes around the eye. They fall forever: whatever leaves the box comes back on the other side. */
export class Flakes {
  private readonly points: THREE.Points;
  private readonly places: Float32Array;
  private readonly texture = softTexture(0.3);
  private readonly pace: Float32Array;
  private static readonly BOX = 26;

  constructor(
    scene: THREE.Scene,
    private readonly count: number
  ) {
    const random = createRandom(9);
    this.places = Float32Array.from({ length: count * 3 }, () => random() * Flakes.BOX);
    this.pace = Float32Array.from({ length: count }, () => 0.9 + random() * 1.4);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.BufferAttribute(this.places, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(shape, new THREE.PointsMaterial({ color: 0xffffff, size: 0.085, map: this.texture, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
  }

  draw(eye: THREE.Vector3, dt: number, clock: number): void {
    const size = Flakes.BOX;
    const wind = 0.8 + Math.sin(clock * 0.23) * 0.7;
    for (let i = 0; i < this.count; i++) {
      const at = i * 3;
      this.places[at] += (wind + Math.sin(clock * 1.3 + i) * 0.5) * dt;
      this.places[at + 1] -= this.pace[i] * dt;
      this.places[at + 2] += Math.cos(clock * 1.1 + i * 2) * 0.4 * dt;
      for (const [axis, middle] of [[0, eye.x], [1, eye.y], [2, eye.z]] as const) {
        const away = this.places[at + axis] - middle;
        this.places[at + axis] = middle + ((((away + size / 2) % size) + size) % size) - size / 2;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.texture.dispose();
  }
}
