import * as THREE from "three";
import { AvatarModel } from "@/components/people/avatar-model";
import { hue } from "@/components/theme/theme";
import type { Look } from "@/lib/avatar";
import { ACT_SECONDS, poseAt, type ActId } from "@/lib/avatar-moves";

/** What the figure does to show how it likes its new clothes. */
const JOY: ActId[] = ["wave", "jump", "dance"];

/** The figure of the player in front of a mirror. */
export class MirrorScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 192 / 320, 0.5, 20);
  private readonly coat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly floor = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 32).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: hue(0xa9c88b) })
  );
  private model: AvatarModel | null = null;
  private act: { id: ActId; seconds: number } | null = null;
  private changes = 0;
  private clock = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(192, 320, false);
    this.renderer.shadowMap.enabled = true;
    const sun = new THREE.DirectionalLight(hue(0xfff1d6), 2.1);
    sun.position.set(-2, 4, 3);
    sun.castShadow = true;
    this.floor.receiveShadow = true;
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0xb9c79a), 2), sun, this.floor);
    this.camera.position.set(0, 1.1, 3.5);
    this.camera.lookAt(0, 0.8, 0);
  }

  show(look: Look): void {
    this.model?.dispose();
    this.model = new AvatarModel(look, this.coat);
    this.scene.add(this.model.root);
    this.act = { id: JOY[this.changes++ % JOY.length], seconds: 0 };
  }

  draw(dt: number): void {
    this.clock += dt;
    if (this.act && (this.act.seconds += dt) >= ACT_SECONDS[this.act.id]) this.act = null;
    const pose = poseAt(0, 0, this.act?.id ?? null, this.act?.seconds ?? 0, this.clock);
    this.model?.place(0, 0, Math.sin(this.clock * 0.7) * 0.55, pose);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.model?.dispose();
    this.coat.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.renderer.dispose();
  }
}
