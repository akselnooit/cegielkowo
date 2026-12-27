import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";
import { color, hue, themed } from "@/components/theme/theme";
import { CAVE_HEIGHT } from "@/lib/cave-grid";
import { createRandom } from "@/lib/random";

/** What one sees where the cave gets lost in the distance. */
export const HAZE = color(0xd3cdf0);
const CEILING = color(0x6d62a3);
const DEEP = color(0x4d4580);
const CRYSTALS = [0x8fe3ff, 0xffa9d6, 0xd7f59a, 0xfff0b0].map((hex) => new THREE.Color(hex));
const FAR = 170;
/** The lamp that is the sun of the cave hangs from the ceiling over the fortress. */
const SUN = { x: 500, y: CAVE_HEIGHT + 3, z: 398, radius: 9 };
/** From further away it is drawn at this distance, so that it always shows the way back to the middle. */
const SUN_FAR = 118;

const mixed = (from: THREE.Color, to: THREE.Color, share: number) => from.clone().lerp(to, Math.min(1, Math.max(0, share)));

/** A bright disc that fades to its edge. */
function haloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Canvas 2D is not available");
  const light = pen.createRadialGradient(64, 64, 6, 64, 64, 64);
  light.addColorStop(0, "rgba(255, 255, 255, 1)");
  light.addColorStop(0.25, "rgba(255, 255, 255, 0.55)");
  light.addColorStop(1, "rgba(255, 255, 255, 0)");
  pen.fillStyle = light;
  pen.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * The cave above and beyond what is built of blocks: its ceiling with crystals and stalactites, the walls far
 * away, and the lamp that is its sun. It all comes along with whoever looks at it, like a sky.
 */
export class CaveSky {
  private readonly root = new THREE.Group();
  private readonly sun = new THREE.Group();
  private readonly halo: THREE.Sprite;
  private readonly stars: PartBatch;
  private readonly places: { at: THREE.Vector3; size: number; hue: THREE.Color; pace: number }[] = [];
  private readonly fog = new THREE.Fog(HAZE, 40, 83);
  private readonly matrix = new THREE.Matrix4();
  private readonly disposables: { dispose(): void }[] = [];

