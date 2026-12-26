import * as THREE from "three";
import { hue } from "@/components/theme/theme";
import { BuildingField } from "@/components/village/building-parts";
import { createBuilding } from "@/components/village/village-buildings";
import { BUILDING_IDS, type BuildingId } from "@/lib/village";

const SIZE = 176;
let pictures: Record<BuildingId, string> | null = null;

/** A small picture of every building, taken once, for children who choose by looking. */
export function buildingPictures(): Record<BuildingId, string> {
  if (pictures) return pictures;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, hue(0xb9c79a), 2));
  const sun = new THREE.DirectionalLight(hue(0xfff1d6), 2.2);
  sun.position.set(-6, 12, 9);
  scene.add(sun);
  const field = new BuildingField(scene, 60);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 60);
  const taken = {} as Record<BuildingId, string>;
  const box = new THREE.Box3();
  const ball = new THREE.Sphere();
  for (const id of BUILDING_IDS) {
    const { group } = createBuilding(id, 4);
    group.updateMatrixWorld(true);
    box.makeEmpty();
    group.traverse((part) => {
      if (part.children.length > 0) return;
      const at = new THREE.Vector3().setFromMatrixPosition(part.matrixWorld);
      box.expandByPoint(at.clone().addScaledVector(part.scale, 0.4)).expandByPoint(at.addScaledVector(part.scale, -0.4));
    });
    box.getBoundingSphere(ball);
    const distance = (ball.radius * 0.95) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.copy(ball.center).add(new THREE.Vector3(0.35, 0.5, 0.95).normalize().multiplyScalar(distance));
    camera.lookAt(ball.center);
    field.begin();
    field.add(group);
    field.end();
    renderer.render(scene, camera);
    taken[id] = renderer.domElement.toDataURL("image/png");
  }
  field.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  pictures = taken;
  return taken;
}
