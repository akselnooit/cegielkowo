import * as THREE from "three";
import { launcherShape, type InHands } from "@/components/malinka/launcher-models";
import { ARM_IDS, THROW_IDS } from "@/lib/malinka-arms";
import type { LauncherSkin } from "@/lib/skins";

const [WIDE, HIGH] = [264, 120];
/** Short launchers are shown a little bigger than they are, or one would hardly see them beside the long ones. */
const LEAST = 0.62;

const known = new Map<LauncherSkin, Record<InHands, string>>();

/** Pictures of everything one can hold, from the side with the opening to the right, taken once for every paint. */
export function launcherPictures(skin: LauncherSkin): Record<InHands, string> {
  const before = known.get(skin);
  if (before) return before;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(WIDE, HIGH, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9db4c8, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(-4, 6, 3);
  scene.add(sun);
  const coat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), coat);
  scene.add(mesh);
  const camera = new THREE.OrthographicCamera();
  const middle = new THREE.Vector3();
  const taken = {} as Record<InHands, string>;
  for (const what of [...ARM_IDS, ...THROW_IDS, "cannon"] as InHands[]) {
    mesh.geometry = launcherShape(what, skin);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    box.getCenter(middle);
    const [long, tall] = [box.max.z - box.min.z, box.max.y - box.min.y];
    const isSmall = long < 0.25;
    const half = Math.max((isSmall ? long : Math.max(LEAST, long)) / 2, ((tall / 2) * WIDE) / HIGH) * 1.07;
    camera.left = -half;
    camera.right = half;
    camera.top = (half * HIGH) / WIDE;
    camera.bottom = -camera.top;
    camera.near = 0.1;
    camera.far = 20;
    camera.position.copy(middle).add(new THREE.Vector3(-5, 0.9, 0.55));
    camera.lookAt(middle);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    taken[what] = renderer.domElement.toDataURL("image/png");
  }
  coat.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  known.set(skin, taken);
  return taken;
}
