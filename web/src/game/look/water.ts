/**
 * The one water of Veyrmarch: what every river, creek, marsh and mire is drawn with.
 *
 * Seen from above it is clear at the edge and dark in the deep, each colour of light lost at its own rate on the way to
 * the bed and back. Medium and High bend the look at the bed through the ripples and lay pebbles and dancing light on it;
 * High mirrors the banks from last frame's picture and rings whatever stands in the water with foam. Low works out the
 * same colours from the depth alone, with no more texture reads than before.
 */
import * as THREE from "three";
import { lowTier } from "../engine/lowTier.ts";
import { chopTex, DEPTHS, pebbleTex, type DepthMap } from "./watertex.ts";
import { SKYLESS } from "./weathered.ts";

/** goes in after three's own declarations, so that fog, shadows and last frame's picture are in scope */
export const PARS_AT = "#include <clipping_planes_pars_fragment>";
export const WATER_PARS = /* glsl */ `
uniform float uWTime; uniform vec3 uWSun; uniform vec3 uWSunCol; uniform vec3 uWZenith; uniform float uRain;
#ifdef W_FINE
uniform sampler2D uChop; uniform sampler2D uPebble;
#endif
float rHash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
vec3 wAir() {
  #ifdef USE_FOG
    return fogColor;
  #else
    return uWZenith;
  #endif
}
/** light left after so many metres of water: red goes first and blue is stained out, so the deep is bottle green */
vec3 wThrough(float metres) { return exp(-vec3(1.25, 0.72, 1.05) * metres); }
/** a drop in every cell, each to its own time */
void wRain(vec2 at, float dist, inout vec2 n, inout float crest) {
  if (uRain <= 0.02 || dist >= 34.0) return;
  for (int k = 0; k < 2; k++) {
    vec2 p = at * (k == 0 ? 1.7 : 2.6) + float(k) * 7.3, cell = floor(p);
    float h = rHash(cell), run = uWTime * (0.8 + h * 0.5) + h * 9.0, life = fract(run);
    float turn = rHash(cell + floor(run)); // a new place each time it falls
    vec2 d = fract(p) - 0.5 - (vec2(turn, fract(turn * 57.0)) - 0.5) * 0.4;
    float r = length(d), w = sin((r - life * 0.32) * 42.0) * smoothstep(0.11, 0.0, abs(r - life * 0.32)) * (1.0 - life);
    w *= step(fract(h * 131.0), uRain) * smoothstep(34.0, 12.0, dist);
    n += d / max(r, 0.02) * w * 0.4;
    crest += max(w, 0.0) * 0.36 + smoothstep(0.07, 0.0, r) * smoothstep(0.16, 0.0, life) * step(fract(h * 131.0), uRain) * smoothstep(20.0, 8.0, dist);
  }
}
/** what a mirror ray meets: the banks where last frame's picture shows them, else open sky over a dark line of trees */
vec3 wMirror(vec3 N, vec3 V, vec3 P, float woods, out vec3 glit) {
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 hor = wAir(), sun = normalize(uWSun);
  float sunUp = smoothstep(-0.05, 0.15, uWSun.y), low = 1.0 - smoothstep(0.1, 0.75, uWSun.y);
  float toSun = max(dot(normalize(R.xz + 1e-4), normalize(uWSun.xz + 1e-4)), 0.0);
  vec3 band = mix(hor, uWSunCol * 0.85, sunUp * low * toSun * 0.6);
  vec3 sky = mix(band, uWZenith * 1.12, smoothstep(0.04, 0.55, R.y));
  float az = atan(R.x, R.z);
  float trees = woods * (0.2 + 0.1 * sin(az * 9.0 + P.z * 0.05) + 0.055 * sin(az * 23.0 + P.x * 0.21) + 0.03 * sin(az * 61.0));
  vec3 wood = hor * vec3(0.17, 0.22, 0.2) + vec3(0.02, 0.012, 0.034);
  vec3 seen = mix(wood, sky, smoothstep(trees - 0.07, trees + 0.09, R.y));
  float sd = max(dot(R, sun), 0.0);
  glit = uWSunCol * (pow(sd, 480.0) * 2.6 + pow(sd, 48.0) * 0.16) * sunUp;
  // lightning lies on the water too
  glit += vec3(0.62, 0.72, 1.0) * vkSky[2].w * pow(max(dot(R, vkSky[2].xyz), 0.0), 14.0) * 0.5;
  #ifdef USE_SHADOWMAP
    vec4 ssr = vkReflect(-vViewPosition, normalize((viewMatrix * vec4(N, 0.0)).xyz), normalize(vViewPosition), 0.03);
    seen = mix(seen, ssr.rgb, ssr.a);
    glit *= 1.0 - ssr.a * 0.85;
  #endif
  return seen;
}
/** foam round whatever stands in the water: how thin the water is here by last frame's depth (High), 0 elsewhere */
float wStanding(vec3 V) {
  #ifdef USE_SHADOWMAP
    if (vkView[4].x <= 0.0) return 0.0;
    vec4 at = vkLast(-vViewPosition);
    vec2 uv = at.xy / at.w * 0.5 + 0.5;
    if (at.w <= 0.0 || vkOff(uv)) return 0.0;
    float behind = vkLastDepth(uv) - at.w;
    float under = behind * length(vViewPosition) / max(vViewPosition.z, 0.05) * max(V.y, 0.06);
    return step(0.0, behind) * smoothstep(0.17, 0.02, under);
  #else
    return 0.0;
  #endif
}
#ifdef W_FINE
/** froth is a net of small cells, and thins to its threads: cover 0..1 */
float wFroth(vec2 p, vec2 drift, float cover) {
  float cells = texture2D(uPebble, p * 0.62 - drift * 0.62).a * 0.62 + texture2D(uPebble, p.yx * 0.27 + 0.4 - drift.yx * 0.27).a * 0.38;
  return smoothstep(0.0, 0.28, cover - cells * 0.86);
}
/** the pebbled bed under this much water, through the ripples, with the light that dances on it */
vec3 wBed(vec3 P, vec3 V, vec2 n, float deep, float sunUp, out float metres) {
  vec3 T = refract(-V, normalize(vec3(n.x, 1.0, n.y)), 0.752);
  float steep = max(-T.y, 0.35);
  vec2 hit = P.xz + T.xz / steep * deep;
  metres = deep * (1.0 / steep + 1.1);
  vec4 small = texture2D(uPebble, hit * 0.52), large = texture2D(uPebble, hit.yx * 0.19 + 0.31);
  vec3 bed = mix(small.rgb, large.rgb, smoothstep(0.25, 0.7, large.a) * 0.75);
  bed = mix(vec3(0.075, 0.058, 0.036), bed, 0.35 + 0.65 * smoothstep(0.05, 0.4, max(small.a, large.a)));
  vec2 u = texture2D(uChop, hit * 0.19 + uWTime * vec2(0.013, 0.021)).xy + texture2D(uChop, hit.yx * 0.23 - uWTime * vec2(0.019, 0.011)).xy - 1.0;
  float dance = pow(clamp(1.0 - (abs(u.x) + abs(u.y)) * 1.7, 0.0, 1.0), 2.5) * smoothstep(0.02, 0.3, deep) * sunUp;
  return bed * (0.8 + dance * 1.7);
}
#endif
`;

