import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { themed } from "@/components/theme/theme";

/** Shapes that only some styles have. Every one fits into a box of one unit around its middle. */

/** A heart that stands upright and looks along z. Small ones that come in crowds are plainer. */
export function heart(size = 1, isPlain = false): THREE.BufferGeometry {
  const outline = new THREE.Shape();
  outline.moveTo(0, -0.5);
  outline.bezierCurveTo(-0.12, -0.32, -0.5, -0.12, -0.5, 0.18);
  outline.bezierCurveTo(-0.5, 0.42, -0.33, 0.5, -0.24, 0.5);
  outline.bezierCurveTo(-0.1, 0.5, 0, 0.4, 0, 0.28);
  outline.bezierCurveTo(0, 0.4, 0.1, 0.5, 0.24, 0.5);
  outline.bezierCurveTo(0.33, 0.5, 0.5, 0.42, 0.5, 0.18);
  outline.bezierCurveTo(0.5, -0.12, 0.12, -0.32, 0, -0.5);
  const solid = new THREE.ExtrudeGeometry(outline, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.1,
    bevelSegments: isPlain ? 1 : 2,
    curveSegments: isPlain ? 2 : 5,
  });
  solid.translate(0, 0, -0.09);
  // With an index like all other shapes, so that they can be joined.
  const shape = mergeVertices(solid);
  solid.dispose();
  return shape.scale(size, size, size);
}

/** A crystal, longer than it is wide. */
export function crystal(width = 0.62, height = 1): THREE.BufferGeometry {
  const solid = new THREE.OctahedronGeometry(0.5, 0);
  // Here as well: with an index, so that it can be joined with others.
  const shape = mergeVertices(solid);
  solid.dispose();
  return shape.scale(width, height, width);
}

/** Flat faces with hard edges, as if cut from stone. */
export function cut(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  if (flat !== shape) shape.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** Turned around the upright axis: `profile` goes from the bottom to the top, as pairs of radius and height. */
export function turned(profile: [number, number][], sides: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), sides);
}

/** A few balls that melt into one, for trees of candy floss. It is as tall and as wide as a cone would be. */
export function floss(radius: number, height: number): THREE.BufferGeometry {
  const balls = [
    [0, 0.12, 0, 0.62],
    [-0.42, -0.14, 0.12, 0.5],
    [0.4, -0.1, -0.1, 0.52],
    [0.04, -0.12, 0.4, 0.48],
    [-0.04, 0.02, -0.4, 0.46],
  ].map(([x, y, z, size]) => new THREE.SphereGeometry(size * radius, 9, 7).translate(x * radius, y * height, z * radius));
  const whole = mergeGeometries(balls);
  for (const ball of balls) ball.dispose();
  return whole;
}

/** A fir of three layers with hard edges. */
export function fir(radius: number, height: number, sides = 6): THREE.BufferGeometry {
  const layers = [
    [1.05, 0.5, -0.24],
    [0.8, 0.46, 0.08],
    [0.52, 0.44, 0.34],
  ].map(([wide, tall, y]) => new THREE.ConeGeometry(wide * radius, tall * height, sides, 1, true).translate(0, y * height, 0));
  const whole = mergeGeometries(layers);
  for (const layer of layers) layer.dispose();
  return cut(whole);
}

/**
 * The shapes that buildings, cars and everything beside the road are put together from. The same plan makes
 * a house of any style: round and soft for the dolls, cut from stone for the heroes.
 */
export const BUILDING_SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  roof: () =>
    themed(
      () => new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4),
      // Like the skirt of a ball gown.
      () => turned([[0.6, -0.5], [0.62, -0.42], [0.5, -0.2], [0.34, 0.06], [0.16, 0.3], [0, 0.5]], 14),
      // With eaves that stand out, and steep towards the top.
      () => cut(turned([[0.8, -0.5], [0.78, -0.4], [0.5, -0.16], [0.26, 0.2], [0, 0.62]], 4).rotateY(Math.PI / 4))
    )(),
  cone: () =>
    themed(
      () => new THREE.ConeGeometry(0.5, 1, 14),
      () => turned([[0.5, -0.5], [0.5, -0.42], [0.42, -0.2], [0.27, 0.1], [0.1, 0.38], [0, 0.5]], 12),
      () => cut(turned([[0.54, -0.5], [0.5, -0.4], [0.3, -0.05], [0, 0.6]], 6))
    )(),
  cylinder: () =>
    themed(
      () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
      () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
      () => cut(new THREE.CylinderGeometry(0.47, 0.53, 1, 8))
    )(),
  ball: () =>
    themed(
      () => new THREE.SphereGeometry(0.5, 12, 9),
      () => new THREE.SphereGeometry(0.5, 12, 9),
      () => cut(new THREE.IcosahedronGeometry(0.53, 1))
    )(),
  ring: () => new THREE.TorusGeometry(0.5, 0.05, 6, 24),
  /** These two are only in the styles that need them. */
  heart: () => heart(),
  crystal: () => crystal(),
};
