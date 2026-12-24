import * as THREE from "three";
import { catOfKey, tag, type Cat } from "./tag.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fbm, noise2, range, rng, type Rand } from "./noise.ts";
import { BRUSH_GLSL, brush } from "./brush.ts";
import { lowTier } from "./lowTier.ts";
import { kinOf, snagsOf, stand } from "../look/grove.ts";
import { leafTint, plantHash, treeHeight, WIND_GLSL, type Tint } from "./wind.ts";

/**
 * Geometry kit. Every generated geometry carries position, normal, uv and color so
 * any of them can be merged into one draw call per material.
 */

export const shared = { time: { value: 0 }, wind: { value: 1 } };

export function tint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color)) {
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  const col = new Float32Array(pos.count * 3);
  const fixed = typeof color === "function" ? null : new THREE.Color(color);
  for (let i = 0; i < pos.count; i++) {
    const c = fixed ?? (color as (x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color)(
      pos.getX(i), pos.getY(i), pos.getZ(i), nor ? nor.getX(i) : 0, nor ? nor.getY(i) : 1, nor ? nor.getZ(i) : 0,
    );
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Normalise a geometry so it can merge with others: indexed, with uv and color. */
export function prep(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation = 0xffffff) {
  if (!geo.index) {
    const n = geo.getAttribute("position").count;
    const idx = new Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(idx);
  }
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  if (!geo.getAttribute("uv")) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.getAttribute("position").count * 2), 2));
  if (!geo.getAttribute("color")) tint(geo, color);
  for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv", "color", "aSway"].includes(k)) geo.deleteAttribute(k);
  geo.morphAttributes = {};
  return geo;
}

export function merge(geos: THREE.BufferGeometry[]) {
  const g = mergeGeometries(geos.map((x) => prep(x)), false);
  if (!g) throw new Error("merge failed");
  return g;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const s = new THREE.Vector3();

export function place(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
  geo.applyMatrix4(m4);
  return geo;
}

/** A box whose UVs are in tiles of (tu × tv) metres, so textures keep a constant density. */
export function boxUV(w: number, h: number, d: number, tu = 2, tv = 2) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tu, (uv.getY(i) * dims[f][1]) / tv);
    }
  return g;
}

/** Ambient-occlusion-ish vertical gradient: darker at the base. */
export function aoTint(geo: THREE.BufferGeometry, base: THREE.ColorRepresentation, y0: number, y1: number, dark = 0.55) {
  const c = new THREE.Color(base);
  const out = new THREE.Color();
  return tint(geo, (_x, y) => {
    const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)));
    return out.copy(c).multiplyScalar(dark + (1 - dark) * t);
  });
}

/**
 * Gusts the player can watch arrive. The travelling wave is wind.ts's own, so drifting leaves keep step with it; here it
 * is held back to near calm and then let go as a front that rolls through about every six seconds, some stronger than
 * others. A front leans a plant over and turns its leaves, whose pale undersides show as a band of light crossing the wood.
 */
export const GUST_GLSL = /* glsl */ `
float vFront(vec2 p, float t) {
  float d = dot(p, VWIND);
  return smoothstep(0.42, 0.76, vGust(p, t)) * (0.74 + 0.26 * sin(d * 0.023 - t * 0.23));
}
/** how far a plant leans downwind; it gives less the further it is already over, so a storm bends and never flattens */
float vLean(vec2 p, float t, float front, float wind) {
  float x = wind * (0.3 + 2.3 * front + (0.16 + 0.2 * front) * sin(t * 1.9 + p.x * 0.31 + p.y * 0.23));
  return x / (1.0 + 0.16 * abs(x));
}
/** leaves turned over by the wind: their pale, dusty undersides, a shade darker again in the calm between */
vec3 vTurn(float front, float wind) { return 0.94 + vec3(0.95, 0.9, 0.72) * front * min(wind, 1.2); }
`;

/** Inject a wind sway into a material. Vertices above `from` metres bend downwind, more with height; instanced plants also vary in height and tone. */
/** `vary`: how much instances differ in height by where they stand; 0 for ones that move, which would jump in size as they went. `curl`: 1 for a stem that is firm at the foot and gives most at the tip. */
export function windy<T extends THREE.Material>(mat: T, strength: number, from: number, scale = 10, vary = 1, curl = 0): T {
  const uniforms = {
    uWindVary: { value: vary },
    uWindCurl: { value: curl },
    uWindStrength: { value: Number(strength.toFixed(3)) },
    uWindFrom: { value: Number(from.toFixed(2)) },
    uWindScale: { value: Number(scale.toFixed(2)) },
  };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uWind = shared.wind;
    shader.uniforms.uBrush = brush.at;
    shader.uniforms.uStir = brush.stir;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime; uniform float uWind; uniform float uWindStrength; uniform float uWindFrom; uniform float uWindScale; uniform float uWindVary; uniform float uWindCurl;\n" + WIND_GLSL + GUST_GLSL + BRUSH_GLSL)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          mat3 wm = mat3(modelMatrix);
          vec3 wo = modelMatrix[3].xyz;
          #ifdef USE_INSTANCING
            wm = wm * mat3(instanceMatrix);
            wo = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
          #endif
          float k = max(0.0, position.y - uWindFrom) / uWindScale;
          #ifdef USE_INSTANCING
            // no two clumps alike: height by plant, and drifts of moss and straw across the sward
            float ph = fract(sin(dot(floor(wo.xz * 8.0), vec2(12.9898, 78.233)) * 0.01) * 43758.5453);
            float drift = 0.5 + 0.3 * sin(wo.x * 0.19 + wo.z * 0.11) + 0.2 * sin(wo.z * 0.31 - wo.x * 0.07);
            transformed.y *= mix(1.0, 0.78 + 0.5 * ph, uWindVary);
            #ifdef USE_COLOR
              vColor.rgb *= mix(vec3(1.0), mix(vec3(0.8, 0.94, 0.78), vec3(1.28, 1.06, 0.68), clamp(drift * 0.75 + ph * 0.25, 0.0, 1.0)), min(1.0, k * 1.4));
            #endif
          #endif
          vec2 at = wo.xz + (wm * position).xz;
          float front = vFront(at, uTime);
          float bend = uWindStrength * mix(k, k * k, uWindCurl) * uWind * (0.4 + 8.5 * front + (0.3 + 1.4 * front) * sin(uTime * 1.9 + at.x * 0.31 + at.y * 0.23) + (0.15 + 1.3 * front) * sin(uTime * 6.3 + at.x * 2.1 + at.y * 1.7));
          #ifdef USE_COLOR
            vColor.rgb *= mix(vec3(1.0), vTurn(front, uWind), min(1.0, k * 1.4));
          #endif
          // a stem bows over rather than stretching: never past its own height, and lower the further it goes
          float tall = length(wm[1]), stem = max(0.02, k * uWindScale * tall);
          bend /= length(vec2(1.0, bend / (stem * 0.85)));
          transformed += vLocal(wm, VWIND * bend);
          transformed.y -= 0.5 * bend * bend / stem / max(1e-4, tall);
          vec3 give = vBrush(wo + wm * position, position.y * tall, uTime);
          transformed += vLocal(wm, give.xz);
          transformed.y += give.y / max(1e-4, tall);
        }`,
      );
  };
  mat.customProgramCacheKey = () => "windy";
  return mat;
}

/** Thin leaves let the light through: a frond seen from below is lit like its upper face, not as if it faced the soil. */
export function leafLit<T extends THREE.Material>(mat: T): T {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"));
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|leaf`;
  return mat;
}

/**
 * A pine out of a broadleaf's own leaf cards. `aPine` holds where each card corner sits in the pine (w is 0 on wood, which
 * both share) and `aKind`, one per tree, is 1 for a pine, so the two kinds stand in one draw with no triangle added.
 * Geometry without them reads aKind as 0 and is left alone.
 */
const PINE_NORMAL_GLSL = /* glsl */ `#include <beginnormal_vertex>
        if (aKind * aPine.w > 0.5) objectNormal = normalize(vec3(aPine.x, 0.55 * length(aPine.xz) + 0.25, aPine.z));`;
const PINE_GLSL = /* glsl */ `float sway = aSway;
        if (aKind * aPine.w > 0.5) {
          transformed = aPine.xyz;
          sway = max(0.0, aPine.y - 2.0) * 0.23;
          #ifdef USE_MAP
            vMapUv.y += 0.5; // the atlas' needles sit over its oak leaves
          #endif
          #ifdef USE_COLOR
            // dark in under the boughs, lighter at their tips and toward the top
            vColor.rgb = vec3(1.0, 1.1, 0.88) * (0.52 + 0.34 * min(1.0, length(aPine.xz) / 1.3) + 0.045 * aPine.y);
          #endif
        }`;

