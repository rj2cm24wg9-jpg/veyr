/**
 * What the sky does to everything that stands under it. One patch in three's own shader chunks, so that stone, thatch,
 * planks, trunks, props, beasts and people all darken and shine in the rain, whiten from the top in snow, and catch
 * lightning from the side it struck on, from the same few numbers and with no work per material and no extra draw.
 *
 * The patch reads the world place of a pixel from the air's ray (engine/shading.ts), so it needs no varying of its own.
 * Water opts out with `SKYLESS`; the ground does its own wetting.
 */
import * as THREE from "three";
import { GROUND_SKY } from "../engine/ground.ts";

/**
 * [0] wet, snow lying, rain falling (0..1), seconds
 * [1] the roof map: its middle (x, z), one over its span, 1 while it holds a picture
 * [2] toward the last lightning stroke, and how bright it is now
 * [3] the height the roof map counts from, wind (0..1)
 */
export const SKY_NOW = new Float32Array(16);
SKY_NOW[9] = 1;

/** The same for the ground, which keeps its own wet and snow (engine/ground.ts): only the lightning is left in. */
const GROUND_NOW = new Float32Array(16);
export function tellGround() {
  GROUND_NOW.set(SKY_NOW);
  GROUND_NOW[0] = GROUND_NOW[1] = GROUND_NOW[2] = 0;
}

/** Put in front of a fragment shader whose material looks after its own wet and snow. */
export const SKYLESS = "#define VK_SKYLESS\n";

/** Stands for the roof map's render target: uniform tables are cloned per material, so it must clone to itself. */
class RoofTexture extends THREE.ExternalTexture {
  clone(): this {
    return this;
  }
}
export const roofTexture = new RoofTexture();
roofTexture.userData.owner = "shared";

export const SKY_PARS = /* glsl */ `
#ifndef VK_SKY
#define VK_SKY
uniform vec4 vkSky[4];
#ifdef USE_SHADOWMAP
uniform highp sampler2D vkRoof;
#endif
float vkSpeck(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vkMottle(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vkSpeck(i), vkSpeck(i + vec2(1.0, 0.0)), f.x), mix(vkSpeck(i + vec2(0.0, 1.0)), vkSpeck(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** 1 under the open sky, 0 under a roof. A wall asks a little way out from its face, or it would shelter itself */
float vkOpen(vec3 p, vec3 n) {
  #ifdef USE_SHADOWMAP
    if (vkSky[1].w < 0.5) return 1.0;
    vec2 at = (p.xz + n.xz * 0.45 - vkSky[1].xy) * vkSky[1].z;
    float out_ = max(abs(at.x), abs(at.y));
    if (out_ > 0.5) return 1.0;
    float roof = texture2D(vkRoof, vec2(0.5 + at.x, 0.5 - at.y)).r + vkSky[3].x;
    return max(1.0 - smoothstep(0.3, 0.75, roof - p.y), smoothstep(0.44, 0.5, out_));
  #else
    return 1.0;
  #endif
}
#endif
`;

const SKY_BODY = /* glsl */ `
#if defined(USE_FOG) && !defined(VK_SKYLESS)
if (vkSky[0].x + vkSky[0].y + vkSky[2].w > 0.004) {
  vec3 skP = cameraPosition + vAirRay;
  vec3 skN = inverseTransformDirection(normal, viewMatrix);
  float skOpen = vkOpen(skP, skN);
  if (vkSky[0].x > 0.004) {
    // tops are soaked, sides run in streaks, the underside stays nearly dry
    float skRun = vkMottle(vec2((skP.x + skP.z) * 2.6, skP.y * 0.35 + vkSky[0].w * 0.45));
    float skFace = mix(mix(0.12, 0.55 + 0.4 * skRun, smoothstep(-0.6, 0.0, skN.y)), 1.0, smoothstep(0.15, 0.7, skN.y));
    float skWet = vkSky[0].x * skOpen * skFace;
    #ifdef STANDARD
      // what drinks the water darkens; what is already smooth only shines
      float skDry = smoothstep(0.3, 0.8, roughnessFactor) * (1.0 - metalnessFactor);
      #if defined( USE_ALPHATEST ) || defined( DOUBLE_SIDED )
        float skSmooth = 0.62; // leaves, blades and cloth: they darken, and shine little
      #else
        float skSmooth = mix(0.36, 0.2, smoothstep(0.3, 0.9, skN.y));
      #endif
      // and so does anything green: turf, moss, a cloak
      skSmooth = mix(skSmooth, 0.72, smoothstep(0.04, 0.25, 1.0 - max(diffuseColor.r, diffuseColor.b) / max(diffuseColor.g, 1e-3)));
      roughnessFactor = min(roughnessFactor, mix(roughnessFactor, skSmooth, skWet * 0.88));
      #ifndef FLAT_SHADED
        normal = normalize(mix(normal, nonPerturbedNormal, skWet * 0.45)); // the film fills the grain
      #endif
    #else
      float skDry = 1.0;
    #endif
    float skL = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    diffuseColor.rgb = max(mix(vec3(skL), diffuseColor.rgb, 1.0 + 0.18 * skWet * skDry), 0.0) * (1.0 - 0.42 * skWet * skDry);
  }
  if (vkSky[0].y > 0.004) {
    float skGrain = vkMottle(skP.xz * 1.7) * 0.6 + vkMottle(skP.xz * 7.0 + skP.y * 3.0) * 0.4;
    // a dusting on what faces straight up first, then deeper and further down the slopes
    float skLie = vkSky[0].y * skOpen;
    float skCover = smoothstep(0.0, 0.3, skLie * 1.45 - skGrain * 0.42 - (1.0 - smoothstep(0.12, 0.85, skN.y)) * 1.15);
    #ifdef USE_ALPHATEST
      skCover *= 0.75;
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.64, 0.75) * (0.88 + 0.2 * skGrain), skCover * 0.95);
    #ifdef STANDARD
      roughnessFactor = mix(roughnessFactor, 0.78, skCover);
      metalnessFactor *= 1.0 - skCover;
      #ifndef FLAT_SHADED
        normal = normalize(mix(normal, nonPerturbedNormal, skCover * 0.7));
      #endif
    #endif
  }
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.62, 0.73, 1.0) * (vkSky[2].w * skOpen * (0.12 + 0.88 * max(dot(skN, vkSky[2].xyz), 0.0)));
}
#endif
`;

let installed = false;
/** Once, before the first material compiles. The weather layer does it, as it is made with the world. */
export function installWeathered() {
  if (installed) return;
  installed = true;
  // every ground material takes its weather from this table; three.js lets a material's own entry win over the library's
  Object.assign(GROUND_SKY, { vkSky: { value: GROUND_NOW } });
  const C = THREE.ShaderChunk;
  C.emissivemap_pars_fragment += SKY_PARS;
  C.emissivemap_fragment += SKY_BODY;
  for (const lib of Object.values(THREE.ShaderLib)) {
    if (!lib.uniforms.emissiveMap) continue;
    lib.uniforms.vkSky = { value: SKY_NOW };
    lib.uniforms.vkRoof = { value: roofTexture };
  }
}
