import * as THREE from "three";

/** A shape that carries its own colour, so that many of them can be joined and drawn in one call. */
export function painted(shape: THREE.BufferGeometry, { r, g, b }: THREE.Color): THREE.BufferGeometry {
  const count = shape.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  return shape.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}