/** Where the leaf cards of `whole` (four corners each, after its `wood` vertices) sit when the tree is a pine: tiers of drooping boughs. */
export function pineCards(whole: THREE.BufferGeometry, wood: number) {
  const uv = whole.getAttribute("uv"), n = uv.count, out = new Float32Array(n * 4), cards = (n - wood) / 4, r = rng(811);
  const tiers = Math.round(cards / 4);
  for (let c = 0; c < cards; c++) {
    const tier = Math.min(tiers - 1, Math.floor((c * tiers) / cards)), first = Math.ceil((tier * cards) / tiers), around = Math.ceil(((tier + 1) * cards) / tiers) - first;
    const t = tier / (tiers - 1), reach = (1.75 - 1.2 * t) * (0.9 + r() * 0.2), top = 3.95 + 3.85 * t + r() * 0.12, drop = 1.8 - 0.35 * t;
    const a = ((c - first + (tier % 2) * 0.5) / around) * Math.PI * 2 + (r() - 0.5) * 0.25, half = Math.tan(Math.PI / around) * reach * 1.3;
    for (let m = 0; m < 4; m++) {
      const i = wood + c * 4 + m, side = uv.getX(i) < 0.25 ? -1 : 1, outer = m < 2, d = outer ? reach : 0.02, w = side * (outer ? half : 0.1 + reach * 0.3);
      out.set([Math.sin(a) * d + Math.cos(a) * w, outer ? top - drop + side * (r() - 0.5) * 0.2 : top, Math.cos(a) * d - Math.sin(a) * w, 1], i * 4);
    }
  }
  return new THREE.BufferAttribute(out, 4);
}

/** Wind for baked (merged) geometry: the sway weight is a per-vertex attribute, not local height. */
export function windyBaked<T extends THREE.Material>(mat: T, strength: number): T {
  const uniforms = { uWindBakedStrength: { value: Number(strength.toFixed(3)) } };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uWind = shared.wind;
    shader.uniforms.uBrush = brush.at;
    shader.uniforms.uStir = brush.stir;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime; uniform float uWind; uniform float uWindBakedStrength; attribute float aSway; attribute vec4 aPine; attribute float aKind; attribute vec4 aBark;\n" + WIND_GLSL + GUST_GLSL + BRUSH_GLSL)
      .replace("#include <beginnormal_vertex>", PINE_NORMAL_GLSL)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        ${PINE_GLSL}
        {
          mat4 wm = modelMatrix;
          #ifdef USE_INSTANCING
            wm = wm * instanceMatrix;
          #endif
          #ifdef USE_BATCHING
            wm = wm * batchingMatrix;
          #endif
          vec3 at = (wm * vec4(position, 1.0)).xyz;
          float front = vFront(at.xz, uTime);
          transformed += vLocal(mat3(wm), VWIND * (uWindBakedStrength * sway * vLean(at.xz, uTime, front, uWind)));
          // wood samples the atlas corner (uv 0.012) and stays stiff; boughs of leaves toss, low ones too, and every card shivers
          float leafy = step(0.03, uv.x) * min(1.0, sway * 5.0), bough = dot(floor(at / 2.5), vec3(1.7, 2.9, 2.3));
          // a bough gives less than its leaves and takes longer about it (aBark.w below 0, look/mesh.ts)
          float limb = (1.0 - step(0.03, uv.x)) * max(0.0, -aBark.w);
          transformed += vLocal(mat3(wm), VWIND * (limb * min(uWind, 1.6) * front * (0.42 + 0.14 * sin(uTime * 1.7 + dot(wm[3].xz, vec2(0.7, 1.1))))));
          float toss = leafy * min(uWind, 1.6) * front;
          transformed += vLocal(mat3(wm), VWIND * (toss * (0.42 + 0.2 * sin(uTime * 3.1 + bough))));
          transformed.y += toss * 0.24 * sin(uTime * 2.6 + bough * 1.3);
          float leaf = leafy * uWind * (0.3 + 1.6 * front);
          transformed += leaf * 0.055 * vec3(sin(uTime * 5.3 + dot(at, vec3(2.7, 1.9, 3.3))), sin(uTime * 6.1 + dot(at, vec3(1.7, 3.1, 2.3))), sin(uTime * 4.7 + dot(at, vec3(3.1, 2.3, 1.3))));
          #ifdef USE_COLOR
            vColor.rgb *= mix(vec3(1.0), vTurn(front, uWind), leafy);
          #endif
          // baked plants have forgotten their root, so height is taken from the hero's feet; wood stays put
          vec3 give = vBrush(at, step(0.03, uv.x) * (at.y - uBrush[0].z), uTime);
          transformed += vLocal(mat3(wm), give.xz);
          transformed.y += give.y / max(1e-4, length(wm[1].xyz));
        }`,
      );
  };
  mat.customProgramCacheKey = () => "windyBaked2";
  return mat;
}

/**
 * The painted look for world surfaces: brush-scale mottling in world space so no wall, roof or
 * field is one flat tone, and a hemisphere tint (cool from the sky, warm bounce from the ground).
 * Wraps whatever the material already injects (wind), so it can go on anything Lambert.
 */
export function painted<T extends THREE.Material>(mat: T, amount = 1): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const uniforms = { uPaintAmount: { value: Number(amount.toFixed(2)) } };
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uPaintAmount = uniforms.uPaintAmount;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uPaintAmount;");
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPaintW;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 pw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            pw = instanceMatrix * pw;
          #endif
          #ifdef USE_BATCHING
            pw = batchingMatrix * pw;
          #endif
          vPaintW = (modelMatrix * pw).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vPaintW;
        float pMottle = 0.5;
        float pHash(vec2 p) { p = mod(p, 289.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float pNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 pFn = normalize(cross(dFdx(vPaintW), dFdy(vPaintW)));
        {
          vec3 an = abs(pFn);
          vec2 pu = an.y > 0.6 ? vPaintW.xz : (an.x > an.z ? vPaintW.zy : vPaintW.xy);
          float n1 = pNoise(pu * 0.55);
          float n2 = pNoise(pu * vec2(2.3, 0.9) + 17.0);
          float n3 = pNoise(pu * 7.0 + 51.0);
          float m = n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
          float k = uPaintAmount;
          pMottle = m;
          diffuseColor.rgb *= 1.0 + (m - 0.5) * 0.3 * k;
          diffuseColor.rgb += (n1 - 0.5) * vec3(0.018, 0.004, -0.022) * k;
        }`,
      )
      // no surface is evenly worn (Standard materials only: Lambert has no such chunk, so this does nothing there)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        #ifdef VK_RELIEF
          roughnessFactor *= texture2D(normalMap, vNormalMapUv).a;
        #endif
        roughnessFactor = clamp(roughnessFactor + (pMottle - 0.5) * 0.22, 0.04, 1.0);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `{
          float up = pFn.y * 0.5 + 0.5;
          // LIGHTING-01: this unlit hemisphere tint was halved — it is added
          // to outgoingLight on every painted surface regardless of the sun,
          // so at full strength it lifted even night and shadowed faces.
          outgoingLight += diffuseColor.rgb * mix(vec3(0.035, 0.024, 0.014), vec3(0.014, 0.024, 0.04), up);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ""}|paint`;
  return mat;
}

/**
 * PERF-05: the LOD switch distance is a per-tier value, measured to each plant. Only Low builds far shapes
 * (ChunkBatch.add), so this is Low's distance; Medium and High keep full detail at every range.
 */
export const LOD_NEAR_LOW = 32;

export type Cullable = { cull: (x: number, z: number, d?: number) => void; maxDist: number };

/** Give one plant's leaves (not its wood, which samples the atlas corner) their own tone. */
function toneLeaves(g: THREE.BufferGeometry, x: number, z: number) {
  const uv = g.getAttribute("uv"), col = g.getAttribute("color");
  if (!uv || !col) return;
  let broad: ReturnType<typeof leafTint> | undefined, pine: typeof broad;
  for (let i = 0; i < col.count; i++) {
    const u = uv.getX(i);
    if (u < 0.03) continue;
    const t = u < 0.5 && uv.getY(i) > 0.5 ? (pine ??= leafTint(x, z, true)) : (broad ??= leafTint(x, z, false));
    col.setXYZ(i, col.getX(i) * t[0], col.getY(i) * t[1], col.getZ(i) * t[2]);
  }
}

type Planted = { x: number; z: number; near: THREE.BufferGeometry; /** undefined: no LOD of its own; null: not drawn beyond the switch */ far?: THREE.BufferGeometry | null; distant?: THREE.BufferGeometry; reach: number };

/** Plants this much past the switch keep the detail they had, so standing on the line does not flicker. */
const LOD_HOLD = 3;
/** Past this (m) a tree whose far shape carries a `distant` one shows that: mist hides a third of its colour by then. */
const LOD_DISTANT = 60;
/** The camera moves this far (m) before plants are chosen again. */
const LOD_STEP = 2;
/** Moved this far (m) since a chunk was last chosen, or first seen: choose it at once (a teleport, a new zone). */
const LOD_JUMP = 12;