const FINE = { uChop: { value: null as THREE.Texture | null }, uPebble: { value: null as THREE.Texture | null } };
/** Called as each program is built: asks for the fine textures only on the tiers that read them. */
export function fineWater(shader: THREE.WebGLProgramParametersWithUniforms): boolean {
  if (lowTier()) return false;
  FINE.uChop.value ??= chopTex();
  FINE.uPebble.value ??= pebbleTex();
  Object.assign(shader.uniforms, FINE);
  shader.fragmentShader = `#define W_FINE\n${shader.fragmentShader}`;
  return true;
}

/** rain on every standing water, written by whoever knows the sky (engine/atmosphere.ts) */
export const POOL_RAIN = { value: 0 };

type Shared = Record<"uWTime" | "uWSun" | "uWSunCol" | "uWZenith", THREE.IUniform>;
export type Pool = {
  /** drift, metres a second */
  flow: readonly [number, number];
  depth: DepthMap;
  /** how much duckweed and film lies on it, 0..1 */
  scum: number;
  /** how black it is: 0 a clear marsh, 1 the Mire */
  murk: number;
  /** how high a line of trees it mirrors where nothing better is known, 0 for open fen */
  woods?: number;
};

/** Still water over uneven ground: turn a level sheet's material into marsh or mire. `ripples` must be its normalMap. */
export function pool(mat: THREE.MeshPhongMaterial, shared: Shared, o: Pool): THREE.MeshPhongMaterial {
  const own = {
    uFlow: { value: new THREE.Vector2(...o.flow) }, uDeepMap: { value: o.depth.map }, uDeepAt: { value: o.depth.at },
    uPool: { value: new THREE.Vector3(o.scum, o.murk, o.woods ?? 0.5) }, uRain: POOL_RAIN,
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = SKYLESS + shader.fragmentShader
      .replace(PARS_AT, `${PARS_AT}\nvarying vec3 vWPos; uniform vec2 uFlow; uniform sampler2D uDeepMap; uniform vec4 uDeepAt; uniform vec3 uPool;\n${WATER_PARS}`)
      .replace("#include <color_fragment>", POOL_TINT)
      .replace("#include <opaque_fragment>", POOL_FACE);
    fineWater(shader);
  };
  mat.customProgramCacheKey = () => `pool2|${lowTier() ? 0 : 1}`;
  return mat;
}

