import * as THREE from "three";
import { lowTier } from "./lowTier.ts";

/**
 * One factory for the game's lit materials, so every object is physically based by default.
 *
 * Medium and High shade them as MeshStandardMaterial. Low shades the matt ones with three's Lambert program, which is
 * what they used before and costs a phone much less per pixel; metals stay physically based there, because a metal
 * without a reflection is just a dark shape. The material object is the same either way: only the program three picks
 * for it changes, so switching quality in the settings needs no rebuild and no scene walk.
 */

const live = new Set<WeakRef<THREE.MeshStandardMaterial>>();
type Relief = () => THREE.Texture | null;
const reliefs = new Map<THREE.MeshStandardMaterial, { map: Relief; scale: number }>();

type Shaded = { type: string; isMeshStandardMaterial: boolean; isMeshLambertMaterial?: boolean };

/** Pick the program for one material. Anything with real metal in it is always physically based. */
export function shade(mat: THREE.MeshStandardMaterial, low: boolean) {
  const lambert = low && mat.metalness < 0.3;
  const s = mat as unknown as Shaded;
  if (lambert === (s.type === "MeshLambertMaterial")) return;
  s.type = lambert ? "MeshLambertMaterial" : "MeshStandardMaterial";
  s.isMeshStandardMaterial = !lambert;
  s.isMeshLambertMaterial = lambert;
  mat.defines = lambert ? {} : { STANDARD: "" };
  // three keeps old programs per material but only the newest uniform table: going back to a tier would pair the standard
  // program with Lambert's uniforms and throw. Dropping both makes the next draw build them together
  mat.dispose();
  mat.needsUpdate = true;
}

function adopt(mat: THREE.MeshStandardMaterial) {
  live.add(new WeakRef(mat));
  const clone = mat.clone;
  mat.clone = function () {
    return adopt(clone.call(mat) as THREE.MeshStandardMaterial) as never;
  };
  shade(mat, lowTier());
  return mat;
}

/** A lit surface. Say what it is made of: roughness 0 is a mirror, 1 is chalk; metalness is 0 or close to 1. */
export const surface = (o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  adopt(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, ...o }));

/** Give a shared world material a relief map (normal in RGB, roughness in A) on Medium and High. `map` is called once needed. */
export function withRelief(mat: THREE.MeshStandardMaterial, map: Relief, scale = 1) {
  reliefs.set(mat, { map, scale });
  relief(mat, lowTier());
  return mat;
}

function relief(mat: THREE.MeshStandardMaterial, low: boolean) {
  const r = reliefs.get(mat)!;
  const tex = low ? null : r.map();
  if (mat.normalMap === tex) return;
  mat.normalMap = tex;
  mat.normalScale.setScalar(r.scale);
  const { VK_RELIEF: _, ...rest } = mat.defines ?? {};
  mat.defines = tex ? { ...rest, VK_RELIEF: "" } : rest;
  mat.needsUpdate = true;
}

/** Call when the quality tier changes (and once at start, for materials made before the tier was known). */
export function retierSurfaces() {
  const low = lowTier();
  for (const ref of live) {
    const mat = ref.deref();
    if (mat) shade(mat, low);
    else live.delete(ref);
  }
  for (const mat of reliefs.keys()) relief(mat, low);
}

/** Let a merged mesh carry its own roughness and metalness per vertex: attribute `pbr` (x roughness, y metalness). */
export function vertexPbr<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 pbr;\nvarying vec2 vPbr;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPbr = pbr;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPbr;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vPbr.x;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = vPbr.y;");
  };
  mat.customProgramCacheKey = () => "vertex-pbr";
  return mat;
}

/**
 * Metal mirrors what is about it, and out of doors that is mostly blue sky: steel read as blue paint. These lines, for after
 * `lights_fragment_maps`, leave what it mirrors its light and take most of its colour. `metal` is GLSL, 0 to 1.
 */
export const greySky = (metal: string) => /* glsl */ `
	radiance = mix( radiance, dot( radiance, vec3( 0.3, 0.59, 0.11 ) ) * vec3( 1.03, 1.0, 0.95 ), 0.85 * ${metal} );
	iblIrradiance = mix( iblIrradiance, vec3( dot( iblIrradiance, vec3( 0.3, 0.59, 0.11 ) ) ), 0.85 * ${metal} );
`;
/** The same for a material as it comes from its file or from `vertexPbr`: blades and hafts in a hand. */
export function steelNotBlue<T extends THREE.Material>(mat: T): T {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>" + greySky("metalnessFactor"));
  };
  mat.customProgramCacheKey = () => key + "-grey-sky";
  return mat;
}

/** How a painted blade is told from the rest of its picture: `light` brings it to the grey of worked steel, `cold` is how blue steel is painted at most. */
export type Steel = { light: number; cold: number };
/**
 * For a sword that came as one matt picture: what is painted a cold grey in it is bare steel and shines like it; rust, gold,
 * strong blue, grip and leather stay as they are painted.
 */
export function bareSteel<T extends THREE.MeshStandardMaterial>(mat: T, { light, cold }: Steel): T {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_fragment>", /* glsl */ `#include <map_fragment>
	float steelHigh = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), steelCold = ( diffuseColor.b - diffuseColor.r ) / max( steelHigh, 0.001 );
	float steel = smoothstep( 0.05, 0.2, steelCold ) * ( 1.0 - smoothstep( ${cold.toFixed(2)}, ${(cold + 0.1).toFixed(2)}, steelCold ) ) * smoothstep( 0.004, 0.016, steelHigh );
	diffuseColor.rgb = mix( diffuseColor.rgb, min( vec3( 0.7 ), dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) * ${light.toFixed(2)} * vec3( 1.03, 1.0, 0.95 ) ), steel );`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, 0.42, steel );")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n\tmetalnessFactor = 0.85 * steel;");
  };
  mat.customProgramCacheKey = () => `bare-steel-${light}-${cold}`;
  return steelNotBlue(mat);
}