/** A plant pushed aside, or in the wind, stays within this (m) of where it was planted, and a little more for each metre up. */
const SWAY_ROOM = 1.5, SWAY_ROOM_UP = 0.05;
/** A tree is measured in slices this tall (m): a crown that hangs over the camera is not in view because its trunk's box would be. */
const SLICE = 6;
const tri = new THREE.Box3();
const corner = new THREE.Vector3();

/** The space a plant takes up, as a stack of boxes. */
function plantBoxes(shapes: THREE.BufferGeometry[]) {
  const whole = new THREE.Box3();
  for (const g of shapes) {
    g.computeBoundingBox();
    whole.union(g.boundingBox!);
  }
  const base = whole.min.y, n = Math.max(1, Math.floor((whole.max.y - base) / SLICE));
  if (n === 1) return [whole.expandByScalar(SWAY_ROOM)];
  const boxes = Array.from({ length: n }, () => new THREE.Box3());
  const slice = (y: number) => Math.min(n - 1, Math.floor((y - base) / SLICE));
  for (const g of shapes) {
    const pos = g.getAttribute("position"), idx = g.index!;
    for (let i = 0; i < idx.count; i += 3) {
      tri.makeEmpty();
      for (let k = 0; k < 3; k++) tri.expandByPoint(corner.fromBufferAttribute(pos, idx.getX(i + k)));
      for (let k = slice(tri.min.y); k <= slice(tri.max.y); k++) boxes[k].union(tri);
    }
  }
  // a triangle that crosses slices is in each of them, so each can stop at its own floor and ceiling
  boxes.forEach((b, k) => {
    b.min.y = Math.max(b.min.y, base + k * SLICE);
    if (k < n - 1) b.max.y = Math.min(b.max.y, base + (k + 1) * SLICE);
  });
  return boxes.filter((b) => !b.isEmpty()).map((b) => {
    const more = SWAY_ROOM_UP * (b.max.y - base);
    return b.expandByScalar(SWAY_ROOM).expandByVector(corner.set(more, 0, more));
  });
}

/**
 * Low's woodland: one mesh per chunk that holds every plant's near and far shape, and an index listing the one shape
 * each plant shows now. Detail follows the distance to the plant instead of to its 64 m chunk, for the same one call.
 */
class PlantLod {
  readonly geo = new THREE.BufferGeometry();
  private readonly plants: { x: number; z: number; reach: number; boxes: THREE.Box3[]; runs: ([number, number] | null)[] }[] = [];
  /** every shape's triangles, back to back; the drawn index copies runs out of it */
  private readonly source: Uint16Array | Uint32Array;
  private readonly shown: Uint8Array; // 0 nothing, 1 near, 2 far, 3 distant
  private readonly index: THREE.BufferAttribute;

  constructor(planted: Planted[]) {
    const shapes = new Map<THREE.BufferGeometry, [number, number]>();
    const list: THREE.BufferGeometry[] = [];
    let at = 0;
    const run = (g: THREE.BufferGeometry) => {
      let r = shapes.get(g);
      if (!r) {
        shapes.set(g, (r = [at, g.index!.count]));
        list.push(g);
        at += g.index!.count;
      }
      return r;
    };
    let most = 0;
    for (const p of planted) {
      const near = run(p.near);
      const far = p.far === null ? null : p.far ? run(p.far) : near;
      const runs = [null, near, far, p.distant ? run(p.distant) : far];
      const boxes = plantBoxes([p.near, p.far, p.distant].filter((g) => !!g));
      this.plants.push({ x: p.x, z: p.z, reach: p.reach, boxes, runs });
      most += Math.max(...runs.map((r) => r?.[1] ?? 0));
    }
    const all = merge(list);
    for (const [name, attribute] of Object.entries(all.attributes)) this.geo.setAttribute(name, attribute);
    const Index = all.getAttribute("position").count > 65535 ? Uint32Array : Uint16Array;
    this.source = new Index(all.index!.array);
    this.index = new THREE.BufferAttribute(new Index(most), 1).setUsage(THREE.DynamicDrawUsage);
    this.geo.setIndex(this.index);
    this.geo.computeBoundingSphere();
    this.geo.setDrawRange(0, 0);
    this.shown = new Uint8Array(this.plants.length);
  }

  /** Whether any plant it shows now is in view. */
  inView(view: THREE.Frustum) {
    return this.plants.some((p, i) => this.shown[i] > 0 && p.boxes.some((b) => view.intersectsBox(b)));
  }

  /** Choose every plant's shape for a camera at (px, pz). Returns whether there is anything to draw. */
  select(px: number, pz: number, near: number, reach: number) {
    let changed = false;
    this.plants.forEach((p, i) => {
      const d = Math.hypot(p.x - px, p.z - pz), was = this.shown[i];
      const hold = (shape: number) => (was && was <= shape ? LOD_HOLD : 0);
      let now = d < near + hold(1) ? 1 : d < LOD_DISTANT + hold(2) ? 2 : 3;
      if (!p.runs[now] || d > Math.min(p.reach, reach) + hold(3)) now = 0;
      if (now !== was) {
        this.shown[i] = now;
        changed = true;
      }
    });
    if (changed) {
      let n = 0;
      this.plants.forEach((p, i) => {
        const r = p.runs[this.shown[i]];
        if (!r) return;
        this.index.array.set(this.source.subarray(r[0], r[0] + r[1]), n);
        n += r[1];
      });
      this.index.clearUpdateRanges();
      this.index.addUpdateRange(0, n);
      this.index.needsUpdate = true;
      this.geo.setDrawRange(0, n);
    }
    return this.geo.drawRange.count > 0;
  }
}

const seen = new THREE.Matrix4();
const view = new THREE.Frustum();
/** round a fern's root, with room for its fronds in a gust */
const fernBall = new THREE.Sphere(new THREE.Vector3(), 2.6);

/**
 * Holds Low's chunks. One sphere round 64 m of wood crosses the view when none of its plants do, even with all of them
 * behind the camera, so each chunk in range is asked plant by plant before it is drawn. The renderer updates a THREE.LOD
 * with its camera before it looks at the children.
 */
class WoodView extends THREE.LOD {
  private readonly chunks: readonly WoodChunk[];
  constructor(chunks: readonly WoodChunk[]) {
    super();
    this.name = "wood-view";
    this.chunks = chunks;
  }
  override update(camera: THREE.Camera) {
    const all = !lowTier(); // built on Low, then switched up: a tree out of view still casts its shadow
    view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    for (const c of this.chunks) if (c.lod) c.mesh.visible = c.on && (all || c.lod.inView(view));
  }
}

/** One chunk of a ChunkBatch; the last four say where, and for what distances, its plants were last chosen. */
type WoodChunk = { mesh: THREE.Mesh; lod?: PlantLod; cx: number; cz: number; drawn: boolean; /** in range, with something to show */ on: boolean; px: number; pz: number; near: number; lim: number };

/** Pieces merge only when they carry the same data: beside a plant that sways, a stone is told to stand still. */
function evenSway(geos: (THREE.BufferGeometry | null | undefined)[]) {
  if (!geos.some((g) => g?.hasAttribute("aSway"))) return;
  for (const g of geos) if (g && !g.hasAttribute("aSway")) g.setAttribute("aSway", new THREE.BufferAttribute(new Float32Array(g.getAttribute("position").count), 1));
}

/**
 * Static scatter baked into one mesh per chunk per material. All tree species share one
 * atlas material, so a chunk of forest is a single draw call.
 */