const POOL_TINT = /* glsl */ `#include <color_fragment>
vec3 wV = cameraPosition - vWPos;
float dist = length(wV);
wV /= dist;
vec2 wP = vWPos.xz, wGo = uFlow * uWTime;
vec2 wBig = texture2D(normalMap, wP * 0.055 + wGo * 0.055).xy * 2.0 - 1.0;
vec2 wMid = texture2D(normalMap, wP.yx * 0.21 - wGo.yx * 0.17 + 0.37).xy * 2.0 - 1.0;
float calm = 1.0 / (1.0 + dist * 0.05);
vec2 wN = wBig * 0.075 + wMid * 0.07 * (0.35 + 0.65 * calm);
float crest = 0.0;
// roots, mud and reeds push the shallows about: no straight edge
vec2 wAt = (wP - uDeepAt.xy) * uDeepAt.zw;
float inMap = step(0.0, min(min(wAt.x, wAt.y), 1.0 - max(wAt.x, wAt.y)));
float wDeep = mix(1.6, texture2D(uDeepMap, wAt).r * ${DEPTHS.span.toFixed(1)} - ${DEPTHS.dry.toFixed(1)}, inMap);
wDeep += (wMid.x * 0.5 + wBig.y * 0.5) * 0.3 * smoothstep(0.7, 0.05, wDeep);
float shore = smoothstep(0.55, 0.05, wDeep);
#ifdef W_FINE
  vec2 wFine = texture2D(uChop, wP * 0.31 + wGo * 0.5).xy * 2.0 - 1.0;
  wN += wFine * 0.05 * calm * (1.0 + uRain * 2.0);
#endif
wRain(wP, dist, wN, crest);
// tea-brown over the mud, then black-green
vec3 wBody = mix(vec3(0.036, 0.06, 0.044), vec3(0.008, 0.02, 0.0125), uPool.y);
vec3 wMud = mix(vec3(0.12, 0.1, 0.06), vec3(0.075, 0.07, 0.036), uPool.y);
#ifdef W_FINE
  float wPath;
  vec3 wFloor = wBed(vWPos, wV, wN * 0.8, max(wDeep, 0.0), smoothstep(0.02, 0.35, uWSun.y), wPath) * mix(vec3(1.0), wMud * 7.0, 0.35 + uPool.y * 0.5);
  vec3 wLeft = wThrough(wPath * (0.9 + uPool.y * 1.2));
#else
  vec3 wFloor = wMud, wLeft = wThrough(max(wDeep, 0.0) * (2.2 + uPool.y * 2.0));
#endif
diffuseColor.rgb = mix(wBody, wFloor, wLeft);
diffuseColor.a = mix(0.35, 0.95, smoothstep(0.02, 0.4, wDeep));
// duckweed gathers along the banks and in lazy rafts; it lies on the water, so it takes the light as a leaf does
vec2 wIsle = texture2D(normalMap, wP.yx * 0.017 + wGo * 0.01 + 0.61).xy * 2.0 - 1.0;
float raft = smoothstep(0.1, 0.75, wIsle.x * 1.1 + wBig.y * 0.55 + wMid.x * 0.3 + 0.12) * 0.8 + shore * shore * 0.55;
raft *= uPool.x * smoothstep(0.0, 0.09, wDeep);
float weed = 0.0;
#ifdef W_FINE
  if (raft > 0.01) {
    // two sizes of leaf, and crumbs along the edge of each raft
    vec4 leaf = texture2D(uPebble, wP * 1.35 + wGo * 0.35), pad = texture2D(uPebble, wP.yx * 0.71 + wGo.yx * 0.35 + 0.23);
    vec2 clot = texture2D(normalMap, wP * 0.47 + 0.19).xy * 2.0 - 1.0;
    float thick = raft + clot.x * 0.28 + clot.y * 0.2, big = step(0.62, pad.g + clot.x * 0.3) * smoothstep(0.3, 0.45, pad.a);
    float leafy = max(smoothstep(0.2, 0.45, leaf.a), big);
    weed = smoothstep(0.42, 0.62, thick - (1.0 - leaf.a) * 0.18) * mix(leafy, 0.8, smoothstep(5.0, 18.0, dist));
    vec3 green = mix(vec3(0.034, 0.055, 0.014), vec3(0.115, 0.135, 0.036), clamp(leaf.a * 0.6 + clot.y * 0.5 + big * 0.2, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, green, weed);
    diffuseColor.a = max(diffuseColor.a, weed * 0.96);
  }
#else
  weed = smoothstep(0.45, 0.8, raft) * 0.7;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.09, 0.024), weed);
#endif`;

