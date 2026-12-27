import * as THREE from "three";
import { themed } from "@/components/theme/theme";

/** The colour of the light of lamps and crystals. */
const LAMPLIGHT = new THREE.Color(themed(0xffd9a0, 0xffd3ea, 0xa9ecff));

/**
 * The paint for blocks: every side has its own layer of one texture, so that a whole chunk is drawn in one
 * call. How much daylight and lamplight there is at a corner is worked out with the shape, see `chunk-shape.ts`.
 */
export function blockMaterial(tiles: THREE.DataArrayTexture, isClear: boolean): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial(isClear ? { transparent: true, depthWrite: false } : {});
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tiles = { value: tiles };
    shader.uniforms.lamplight = { value: LAMPLIGHT };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 tile;\nattribute vec4 shine;\nvarying vec3 vTile;\nvarying vec2 vShine;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvTile = vec3(tile.xy / 64.0, tile.z);\nvShine = shine.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2DArray tiles;\nuniform vec3 lamplight;\nvarying vec3 vTile;\nvarying vec2 vShine;"
      )
      .replace("#include <map_fragment>", "diffuseColor *= texture(tiles, vTile);\nvec3 paint = diffuseColor.rgb;\ndiffuseColor.rgb *= vShine.x;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += paint * lamplight * vShine.y;");
  };
  return material;
}
