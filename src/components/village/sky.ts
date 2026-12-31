import * as THREE from "three";
import { PartBatch } from "@/components/shared/part-batch";
import { color, themed } from "@/components/theme/theme";
import { createRandom } from "@/lib/random";

const BLUE = color(0xbfe3f4);
/** White, rosy in the evening light, or heavy and dark. */
const CLOUD = new THREE.Color(themed(0xffffff, 0xfff3fa, 0x3f5f80));
/** What is left of the light at night. */
const NIGHT = new THREE.Color(0x15132e);
const FAR = 150;
/** Where the haze begins and ends on foot. From higher up one sees further. */
const HAZE = { from: 45, to: 130, clearer: 2 };
const EYES = 6;

/** The sky one sees on foot: blue, with white clouds that drift by. From above there is only ground to see. */
export class Sky {
  private readonly clouds = new PartBatch(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ fog: false }),
    80,
    false
  );
  private readonly fog = new THREE.Fog(BLUE, HAZE.from, HAZE.to);
  private readonly puffs: { x: number; y: number; z: number; size: number }[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly blue = BLUE.clone();
  private readonly cloud = CLOUD.clone();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly meadow: THREE.Color
  ) {
    const random = createRandom(21);
    for (let cloud = 0; cloud < 16; cloud++) {
      const [x, z] = [(random() - 0.5) * 2 * FAR, (random() - 0.5) * 2 * FAR];
      const y = 38 + random() * 16;
      for (let puff = 0; puff < 5; puff++) {
        this.puffs.push({ x: x + (puff - 2) * 4.6, y: y + random() * 2.4, z: z + random() * 4, size: 3.4 + random() * 3 - Math.abs(puff - 2) });
      }
    }
    scene.add(this.clouds.mesh);
    this.show(false);
  }

  show(on: boolean): void {
    this.scene.background = on ? this.blue : this.meadow;
    this.scene.fog = on ? this.fog : null;
    this.clouds.mesh.visible = on;
  }

  /** Makes the sky darker: 1 is the middle of the night. */
  dim(night: number): void {
    this.blue.lerpColors(BLUE, NIGHT, night);
    this.cloud.lerpColors(CLOUD, NIGHT, night * 0.85);
    this.fog.color.copy(this.blue);
  }

  /** `high` is how far the eye is above the ground. */
  draw(x: number, z: number, high: number, clock: number): void {
    if (!this.clouds.mesh.visible) return;
    const more = Math.max(0, high - EYES) * HAZE.clearer;
    this.fog.near = HAZE.from + more;
    this.fog.far = HAZE.to + more;
    this.clouds.begin();
    for (const puff of this.puffs) {
      // The clouds come back on the other side, wherever one walks.
      const around = (value: number, middle: number) => middle + ((((value - middle) % (2 * FAR)) + 3 * FAR) % (2 * FAR)) - FAR;
      this.matrix
        .makeScale(puff.size * 1.25, puff.size * 0.62, puff.size)
        .setPosition(around(puff.x + clock * 0.7, x), puff.y, around(puff.z, z));
      this.clouds.add(this.matrix, this.cloud);
    }
    this.clouds.end();
  }

  dispose(): void {
    this.clouds.dispose();
  }
}