const POOL_FACE = /* glsl */ `{
  // a bubble swells, sits, and goes: marsh gas
  float skin = 0.0;
  if (uPool.x > 0.0 && dist < 22.0) {
    vec2 p = wP * 0.8, cell = floor(p);
    float h = rHash(cell), run = uWTime * (0.13 + h * 0.1) + h * 17.0, life = fract(run), pick = rHash(cell + floor(run) * 3.7);
    vec2 d = (fract(p) - 0.5 - (vec2(pick, fract(pick * 41.0)) - 0.5) * 0.7) / 0.8;
    float r = length(d), big = (0.02 + 0.035 * h) * smoothstep(0.0, 0.3, life), on = step(pick, 0.35 * uPool.x) * smoothstep(0.1, 0.3, wDeep);
    float up = on * step(life, 0.86);
    skin = up * smoothstep(big, big * 0.75, r) * (0.25 + 0.75 * smoothstep(0.45, 0.95, r / big));
    wN += d / max(r, 0.01) * up * smoothstep(big * 1.1, big * 0.6, r) * r / big * 0.9;
    float gone = on * step(0.86, life) * (1.0 - (life - 0.86) / 0.14);
    crest += gone * smoothstep(0.03, 0.0, abs(r - 0.05 - (life - 0.86) * 2.6)) * 0.4;
  }
  vec3 N = normalize(vec3(wN.x, 1.0, wN.y) + vec3(wBig.x, 0.0, wMid.x) * weed * 0.05), glit;
  float cosV = clamp(dot(N, wV), 0.0, 1.0), fres = 0.025 + 0.9 * pow(1.0 - cosV, 4.4);
  vec3 seen = wMirror(N, wV, vWPos, uPool.z, glit);
  // a film of old leaves and iron: the faintest colours, seen only at a slant
  vec3 oil = 0.5 + 0.5 * cos(6.283 * (wBig.x * 1.4 + wMid.y * 0.6 + vec3(0.0, 0.33, 0.67)));
  seen *= mix(vec3(1.0), 0.72 + 0.5 * oil, uPool.x * 0.45 * smoothstep(0.1, 0.5, wBig.y + 0.35));
  float open = 1.0 - weed * 0.88;
  outgoingLight = mix(outgoingLight, seen, fres * open) + glit * open;
  // a pale line of scum where the water meets the mud and whatever stands in it
  float line = max(smoothstep(0.085, 0.02, wDeep + wMid.y * 0.02) * smoothstep(-0.2, 0.3, wBig.x + wMid.y), wStanding(wV) * 0.8);
  vec3 pale = wAir() * vec3(0.52, 0.55, 0.42) + uWSunCol * 0.06;
  #ifdef W_FINE
    line = max(line * 0.35, wFroth(wP, -wGo * 0.4, line)) * 0.6;
  #else
    line *= 0.4;
  #endif
  outgoingLight = mix(outgoingLight, pale, clamp(line + crest * 0.5 + skin * 0.35, 0.0, 0.8));
  float al = mix(diffuseColor.a, 1.0, clamp(fres * 1.3 + dot(glit, vec3(0.3)), 0.0, 1.0));
  diffuseColor.a = max(al, max(line, skin)) * smoothstep(0.0, 0.07, wDeep);
}
#include <opaque_fragment>`;