export class ChunkBatch implements Cullable {
  private buckets = new Map<string, { cx: number; cz: number; mat: THREE.Material; shadow: boolean; geos: THREE.BufferGeometry[]; planted: Planted[]; key: string }>();
  /** budget category of every mesh this batch builds (engine/tag.ts) */
  cat: Cat = "foliage";
  private meshes: WoodChunk[] = [];
  /** PERF-04: plants farther than this (m) show their `far` geometry. Far shapes are only built on Low, so Medium and High never switch. */
  public lodNear = LOD_NEAR_LOW;
  private chunk: number;
  public maxDist: number;
  constructor(chunk = 64, maxDist = 180) {
    this.chunk = chunk;
    this.maxDist = maxDist;
  }
  add(key: string, mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, sc = 1, sy = sc, shadow = false, sway?: { from: number; scale: number }, far?: THREE.BufferGeometry | null, reach = Infinity) {
    const cx = Math.floor(x / this.chunk);
    const cz = Math.floor(z / this.chunk);
    const k = cx + "," + cz + "," + key;
    let b = this.buckets.get(k);
    if (!b) {
      b = { cx: (cx + 0.5) * this.chunk, cz: (cz + 0.5) * this.chunk, mat, shadow, geos: [], planted: [], key };
      this.buckets.set(k, b);
    }
    // trees (sway starts well off the ground) vary in height too; their girth, and so their collision, does not
    if (sway && sway.from >= 2) sy *= treeHeight(x, z);
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s.set(sc, sy, sc));
    const stem = geo.userData.sway as typeof sway; // a plant among the stones still bends
    sway = stem ?? sway;
    const bake = (src: THREE.BufferGeometry) => {
      const g = src.clone();
      if (sway) {
        const pos = g.getAttribute("position");
        const a = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) a[i] = Math.max(0, pos.getY(i) - sway.from) / sway.scale;
        g.setAttribute("aSway", new THREE.BufferAttribute(a, 1));
        if (!stem) toneLeaves(g, x, z);
      }
      g.applyMatrix4(m4);
      return prep(g);
    };
    if (lowTier()) b.planted.push({ x, z, near: bake(geo), far: far ? bake(far) : far, distant: far?.userData.distant && bake(far.userData.distant), reach });
    else b.geos.push(bake(geo));
  }
  build(parent: THREE.Object3D) {
    if ([...this.buckets.values()].some((b) => b.planted.length)) {
      const wood = new WoodView(this.meshes);
      parent.add(wood);
      parent = wood;
    }
    for (const b of this.buckets.values()) {
      evenSway([...b.geos, ...b.planted.flatMap((p) => [p.near, p.far, p.distant])]);
      const lod = b.planted.length ? new PlantLod(b.planted) : undefined;
      const g = lod?.geo ?? mergeGeometries(b.geos, false);
      if (!g) continue;
      if (!lod) g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, b.mat);
      mesh.castShadow = b.shadow;
      mesh.receiveShadow = true;
      mesh.name = b.key;
      tag(mesh, this.cat);
      parent.add(mesh);
      this.meshes.push({ mesh, lod, cx: b.cx, cz: b.cz, px: Infinity, pz: Infinity, near: 0, lim: 0, drawn: true, on: true });
    }
    this.buckets.clear();
  }
  cull(px: number, pz: number, dist = this.maxDist) {
    const lim = dist + this.chunk * 0.75;
    // a world built on Low and then switched up shows every plant in full
    const near = lowTier() ? this.lodNear : Infinity;
    // the game culls four times a second: walking refreshes the two chunks left longest each time, not the whole wood at once
    const stale: { m: WoodChunk; d: number }[] = [];
    const choose = (m: WoodChunk) => {
      m.drawn = m.lod!.select(px, pz, near, lim);
      m.px = px;
      m.pz = pz;
      m.near = near;
      m.lim = lim;
    };
    const ranged = (m: WoodChunk) => Math.hypot(m.cx - px, m.cz - pz) < lim;
    for (const m of this.meshes) {
      if (!m.lod || !ranged(m)) continue;
      const d = Math.hypot(m.px - px, m.pz - pz);
      if (near !== m.near || lim !== m.lim || d > LOD_JUMP) choose(m);
      else if (d > LOD_STEP) stale.push({ m, d });
    }
    stale.sort((a, b) => b.d - a.d);
    for (const s of stale.slice(0, 2)) choose(s.m);
    for (const m of this.meshes) m.mesh.visible = m.on = ranged(m) && m.drawn;
  }
}

// ---------------------------------------------------------------- trees

export type TreeKind = "oak" | "beech" | "pine" | "giant" | "young";
export type TreeGeo = { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry; whole: THREE.BufferGeometry; /** PERF-04: same tree with half the leaf cards at 1.4x size, for Low-tier far chunks */ far: THREE.BufferGeometry; height: number; radius: number };

function limb(r0: number, r1: number, len: number, segs = 6, rings = 2) {
  const g = new THREE.CylinderGeometry(r1, r0, len, segs, rings, true);
  g.translate(0, len / 2, 0);
  return g;
}

/** Leaf cards around a set of cluster centres. Normals point out of the crown so it shades like a volume. */
export const ATLAS: Record<string, [number, number]> = { oak: [0, 0], beech: [0.5, 0], pine: [0, 0.5], bush: [0.5, 0.5] };

function crown(r: Rand, clusters: { x: number; y: number; z: number; rad: number }[], cards: number, size: number, centre: THREE.Vector3, hue: THREE.Color, quad: [number, number] = [0, 0], atlas = false) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const n = new THREE.Vector3();
  const corner = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  for (const cl of clusters) {
    minY = Math.min(minY, cl.y - cl.rad);
    maxY = Math.max(maxY, cl.y + cl.rad);
  }
  for (const cl of clusters) {
    for (let k = 0; k < cards; k++) {
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const rr = Math.cbrt(r()) * cl.rad * 0.8;
      const px = cl.x + Math.sqrt(1 - u * u) * Math.cos(th) * rr;
      const py = cl.y + u * rr * 0.8;
      const pz = cl.z + Math.sqrt(1 - u * u) * Math.sin(th) * rr;
      a.set(r() * 2 - 1, (r() * 2 - 1) * 0.6, r() * 2 - 1).normalize();
      b.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).cross(a).normalize();
      const sz = size * (0.75 + r() * 0.5);
      const base = pos.length / 3;
      const shade = 0.74 + 0.3 * ((py - minY) / (maxY - minY || 1));
      c.copy(hue).multiplyScalar(shade * (0.88 + r() * 0.24));
      for (let m = 0; m < 4; m++) {
        const sx = m === 0 || m === 3 ? -1 : 1;
        const sy = m < 2 ? -1 : 1;
        corner.set(px, py, pz).addScaledVector(a, sx * sz * 0.5).addScaledVector(b, sy * sz * 0.5);
        pos.push(corner.x, corner.y, corner.z);
        n.copy(corner).sub(centre).normalize();
        n.y += 0.35;
        n.normalize();
        nor.push(n.x, n.y, n.z);
        if (atlas) uv.push(quad[0] + (sx < 0 ? 0.035 : 0.465), quad[1] + (sy < 0 ? 0.035 : 0.465));
        else uv.push(sx < 0 ? 0 : 1, sy < 0 ? 0 : 1);
        col.push(c.r, c.g, c.b);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Medium and above: a tree from the grown families (look/trees.ts). `trunk` is a dead one of the same height and girth. */
function grownTree(kind: TreeKind, seed: number, height: number, radius: number): TreeGeo {
  const kin = kinOf(kind), whole = stand(kin, undefined, kind === "pine"), far = kin[0][1].clone();
  far.userData = { distant: kin[0][2] };
  return { trunk: stand(snagsOf(seed, height, radius)), leaves: new THREE.BufferGeometry(), whole, far, height, radius };
}

export function treeGeo(kind: TreeKind, seed: number): TreeGeo {
  const r = rng(seed * 977 + kind.length * 13);
  const bark = kind === "beech" ? new THREE.Color(0xd8d0c0) : new THREE.Color(0x8a7a66);
  const parts: THREE.BufferGeometry[] = [];
  /** PERF-06: the far LOD's own wood: the same trunk and boughs with fewer sides and no roots (none of it takes a number from `r`) */
  const farParts: THREE.BufferGeometry[] = [];
  const clusters: { x: number; y: number; z: number; rad: number }[] = [];
  let H = 12;
  let R = 0.5;
  if (kind === "pine") {
    H = range(14, 20);
    R = range(0.3, 0.45);
  } else if (kind === "giant") {
    H = range(30, 36);
    R = range(2.6, 3.4);
  } else if (kind === "beech") {
    H = range(10, 14);
    R = range(0.22, 0.32);
  } else if (kind === "young") {
    H = range(6, 8);
    R = range(0.14, 0.2);
  } else {
    H = range(13, 19);
    R = range(0.55, 0.9);
  }
  function range(lo: number, hi: number) {
    return lo + (hi - lo) * r();
  }
  if (!lowTier() && !(kind === "young" && seed === 47)) return grownTree(kind, seed, H, R);
  const trunkTop = kind === "pine" ? H * 0.95 : H * (kind === "giant" ? 0.55 : 0.6);
  const lean = (r() - 0.5) * 0.08;
  const trunk = limb(R, R * (kind === "pine" ? 0.15 : 0.55), trunkTop, kind === "giant" ? 12 : 7);
  place(trunk, 0, 0, 0, lean, 0, lean);
  parts.push(aoTint(trunk, bark, 0, trunkTop, 0.5));
  const farTrunk = limb(R, R * (kind === "pine" ? 0.15 : 0.55), trunkTop, kind === "giant" ? 6 : 4, 1);
  place(farTrunk, 0, 0, 0, lean, 0, lean);
  farParts.push(aoTint(farTrunk, bark, 0, trunkTop, 0.5));
  if (kind !== "young" && kind !== "pine") {
    const roots = kind === "giant" ? 7 : 4;
    for (let i = 0; i < roots; i++) {
      const ang = (i / roots) * Math.PI * 2 + r();
      const len = R * (kind === "giant" ? 3.4 : 2.4);
      const g = new THREE.ConeGeometry(R * 0.55, len, 5, 1, true);
      g.rotateZ(Math.PI / 2);
      g.translate(-len / 2 + R * 0.3, R * 0.25, 0);
      g.rotateZ(0.35); // the tip goes into the ground
      g.rotateY(ang);
      parts.push(aoTint(g, bark, 0, R * 2, 0.45));
    }
  }
  const top = new THREE.Vector3(0, trunkTop, 0);
  if (kind === "pine") {
    const tiers = 7;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const y = H * 0.3 + f * H * 0.68;
      const rad = (1 - f) * 3.2 + 0.6;
      const around = 5;
      for (let k = 0; k < around; k++) {
        const ang = (k / around) * Math.PI * 2 + t * 0.6;
        clusters.push({ x: Math.cos(ang) * rad * 0.55, y: y - rad * 0.25, z: Math.sin(ang) * rad * 0.55, rad: rad * 0.55 });
      }
    }
  } else {
    const n = kind === "giant" ? 12 : kind === "young" ? 3 : kind === "beech" ? 5 : 7;
    const spread = kind === "giant" ? 10 : kind === "young" ? 1.6 : kind === "beech" ? 2.8 : 4.2;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + r() * 0.7;
      const d = spread * (0.45 + r() * 0.6);
      const cx = Math.cos(ang) * d;
      const cz = Math.sin(ang) * d;
      const cy = trunkTop + (H - trunkTop) * (0.25 + r() * 0.55);
      const rad = spread * (0.5 + r() * 0.3) + (kind === "giant" ? 2 : 0.6);
      clusters.push({ x: cx, y: cy, z: cz, rad });
      if (kind !== "young") {
        const len = Math.hypot(cx, cy - trunkTop * 0.8, cz);
        const br = limb(R * 0.42, R * 0.12, len, 5);
        const dir = new THREE.Vector3(cx, cy - trunkTop * 0.8, cz).normalize();
        const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        br.applyQuaternion(turn);
        br.translate(0, trunkTop * 0.8, 0);
        parts.push(aoTint(br, bark, trunkTop * 0.6, H, 0.7));
        const fb = limb(R * 0.42, R * 0.12, len, 3, 1);
        fb.applyQuaternion(turn);
        fb.translate(0, trunkTop * 0.8, 0);
        farParts.push(aoTint(fb, bark, trunkTop * 0.6, H, 0.7));
      }
    }
    clusters.push({ x: 0, y: H * 0.86, z: 0, rad: spread * 0.8 + 0.5 });
  }
  const hue =
    kind === "pine" ? new THREE.Color(0xa8b8a0) : kind === "beech" ? new THREE.Color(0xf0f0d0) : kind === "giant" ? new THREE.Color(0xe0e8c8) : new THREE.Color(0xffffff);
  const cardSize = kind === "giant" ? 6.5 : kind === "pine" ? 3.0 : kind === "young" ? 2.0 : 3.6;
  const cards = kind === "giant" ? 18 : kind === "pine" ? 4 : kind === "young" ? 7 : 11;
  const quad = ATLAS[kind === "giant" || kind === "young" ? "oak" : kind];
  // PERF-06: on Low the near crown has about 0.7x the cards, each larger so the leaf cover is about the same
  // (pines 3 of 4 at 1.15x, the rest 0.7x at 1.2x); `r` is not used after it
  const nearCards = !lowTier() ? cards : kind === "pine" ? 3 : Math.ceil(cards * 0.7);
  const nearSize = !lowTier() ? cardSize : cardSize * (kind === "pine" ? 1.15 : 1.2);
  const leaves = crown(r, clusters, nearCards, nearSize, top.setY((trunkTop + H) / 2), hue, quad, true);
  const trunkGeo = merge(parts);
  const tuv = trunkGeo.getAttribute("uv");
  for (let i = 0; i < tuv.count; i++) tuv.setXY(i, 0.012, 0.012);
  const whole = merge([trunkGeo, leaves]);
  // PERF-04: far LOD. A second crown from its own generator (so `leaves` above is unchanged): half the cards, 1.4x the size.
  const farLeaves = crown(rng(seed * 331 + kind.length * 7), clusters, Math.max(2, Math.ceil(cards / 2)), cardSize * 1.4, top, hue, quad, true);
  const farTrunkGeo = merge(farParts);
  const ftuv = farTrunkGeo.getAttribute("uv");
  for (let i = 0; i < ftuv.count; i++) ftuv.setXY(i, 0.012, 0.012);
  const far = merge([farTrunkGeo, farLeaves]);
  // the furthest shape: the bare trunk and a quarter of the cards, larger again (PlantLod picks it)
  const pole = farParts[0].clone();
  const puv = pole.getAttribute("uv");
  for (let i = 0; i < puv.count; i++) puv.setXY(i, 0.012, 0.012);
  far.userData.distant = merge([pole, crown(rng(seed * 571 + kind.length * 3), clusters, Math.max(1, Math.round(cards / 4)), cardSize * 1.9, top, hue, quad, true)]);
  return { trunk: trunkGeo, leaves, whole, far, height: H, radius: R };
}

