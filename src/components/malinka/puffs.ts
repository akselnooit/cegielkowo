import * as THREE from "three";
import { softTexture } from "@/components/malinka/hill-sky";

interface Puff {
  x: number;
  y: number;
  z: number;
  size: number;
  /** From 0 to 1. */
  alpha: number;
  /** From 0 for shady to 1 for bright snow. */
  light: number;
  turn: number;
  /** How far from the eye, to draw those behind first. */
  far: number;
}

const VERTEX = `
attribute vec3 spot;
attribute vec4 looks;
varying vec2 vAt;
varying float vAlpha;
varying float vLight;
varying float vFar;
void main() {
  vAt = position.xy + 0.5;
  vAlpha = looks.y;
  vLight = looks.z;
  vec4 seen = viewMatrix * vec4(spot, 1.0);
  float c = cos(looks.w);
  float s = sin(looks.w);
  seen.xy += mat2(c, s, -s, c) * position.xy * looks.x;
  vFar = -seen.z;
  gl_Position = projectionMatrix * seen;
}`;

const FRAGMENT = `
uniform sampler2D soft;
uniform vec3 bright;
uniform vec3 shady;
uniform vec3 haze;
uniform vec2 fog;
varying vec2 vAt;
varying float vAlpha;
varying float vLight;
varying float vFar;
void main() {
  float cover = texture2D(soft, vAt).a * vAlpha;
  if (cover < 0.01) discard;
  vec3 tint = mix(shady, bright, clamp(vLight + (vAt.y - 0.5) * 0.45, 0.0, 1.0));
  gl_FragColor = vec4(mix(tint, haze, smoothstep(fog.x, fog.y, vFar) * 0.9), cover);
  #include <colorspace_fragment>
}`;

/** Soft balls of snow dust that always look at the eye, for blizzards, splashes and the breath of the cannon. */
export class Puffs {
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly spots: THREE.InstancedBufferAttribute;
  private readonly looks: THREE.InstancedBufferAttribute;
  private readonly texture = softTexture(0.18);
  private readonly waiting: Puff[] = [];
  private readonly eye = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private readonly capacity: number,
    light: { haze: THREE.Color; fog: readonly [number, number]; bright: THREE.Color; shady: THREE.Color }
  ) {
    const square = new THREE.PlaneGeometry(1, 1);
    const shape = new THREE.InstancedBufferGeometry();
    shape.index = square.index;
    shape.setAttribute("position", square.getAttribute("position"));
    this.spots = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.looks = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    shape.setAttribute("spot", this.spots);
    shape.setAttribute("looks", this.looks);
    shape.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        soft: { value: this.texture },
        bright: { value: light.bright },
        shady: { value: light.shady },
        haze: { value: light.haze },
        fog: { value: new THREE.Vector2(...light.fog) },
      },
    });
    this.mesh = new THREE.Mesh(shape, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  begin(eye: THREE.Vector3): void {
    this.eye.copy(eye);
    this.waiting.length = 0;
  }

  add(x: number, y: number, z: number, size: number, alpha: number, light = 1, turn = 0): void {
    if (alpha <= 0.01 || size <= 0) return;
    this.waiting.push({ x, y, z, size, alpha, light, turn, far: (x - this.eye.x) ** 2 + (y - this.eye.y) ** 2 + (z - this.eye.z) ** 2 });
  }

  end(): void {
    this.waiting.sort((a, b) => b.far - a.far);
    // When there is no room for all of them, those far away are left out.
    const shown = this.waiting.slice(Math.max(0, this.waiting.length - this.capacity));
    shown.forEach(({ x, y, z, size, alpha, light, turn }, i) => {
      this.spots.setXYZ(i, x, y, z);
      this.looks.setXYZW(i, size, alpha, light, turn);
    });
    this.mesh.geometry.instanceCount = shown.length;
    this.spots.needsUpdate = this.looks.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