  constructor(scene: THREE.Scene) {
    scene.background = HAZE;
    scene.fog = this.fog;
    const random = createRandom(7);
    this.root.add(this.dome(random), this.walls(random), this.stalactites(random));
    this.stars = this.keep(new PartBatch(new THREE.OctahedronGeometry(1).scale(0.6, 1, 0.6), new THREE.MeshBasicMaterial({ fog: false }), 130, false));
    this.stars.mesh.renderOrder = -2;
    for (let i = 0; i < 130; i++) {
      const [angle, high] = [random() * Math.PI * 2, 0.3 + random() * 1.2];
      this.places.push({
        at: new THREE.Vector3(Math.sin(angle) * Math.cos(high), Math.sin(high), Math.cos(angle) * Math.cos(high)).multiplyScalar(FAR * 0.86),
        size: 0.5 + random() * 0.9,
        hue: CRYSTALS[i % CRYSTALS.length],
        pace: 0.6 + random() * 1.8,
      });
    }
    this.halo = this.hangSun();
    this.root.add(this.stars.mesh, this.sun);
    scene.add(this.root);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  /** From where on nothing can be made out any more. */
  setSight(sight: number): void {
    this.fog.near = sight * 0.48;
    this.fog.far = sight - 1;
  }

  private painted(shape: THREE.BufferGeometry, side: THREE.Side, order: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.keep(shape),
      this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side, depthWrite: false }))
    );
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** From the haze at the horizon to the dark stone overhead. */
  private dome(random: () => number): THREE.Mesh {
    const shape = new THREE.SphereGeometry(FAR, 36, 24);
    const at = shape.getAttribute("position");
    const colors = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const high = at.getY(i) / FAR;
      const hue = mixed(mixed(HAZE, CEILING, (high - 0.12) / 0.4), DEEP, (high - 0.55) / 0.5);
      hue.multiplyScalar(1 + (random() - 0.5) * 0.09 * Math.min(1, Math.max(0, high * 4)));
      colors.set([hue.r, hue.g, hue.b], i * 3);
    }
    shape.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return this.painted(shape, THREE.BackSide, -5);
  }

  /** Two rows of hills far away, the one behind already half lost in the haze. */
  private walls(random: () => number): THREE.Mesh {
    const [places, colors, index]: [number[], number[], number[]] = [[], [], []];
    for (const [radius, tall, share] of [[150, 30, 0.2], [132, 17, 0.36]]) {
      const steps = 72;
      const heights = Array.from({ length: steps }, () => tall * (0.35 + random() * 0.65));
      const first = places.length / 3;
      const top = mixed(HAZE, CEILING, share);
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const [x, z] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
        places.push(x, -40, z, x, heights[i % steps], z);
        colors.push(HAZE.r, HAZE.g, HAZE.b, top.r, top.g, top.b);
        if (i < steps) {
          const at = first + i * 2;
          index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
        }
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setIndex(index);
    shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
    shape.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return this.painted(shape, THREE.DoubleSide, -4);
  }

  private stalactites(random: () => number): THREE.Mesh {
    const [places, colors, index]: [number[], number[], number[]] = [[], [], []];
    const sides = 6;
    for (let i = 0; i < 64; i++) {
      const angle = random() * Math.PI * 2;
      const away = 46 + random() * 86;
      const [x, z] = [Math.sin(angle) * away, Math.cos(angle) * away];
      const [top, long, wide] = [Math.sqrt(FAR * FAR - away * away) * 0.97, 24 + random() * 46, 4 + random() * 6];
      const near = 1 - away / 160;
      const [dark, light] = [mixed(CEILING, DEEP, near), mixed(HAZE, CEILING, 0.55 + near * 0.5)];
      const first = places.length / 3;
      places.push(x, top - long, z);
      colors.push(light.r, light.g, light.b);
      for (let side = 0; side < sides; side++) {
        const turn = (side / sides) * Math.PI * 2 + i;
        const shade = 0.86 + 0.24 * Math.abs(Math.sin(turn));
        places.push(x + Math.sin(turn) * wide, top, z + Math.cos(turn) * wide);
        colors.push(dark.r * shade, dark.g * shade, dark.b * shade);
        index.push(first, first + 1 + side, first + 1 + ((side + 1) % sides));
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setIndex(index);
    shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
    shape.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return this.painted(shape, THREE.DoubleSide, -3);
  }

  /** A big round lamp in a ring of metal, on chains. */
  private hangSun(): THREE.Sprite {
    const add = (shape: THREE.BufferGeometry, hex: number, order: number) => {
      const mesh = new THREE.Mesh(this.keep(shape), this.keep(new THREE.MeshBasicMaterial({ color: hex, fog: false })));
      mesh.renderOrder = order;
      this.sun.add(mesh);
      return mesh;
    };
    const { radius } = SUN;
    const metal = hue(0x5b5478);
    add(new THREE.SphereGeometry(radius, 28, 20), themed(0xfff6d2, 0xfff0f8, 0xe6fbff), -1);
    add(new THREE.TorusGeometry(radius * 1.12, radius * 0.1, 8, 40).rotateX(Math.PI / 2), metal, -1);
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + 0.4;
      const chain = add(new THREE.CylinderGeometry(0.35, 0.35, 90, 6), metal, -1);
      chain.position.set(Math.sin(angle) * radius * 1.1, 45, Math.cos(angle) * radius * 1.1);
    }
    const halo = new THREE.Sprite(
      this.keep(
        new THREE.SpriteMaterial({
          map: this.keep(haloTexture()),
          color: themed(0xffd98a, 0xffb6da, 0x8fe6ff),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          transparent: true,
        })
      )
    );
    halo.renderOrder = -2;
    this.sun.add(halo);
    return halo;
  }

  /** `x`, `y` and `z` are where the eye is. */
  draw(x: number, y: number, z: number, clock: number): void {
    this.root.position.set(x, y, z);
    const [dx, dy, dz] = [SUN.x - x, SUN.y - y, SUN.z - z];
    const away = Math.hypot(dx, dz);
    const share = Math.min(1, SUN_FAR / Math.max(1, away));
    this.sun.position.set(dx * share, Math.max(dy, 24), dz * share);
    this.halo.scale.setScalar(SUN.radius * (6.4 + Math.sin(clock * 0.8) * 0.25));
    this.stars.begin();
    for (const { at, size, hue: shade, pace } of this.places) {
      const now = size * (0.55 + 0.45 * Math.abs(Math.sin(clock * pace + size * 9)));
      this.stars.add(this.matrix.makeScale(now, now, now).setPosition(at), shade);
    }
    this.stars.end();
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const item of this.disposables) item.dispose();
  }
}