export function bushGeo(seed: number, size = 1, atlas = false, cards = 9, grow = 1) {
  const r = rng(seed * 31 + 5);
  const clusters = [];
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) clusters.push({ x: (r() - 0.5) * 1.6 * size, y: (0.6 + r() * 0.5) * size, z: (r() - 0.5) * 1.6 * size, rad: (0.8 + r() * 0.4) * size });
  return crown(r, clusters, cards, 1.4 * size * grow, new THREE.Vector3(0, 0, 0), new THREE.Color(0xffffff), ATLAS.bush, atlas);
}

/** Wind for the stems among baked stones and stumps: `windyBaked`'s own lean at the same strength, less for a plant picked small, and nothing for the rest. */
export function windyStems<T extends THREE.Material>(mat: T, strength: number): T {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uWind = shared.wind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime; uniform float uWind; attribute float aSway;\n" + WIND_GLSL + GUST_GLSL)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        if (aSway > 0.0) {
          vec2 at = (modelMatrix * vec4(position, 1.0)).xz;
          transformed += vLocal(mat3(modelMatrix), VWIND * (${strength.toFixed(3)} * aSway * length(modelMatrix[1].xyz) * vLean(at, uTime, vFront(at, uTime), uWind)));
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|stems`;
  return mat;
}

/**
 * Wind for the small things of a batched mesh. `aFlex` is 0 on what stands still, a vertex's height on new growth, and
 * below 0 on a cloth's loose end. They read the same fronts as the trees at the same spot, so a gust takes them together.
 */
export function windyBatch<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uWind = shared.wind;
    shader.uniforms.uBrush = brush.at;
    shader.uniforms.uStir = brush.stir;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime; uniform float uWind; attribute float aFlex;\n" + WIND_GLSL + GUST_GLSL + BRUSH_GLSL)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_BATCHING
        if (aFlex != 0.0) {
          mat4 bm = modelMatrix * batchingMatrix;
          mat3 wm = mat3(bm);
          vec3 at = (bm * vec4(position, 1.0)).xyz;
          float front = vFront(bm[3].xz, uTime);
          if (aFlex > 0.0) {
            float tall = length(wm[1]), stem = max(0.02, aFlex * tall);
            float bend = 0.034 * aFlex * stem * uWind * (0.4 + 13.0 * front + (0.3 + 1.4 * front) * sin(uTime * 1.9 + bm[3].x * 0.31 + bm[3].z * 0.23) + (0.15 + 1.3 * front) * sin(uTime * 6.3 + at.x * 2.1 + at.z * 1.7));
            bend /= length(vec2(1.0, bend / (stem * 0.6)));
            transformed += vLocal(wm, VWIND * bend);
            transformed.y -= 0.5 * bend * bend / stem / max(1e-4, tall);
            #ifdef USE_COLOR
              vColor.rgb *= mix(vec3(1.0), vTurn(front, uWind), min(1.0, aFlex * 1.4));
            #endif
            vec3 give = vBrush(at, stem, uTime);
            transformed += vLocal(wm, give.xz);
            transformed.y += give.y / max(1e-4, tall);
          } else {
            vec3 out0 = normalize(vec3(position.x, 0.0, position.z));
            float lee = 0.3 + 0.7 * max(0.0, dot(normalize((wm * out0).xz + 1e-4), VWIND));
            float blow = -aFlex * min(uWind, 1.8) * lee * (0.03 + 0.42 * front) * (0.7 + 0.3 * sin(uTime * 8.0 + at.y * 9.0 + at.x * 3.0));
            transformed += out0 * blow;
            transformed.y += 0.55 * blow;
          }
        }
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => "windyBatch";
  return mat;
}

/** Ground clutter that Low draws in the same call as the trees: it samples the leaf atlas' plain patch, as their wood does. */
export function onLeafAtlas(geo: THREE.BufferGeometry) {
  const g = prep(geo.clone()), uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.012, 0.012);
  return g;
}

/** Six fern fronds that rise from the crown and arch over, no two alike. */
export function fernGeo() {
  const parts: THREE.BufferGeometry[] = [];
  const young = new THREE.Color(1.5, 1.34, 0.82), old = new THREE.Color(1.12, 1.2, 0.98);
  for (let i = 0; i < 6; i++) {
    const g = new THREE.PlaneGeometry(0.44, 1, 1, 3);
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), c = new Float32Array(p.count * 3);
    const long = [1, 0.8, 0.94, 0.74, 1.04, 0.84][i], high = [1, 1.22, 0.9, 1.3, 0.96, 1.12][i], leaf = i % 2 ? young : old;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) + 0.5, side = p.getX(k);
      p.setXYZ(k, side, (1.62 * t - 1.2 * t * t) * high - Math.abs(side) * 0.2 * t, (0.04 + 0.5 * t + 0.34 * t * t) * long);
      n.setXYZ(k, side * 0.6, 0.86, 0.1 + 0.4 * t);
      const lit = 0.42 + 0.58 * Math.min(1, t * 1.6);
      c.set([leaf.r * lit, leaf.g * lit, leaf.b * lit], k * 3);
    }
    n.needsUpdate = true;
    g.normalizeNormals();
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.rotateY((i / 6) * Math.PI * 2 + (i % 2) * 0.22);
    parts.push(g);
  }
  const g = merge(parts);
  g.userData.gather = true;
  return g;
}

/** A clump of grass blades: plain triangles, coloured base-to-tip, normals up so they light like the ground. */
export function grassGeo(seed: number, blades = 7, height = 0.55, spread = 0.5) {
  const r = rng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  // roots match the turf so tufts grow out of the ground instead of sitting on it
  const base = new THREE.Color(0x5f7a3c);
  const mid = new THREE.Color(0x86a04c);
  const tip = new THREE.Color(0xb9c96a);
  const tipB = new THREE.Color(0x93b055);
  const tc = new THREE.Color();
  const mc = new THREE.Color();
  const n = Math.round(blades * 1.5);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * spread;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const w = 0.028 + r() * 0.026;
    const h = height * (0.5 + r() * 0.75);
    const lean = (r() - 0.5) * 0.5 * h;
    const fa = r() * Math.PI * 2;
    const ox = Math.cos(fa) * w;
    const oz = Math.sin(fa) * w;
    const lx = Math.cos(a) * lean;
    const lz = Math.sin(a) * lean;
    // a bent blade: wide foot, narrower waist, drooping tip
    const P0 = [x - ox, 0, z - oz], P1 = [x + ox, 0, z + oz];
    const P2 = [x - ox * 0.6 + lx * 0.35, h * 0.55, z - oz * 0.6 + lz * 0.35], P3 = [x + ox * 0.6 + lx * 0.35, h * 0.55, z + oz * 0.6 + lz * 0.35];
    const P4 = [x + lx, h, z + lz];
    tc.copy(tip).lerp(tipB, r());
    mc.copy(mid).lerp(tc, 0.25);
    const B = [base.r, base.g, base.b], Mi = [mc.r, mc.g, mc.b], T = [tc.r, tc.g, tc.b];
    const tri = (a1: number[], c1: number[], a2: number[], c2: number[], a3: number[], c3: number[]) => {
      // both windings, so neither face is ever shaded as a back face
      pos.push(...a1, ...a2, ...a3, ...a1, ...a3, ...a2);
      col.push(...c1, ...c2, ...c3, ...c1, ...c3, ...c2);
    };
    tri(P0, B, P1, B, P3, Mi);
    tri(P0, B, P3, Mi, P2, Mi);
    tri(P2, Mi, P3, Mi, P4, T);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < nor.length; i += 3) nor[i + 1] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.userData.grassBlades = n;
  return prep(g);
}

export function wheatGeo() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(1.4, 1.25);
    g.translate(0, 0.62, 0);
    g.rotateY((i / 3) * Math.PI);
    const n = g.getAttribute("normal");
    for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0);
    parts.push(aoTint(g, 0xffffff, 0, 1.2, 0.55));
  }
  return merge(parts);
}

/** A lumpy rock: displaced icosphere, mossy on top. */
export function rockGeo(seed: number, mossy = true, tone = 0x8a847a, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute("position");
  const ox = seed * 3.7;
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    const n = fbm(v.x * 1.3 + ox, v.z * 1.3 + v.y * 0.9, 3);
    const k = 0.72 + n * 0.55 + noise2(v.x * 4 + ox, v.y * 4) * 0.08;
    v.multiplyScalar(k);
    if (v.y < -0.2) v.y = -0.2 - (v.y + 0.2) * 0.25;
    p.setXYZ(i, v.x, v.y * 0.72, v.z);
  }
  g.computeVertexNormals();
  const stone = new THREE.Color(tone);
  const moss = new THREE.Color(0x5e6b45);
  const out = new THREE.Color();
  tint(g, (x, y, z, _nx, ny) => {
    out.copy(stone).multiplyScalar(0.75 + noise2(x * 3 + ox, z * 3) * 0.35);
    if (mossy) out.lerp(moss, Math.max(0, ny - 0.45) * 1.5 * (0.6 + noise2(x * 2, z * 2 + ox) * 0.6));
    out.multiplyScalar(0.7 + 0.3 * Math.min(1, (y + 0.3) * 1.6));
    return out;
  });
  return prep(g);
}

export function logGeo(len: number, rad: number) {
  const g = new THREE.CylinderGeometry(rad, rad * 1.1, len, 9, 1, false);
  g.rotateZ(Math.PI / 2);
  const bark = new THREE.Color(0x5b4a38);
  const moss = new THREE.Color(0x58663e);
  const out = new THREE.Color();
  tint(g, (x, _y, z, _nx, ny) => out.copy(bark).lerp(moss, Math.max(0, ny) * (0.5 + noise2(x, z) * 0.6)));
  return prep(g);
}

export function stumpGeo(rad: number, h: number) {
  const g = new THREE.CylinderGeometry(rad * 0.85, rad * 1.2, h, 9, 2);
  const pp = g.getAttribute("position");
  for (let i = 0; i < pp.count; i++) if (pp.getY(i) > h * 0.49) pp.setY(i, pp.getY(i) + Math.sin(pp.getX(i) * 9 + pp.getZ(i) * 7) * 0.06);
  g.computeVertexNormals();
  g.translate(0, h / 2, 0);
  const bark = new THREE.Color(0x5b4a38);
  const ring = new THREE.Color(0xa88c66);
  const out = new THREE.Color();
  tint(g, (_x, y, _z, _nx, ny) => (ny > 0.9 && y > h * 0.9 ? out.copy(ring) : out.copy(bark).multiplyScalar(0.7 + (y / h) * 0.3)));
  return prep(g);
}

/** An arching root from a tree base, as a tube along a curve. */
export function rootGeo(points: THREE.Vector3[], rad: number) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, 18, rad, 7, false);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 8) / 18;
    const k = 1 - t * 0.55;
    const c = curve.getPoint(Math.min(1, t));
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
  }
  g.computeVertexNormals();
  const bark = new THREE.Color(0x9a8468);
  const moss = new THREE.Color(0x7a8c52);
  const out = new THREE.Color();
  tint(g, (x, _y, z, _nx, ny) => out.copy(bark).lerp(moss, Math.max(0, ny - 0.3) * (0.4 + noise2(x * 0.5, z * 0.5) * 0.6)));
  return prep(g);
}

export function mushroomGeo(seed: number) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 0.5;
    const z = (r() - 0.5) * 0.5;
    const h = 0.1 + r() * 0.18;
    const stalk = new THREE.CylinderGeometry(0.025, 0.035, h, 5);
    stalk.translate(x, h / 2, z);
    parts.push(tint(stalk, 0xd8ccb4));
    const cap = new THREE.SphereGeometry(0.07 + r() * 0.06, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.scale(1, 0.6, 1);
    cap.translate(x, h, z);
    parts.push(tint(cap, r() < 0.5 ? 0xa57a44 : 0xc8a678));
  }
  return merge(parts);
}

export function flowerGeo(seed: number) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const cols = [0xe7dcc8, 0xd7a441, 0x9a9ac8, 0xcdbba6];
  const color = cols[Math.floor(r() * cols.length)];
  for (let i = 0; i < 5; i++) {
    const x = (r() - 0.5) * 0.6;
    const z = (r() - 0.5) * 0.6;
    const h = 0.18 + r() * 0.2;
    const stem = new THREE.CylinderGeometry(0.008, 0.008, h, 3);
    stem.translate(x, h / 2, z);
    parts.push(tint(stem, 0x4e5e34));
    const head = new THREE.IcosahedronGeometry(0.045, 0);
    head.translate(x, h, z);
    parts.push(tint(head, color));
  }
  const g = merge(parts);
  g.userData.sway = { from: 0, scale: 1.7 };
  return g;
}

// ---------------------------------------------------------------- instancing

export type Part = { geo: THREE.BufferGeometry; mat: THREE.Material; shadow?: boolean; receive?: boolean };

type GrassView = { frustum: THREE.Frustum; focalPixels: number };
const grassBounds = new THREE.Box3();
const grassBladeIndices = 18;

/**
 * Instances grouped into square chunks, one InstancedMesh per part per chunk, so the
 * renderer can cull chunks outside the view and we can drop distant chunks entirely.
 */
/**
 * Low: the plants round the viewer as one draw, whichever blocks they were sown in. Each has its own distance to show
 * at, all of them near and fewer further off, and grows in over the last few metres, so none appears at full size.
 * Those behind the camera are left out of the draw: `holder` is asked by the renderer before it looks at the mesh inside.
 */
export class Gathered {
  readonly mesh: THREE.InstancedMesh;
  readonly holder: THREE.LOD;
  private tones: Float32Array;
  /** the plants in range, grown to their distance, and which of them are in the draw now */
  private close = new Float32Array(0);
  private closeTones = new Float32Array(0);
  private closeN = 0;
  private drawn: number[] | null = null;
  private all: Float32Array;
  /** how far each shows, as a share of the distance asked for */
  private reach: Float32Array;
  private n: number;
  private x = Infinity;
  private z = Infinity;
  private dist = -1;
  constructor(part: Part, plants: THREE.Matrix4[]) {
    this.n = plants.length;
    this.all = new Float32Array(this.n * 16);
    plants.forEach((m, i) => m.toArray(this.all, i * 16));
    this.tones = new Float32Array(this.n * 3).fill(1);
    this.reach = Float32Array.from(plants, (m) => 0.45 + 0.55 * plantHash(m.elements[12], m.elements[14], 5));
    this.mesh = new THREE.InstancedMesh(part.geo, part.mat, this.n);
    this.holder = new THREE.LOD();
    this.holder.userData.gathered = this;
    this.holder.add(this.mesh);
    this.holder.update = (camera) => this.look(camera);
    this.fit();
    this.mesh.count = 0;
    this.mesh.receiveShadow = part.receive !== false;
    this.mesh.boundingSphere = new THREE.Sphere();
  }
  /** More of the same plant, sown along something the player follows: these all show the whole way out. */
  add(plants: THREE.Matrix4[], tones?: readonly Tint[]) {
    const n = this.n + plants.length, all = new Float32Array(n * 16), reach = new Float32Array(n).fill(1), tone = new Float32Array(n * 3).fill(1);
    all.set(this.all);
    reach.set(this.reach);
    tone.set(this.tones);
    plants.forEach((m, i) => m.toArray(all, (this.n + i) * 16));
    tones?.forEach((t, i) => tone.set(t, (this.n + i) * 3));
    this.all = all;
    this.reach = reach;
    this.tones = tone;
    this.n = n;
    this.fit();
    this.mesh.count = 0;
    this.dist = -1;
  }
  private fit() {
    this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 16), 16).setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.close = new Float32Array(this.n * 16);
    this.closeTones = new Float32Array(this.n * 3);
    this.closeN = 0;
  }
  /** Put these of the plants in range in the draw; with no list, all of them. */
  private show(which: number[] | null) {
    const k = which ? which.length : this.closeN, at = this.mesh.instanceMatrix, tone = this.mesh.instanceColor!;
    if (which) which.forEach((i, o) => {
      at.array.set(this.close.subarray(i * 16, i * 16 + 16), o * 16);
      tone.array.set(this.closeTones.subarray(i * 3, i * 3 + 3), o * 3);
    });
    else {
      at.array.set(this.close.subarray(0, k * 16));
      tone.array.set(this.closeTones.subarray(0, k * 3));
    }
    this.drawn = which;
    this.mesh.count = k;
    this.mesh.visible = k > 0;
    if (!k) return;
    for (const a of [at, tone]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, k * a.itemSize);
      a.needsUpdate = true;
    }
  }
  private look(camera: THREE.Camera) {
    if (this.dist <= 0 || !this.closeN) return;
    view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const on: number[] = [];
    for (let i = 0; i < this.closeN; i++) {
      fernBall.center.fromArray(this.close, i * 16 + 12);
      if (view.intersectsSphere(fernBall)) on.push(i);
    }
    if (!this.drawn || on.length !== this.drawn.length || on.some((i, o) => i !== this.drawn![o])) this.show(on);
  }
  cull(px: number, pz: number, dist: number) {
    if (dist <= 0) return void (this.holder.visible = this.mesh.visible = false);
    this.holder.visible = true;
    this.mesh.visible = this.mesh.count > 0;
    if (dist === this.dist && Math.hypot(px - this.x, pz - this.z) < 0.75) return;
    this.x = px; this.z = pz; this.dist = dist;
    const out = this.close, ball = this.mesh.boundingSphere!;
    let k = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < this.n; i++) {
      const o = i * 16, x = this.all[o + 12], z = this.all[o + 14], d = Math.hypot(x - px, z - pz);
      if (d >= dist) continue;
      const grown = Math.min(1, (dist * this.reach[i] - d) / 7);
      if (grown <= 0) continue;
      for (let c = 0; c < 16; c++) out[k * 16 + c] = this.all[o + c] * (c < 12 ? grown : 1);
      this.closeTones.set(this.tones.subarray(i * 3, i * 3 + 3), k * 3);
      lo = Math.min(lo, this.all[o + 13]); hi = Math.max(hi, this.all[o + 13]);
      k++;
    }
    this.closeN = k;
    this.show(null);
    if (!k) return;
    ball.center.set(px, (lo + hi) / 2, pz);
    ball.radius = Math.hypot(dist, (hi - lo) / 2) + 3;
  }
}

export class Scatter {
  private gathered: Gathered | null = null;
  private items = new Map<string, THREE.Matrix4[]>();
  private meshes: { mesh: THREE.InstancedMesh; cx: number; cz: number; full: number; blades: number; lod: number }[] = [];
  /** budget category of every mesh this scatter builds (engine/tag.ts) */
  cat: Cat = "foliage";
  private parts: Part[];
  private chunk: number;
  public maxDist: number;
  constructor(parts: Part[], chunk = 48, maxDist = 160) {
    this.parts = parts;
    this.chunk = chunk;
    this.maxDist = maxDist;
  }

  add(x: number, y: number, z: number, ry = 0, sc = 1, sy = sc, tiltX = 0, tiltZ = 0) {
    const key = Math.floor(x / this.chunk) + "," + Math.floor(z / this.chunk);
    let list = this.items.get(key);
    if (!list) {
      list = [];
      this.items.set(key, list);
    }
    const m = new THREE.Matrix4();
    m.compose(v.set(x, y, z), q.setFromEuler(e.set(tiltX, ry, tiltZ)), s.set(sc, sy, sc));
    list.push(m);
  }

  get count() {
    let n = 0;
    for (const l of this.items.values()) n += l.length;
    return n;
  }

  build(parent: THREE.Object3D) {
    if (lowTier() && this.count && this.parts.length === 1 && this.parts[0].geo.userData.gather) {
      this.gathered = new Gathered(this.parts[0], [...this.items.values()].flat());
      tag(this.gathered.mesh, this.cat);
      parent.add(this.gathered.holder);
      this.items.clear();
      return;
    }
    for (const [key, list] of this.items) {
      const [cx, cz] = key.split(",").map(Number);
      for (const part of this.parts) {
        const mesh = new THREE.InstancedMesh(part.geo, part.mat, list.length);
        list.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = !!part.shadow;
        mesh.receiveShadow = part.receive !== false;
        mesh.computeBoundingSphere();
        mesh.computeBoundingBox();
        tag(mesh, this.cat);
        parent.add(mesh);
        const blades = Number(part.geo.userData.grassBlades) || 0;
        const entry = { mesh, cx: (cx + 0.5) * this.chunk, cz: (cz + 0.5) * this.chunk, full: list.length, blades, lod: blades };
        if (blades) {
          let start = 0, count = Infinity;
          mesh.onBeforeRender = () => {
            ({ start, count } = part.geo.drawRange);
            if (entry.lod < blades) part.geo.setDrawRange(start, Math.min(count, entry.lod * grassBladeIndices));
          };
          mesh.onAfterRender = () => part.geo.setDrawRange(start, count);
        }
        this.meshes.push(entry);
      }
    }
    this.items.clear();
  }

  /** Hide chunks beyond the draw distance; thin instance counts with distance. A distance of 0 hides
   * everything: that is how Low gets its zero grass ring (Docs/perf/README.md §2) instead of drawing a
   * quarter of every tuft within 36 m. */
  cull(px: number, pz: number, dist = this.maxDist, grass?: GrassView) {
    this.gathered?.cull(px, pz, dist);
    if (dist <= 0) {
      for (const m of this.meshes) m.mesh.visible = false;
      return;
    }
    const lim = dist + this.chunk * 0.75;
    for (const m of this.meshes) {
      const d = Math.hypot(m.cx - px, m.cz - pz);
      m.mesh.count = d < dist * 0.5 ? m.full : Math.ceil(m.full / (d < dist * 0.8 ? 2 : 4));
      if (!grass || !m.blades || m.mesh.castShadow || !m.mesh.boundingBox) {
        m.mesh.visible = d < lim;
        m.lod = m.blades;
        continue;
      }
      m.mesh.updateWorldMatrix(true, false);
      grassBounds.copy(m.mesh.boundingBox).applyMatrix4(m.mesh.matrixWorld).expandByScalar(0.3);
      const dx = Math.max(grassBounds.min.x - px, px - grassBounds.max.x, 0);
      const dz = Math.max(grassBounds.min.z - pz, pz - grassBounds.max.z, 0);
      const near = Math.hypot(dx, dz);
      m.mesh.visible = near <= dist && grass.frustum.intersectsBox(grassBounds);
      // Thin whole blades, not tufts, as their narrow upper edges fall below a display pixel.
      const from = Math.max(25, grass.focalPixels * 0.04);
      const thinning = THREE.MathUtils.smoothstep(near, from, Math.max(from + 1, dist));
      m.lod = m.blades - Math.floor(m.blades * 0.45 * thinning);
    }
  }
}

/** Merge many placed geometries into one mesh per material key. */
export class Batch {
  /**
   * PERF-04: on Low, a key whose pieces add up to more than 40k triangles (a zone's whole rock-and-bone dressing,
   * its dead grass) is cut into 128 m cells, so the part behind the camera is frustum-culled instead of drawn.
   * Elsewhere, and for lighter keys, it stays one mesh.
   */
  static cells(geos: THREE.BufferGeometry[], cell = 128, heavy = 40000): THREE.BufferGeometry[][] {
    if (!lowTier()) return [geos];
    let tris = 0;
    for (const g of geos) tris += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    if (tris <= heavy) return [geos];
    const byCell = new Map<string, THREE.BufferGeometry[]>();
    const c = new THREE.Vector3();
    for (const g of geos) {
      if (!g.boundingBox) g.computeBoundingBox();
      g.boundingBox!.getCenter(c);
      const k = Math.floor(c.x / cell) + "," + Math.floor(c.z / cell);
      let list = byCell.get(k);
      if (!list) byCell.set(k, (list = []));
      list.push(g);
    }
    return [...byCell.values()];
  }
  private groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; shadow: boolean }>();
  add(key: string, mat: THREE.Material, geo: THREE.BufferGeometry, shadow = true) {
    let g = this.groups.get(key);
    if (!g) {
      g = { mat, geos: [], shadow };
      this.groups.set(key, g);
    }
    g.geos.push(prep(geo));
  }
  build(parent: THREE.Object3D) {
    const out: THREE.Mesh[] = [];
    for (const [key, g] of this.groups) {
      if (!g.geos.length) continue;
      for (const geos of Batch.cells(g.geos)) {
        const mesh = new THREE.Mesh(merge(geos), g.mat);
        mesh.castShadow = g.shadow;
        mesh.receiveShadow = true;
        mesh.name = key;
        tag(mesh, catOfKey(key));
        parent.add(mesh);
        out.push(mesh);
      }
    }
    this.groups.clear();
    return out;
  }
}

/**
 * Bake a group of meshes into one mesh with vertex colours: one draw call instead of hundreds. With `pbr`, each part's
 * roughness and metalness go into a vertex attribute too, for a material made with `vertexPbr` (engine/surface.ts).
 */
export function flatten(group: THREE.Object3D, mat: THREE.Material, pbr = false) {
  group.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  const shine: number[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    if (!g.getAttribute("color")) {
      const c = (m.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff);
      tint(g, c);
    }
    geos.push(prep(g));
    if (pbr) {
      const s = m.material as THREE.MeshStandardMaterial;
      for (let i = g.getAttribute("position").count; i > 0; i--) shine.push(s.roughness ?? 0.85, s.metalness ?? 0);
    }
  });
  const geo = merge(geos);
  if (pbr) geo.setAttribute("pbr", new THREE.Float32BufferAttribute(shine, 2));
  return new THREE.Mesh(geo, mat);
}

export const rand = { range, rng };

/** Shared by every water surface; the game sets these once a frame. */
export const WATER = {
  uWTime: { value: 0 },
  uWSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
  uWSunCol: { value: new THREE.Color(0xfff0d0) },
  uWZenith: { value: new THREE.Color(0x6f9fd0) },
};

/**
 * Water: two layers of ripples drifting across each other in world space, a fresnel mirror of
 * the sky (horizon colour low, zenith overhead), a sun glitter path, and a clear look straight
 * down. `flow` is the drift in metres a second; `bank` fades a ribbon out at its edges (uv.x).
 */
export function watery<T extends THREE.Material>(mat: T, o: { flow?: [number, number]; scale?: number; bank?: boolean; murk?: number } = {}): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const flow = o.flow ?? [0.05, 0.35];
  const uniforms = {
    uWFlow: { value: new THREE.Vector2(Number(flow[0].toFixed(3)), Number(flow[1].toFixed(3))) },
    uWScale: { value: Number((o.scale ?? 1).toFixed(3)) },
    uWMurk: { value: Number((o.murk ?? 0).toFixed(3)) },
  };
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, WATER);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec2 vWUv;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWUv = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWPos;
        varying vec2 vWUv;
        uniform float uWTime;
        uniform vec3 uWSun;
        uniform vec3 uWSunCol;
        uniform vec3 uWZenith;
        uniform vec2 uWFlow;
        uniform float uWScale;
        uniform float uWMurk;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `{
        vec2 wp = vWPos.xz * uWScale;
        vec2 fl = uWFlow * uWTime;
        #ifdef USE_NORMALMAP
          vec3 n1 = texture2D(normalMap, wp * 0.11 + fl * 0.11).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(normalMap, wp.yx * 0.047 - fl.yx * 0.03 + 0.37).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(normalMap, wp * 0.31 + fl * 0.4 + 0.11).xyz * 2.0 - 1.0;
          vec2 rip = n1.xy * 0.5 + n2.xy * 0.7 + n3.xy * 0.22;
        #else
          vec2 rip = vec2(sin(wp.x * 1.7 + fl.x * 4.0) + sin(wp.y * 2.3 + fl.y * 4.0), cos(wp.x * 2.1 - fl.y * 3.0)) * 0.2;
        #endif
        vec3 wN = normalize(vec3(rip.x * 0.32, 1.0, rip.y * 0.32));
        vec3 wV = normalize(cameraPosition - vWPos);
        float cosV = clamp(dot(wN, wV), 0.0, 1.0);
        float wf = 0.02 + 0.98 * pow(1.0 - cosV, 5.0); // Schlick, for water's index of 1.33
        vec3 wR = reflect(-wV, wN);
        #ifdef USE_FOG
          vec3 hor = fogColor;
        #else
          vec3 hor = uWZenith;
        #endif
        vec3 skyC = mix(hor * 0.92, uWZenith, pow(clamp(wR.y, 0.0, 1.0), 0.55));
        #ifdef USE_SHADOWMAP
          // banks, reeds and walls where last frame's picture shows them; the sky everywhere else
          vec4 wSsr = vkReflect(-vViewPosition, normalize((viewMatrix * vec4(wN, 0.0)).xyz), normalize(vViewPosition), 0.05);
          skyC = mix(skyC, wSsr.rgb, wSsr.a);
        #endif
        float sunUp = smoothstep(-0.05, 0.15, uWSun.y);
        float sd = max(dot(wR, normalize(uWSun)), 0.0);
        vec3 glit = uWSunCol * (pow(sd, 420.0) * 3.0 + pow(sd, 36.0) * 0.22) * sunUp;
        // looking down: the lit body colour, a little greener where the ripples face you
        vec3 body = outgoingLight * (0.75 + 0.5 * cosV) + diffuseColor.rgb * hor * 0.18;
        outgoingLight = mix(body, skyC, wf * (1.0 - uWMurk)) + glit;
        float al = mix(diffuseColor.a, 1.0, clamp(wf * 1.4 + dot(glit, vec3(0.3)), 0.0, 1.0));
        ${o.bank ? "float bk = smoothstep(0.0, 0.16, vWUv.x) * smoothstep(1.0, 0.84, vWUv.x); float edge = 1.0 - smoothstep(0.0, 0.3, bk); float lace = smoothstep(0.22, 0.62, rip.x + rip.y + 0.5 + 0.08 * sin(vWPos.x * 2.7 + vWPos.z * 1.9 + uWTime * 1.8)); float foam = edge * lace; outgoingLight = mix(outgoingLight, hor * 1.18 + vec3(0.12), foam * 0.5); al *= smoothstep(0.0, 0.42, bk);" : ""}
        diffuseColor.a = al;
      }
      #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ""}|water2|bank${o.bank ? 1 : 0}`;
  return mat;
}
