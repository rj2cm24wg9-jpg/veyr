import * as THREE from "three";
import { BUILD, PLOT, piecePoint, type Piece } from "../systems/homestead.ts";
import { BOUNDS } from "./layout.ts";

/**
 * Keeps the overworld's planting out of what the player has built. The plants are baked into shared meshes, so
 * nothing is removed: a small map of built cells tells their shaders to sink whatever stands in one, under the
 * ground. Taking the piece away clears the cell and the same plants are back.
 */

/** height above the ground (m) that is cleared: a room's worth, so crowns overhead are left alone */
export const HEADROOM = 2.6;
const OPEN = -10000;
const CELL = PLOT.step;
// the build grid, carried out to the edges of the overworld
const x0 = PLOT.x + Math.floor((BOUNDS.minX - PLOT.x) / CELL) * CELL;
const z0 = PLOT.z + Math.floor((BOUNDS.minZ - PLOT.z) / CELL) * CELL;
const wide = Math.ceil((BOUNDS.maxX - x0) / CELL);
const deep = Math.ceil((BOUNDS.maxZ - z0) / CELL);

const tops = new Float32Array(wide * deep).fill(OPEN);
const map = new THREE.DataTexture(tops, wide, deep, THREE.RedFormat, THREE.FloatType);
map.needsUpdate = true;
const uniforms = { uClearMap: { value: map }, uClearOrigin: { value: new THREE.Vector2(x0, z0) }, uClearAny: { value: 0 } };

/** Where the built cells are now. Walls and fences stand between cells and clear nothing of their own. */
export function clearUnder(pieces: readonly Piece[], heightAt: (x: number, z: number) => number) {
  tops.fill(OPEN);
  let any = 0;
  for (const p of pieces) {
    if (BUILD[p.kind].footprint === "edge") continue;
    const at = piecePoint(p);
    const i = Math.floor((at.x - x0) / CELL), j = Math.floor((at.z - z0) / CELL);
    if (i < 0 || j < 0 || i >= wide || j >= deep) continue;
    tops[j * wide + i] = Math.max(tops[j * wide + i], heightAt(at.x, at.z) + HEADROOM);
    any = 1;
  }
  uniforms.uClearAny.value = any;
  map.needsUpdate = true;
}

/** The height a plant at this spot is cleared up to; far below the world where nothing is built. */
export function clearedTo(x: number, z: number) {
  const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL);
  return i < 0 || j < 0 || i >= wide || j >= deep ? OPEN : tops[j * wide + i];
}

// is this point of a plant standing in a built cell, below the room's height?
const BUILT = `uniform highp sampler2D uClearMap; uniform vec2 uClearOrigin; uniform float uClearAny;
bool clearedAt(vec3 w) {
  if (uClearAny < 0.5) return false;
  ivec2 cell = ivec2(floor((w.xz - uClearOrigin) / ${CELL.toFixed(1)}));
  return all(greaterThanEqual(cell, ivec2(0))) && all(lessThan(cell, textureSize(uClearMap, 0))) && w.y < texelFetch(uClearMap, cell, 0).r;
}`;
const WORLD = `#include <project_vertex>
  {
    vec4 cw = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      cw = instanceMatrix * cw;
    #endif
    cw = modelMatrix * cw;`;

/**
 * Teach a planting material about built cells. Wraps what it already does (wind, paint), so call it once they are on.
 * Cut-out leaves already throw pixels away, so theirs are cut exactly at the wall. Solid blades and pebbles are sunk
 * a vertex at a time instead, which leaves the depth test alone; they are too small to show the stretch.
 */
export function clearable(...materials: THREE.Material[]) {
  for (const mat of materials) {
    if (mat.userData.clearable) continue;
    mat.userData.clearable = true;
    const prev = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey;
    const cut = mat.alphaTest > 0;
    mat.onBeforeCompile = (shader, renderer) => {
      prev?.call(mat, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      const head = cut ? "#include <common>\nvarying vec3 vClearW;" : `#include <common>\n${BUILT}`;
      const body = cut ? `${WORLD}\n    vClearW = cw.xyz;\n  }` : `${WORLD}\n    if (clearedAt(cw.xyz)) gl_Position = projectionMatrix * viewMatrix * vec4(cw.x, cw.y - 100.0, cw.z, 1.0);\n  }`;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", head).replace("#include <project_vertex>", body);
      if (cut) shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vClearW;\n${BUILT}`)
        .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n  if (clearedAt(vClearW)) discard;");
    };
    mat.customProgramCacheKey = () => `${prevKey.call(mat)}|clearable${cut ? "-cut" : ""}`;
    mat.needsUpdate = true;
  }
}
