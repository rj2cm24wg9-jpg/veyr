import * as THREE from "three";
import { GROUND_SKY } from "../engine/ground.ts";
import { retierSurfaces } from "../engine/surface.ts";
import { decoderReady } from "../engine/ktx2.ts";

/**
 * What the game's buildings are made of on Medium and up: scanned stone, lime plaster, thatch, shakes, boards and hewn
 * timber (CC0, graded to the painted textures they stand in for), and the weather that has been at them. Damp climbs from
 * a wall's foot, soot and rain run down it, plaster falls away from the rubble behind, moss takes the wet stones.
 *
 * It changes shaders and textures only: no draw, no triangle. Low never sees any of it and downloads nothing; elsewhere
 * the painted canvas textures stand in until the scans arrive, and for good if they never do.
 */

export type Scan = "masonry" | "ashlar" | "thatch" | "shingle" | "boards" | "timber" | "plaster" | "flags";
type Kind = "plaster" | "stone" | "roof" | "wood" | "flat" | "metal";

export type Fabric = {
  kind: Kind;
  scan?: Scan;
  /** metres one unit of uv covers in the building kits */
  kit?: readonly [number, number];
  /** multiplies the scan, so that one download can serve a light and a dark stone */
  tone?: number;
  /** how much damp, moss and soot: 1 out of doors, less under a roof */
  age?: number;
};

/** metres each scan covers, and the size of its plaster-coat neighbour */
const SPAN: Record<Scan, number> = { masonry: 2.4, ashlar: 2.4, thatch: 1.6, shingle: 3.4, boards: 1.7, timber: 1, plaster: 2.6, flags: 2.4 };

type Pair = { color: THREE.Texture; relief: THREE.Texture };
type Live = { mat: THREE.MeshStandardMaterial; spec: Fabric; painted: THREE.Texture | null; tile: THREE.Vector2; under: { value: THREE.Texture | null }; underRelief: { value: THREE.Texture | null } };

const live: Live[] = [];
const loaded = new Map<string, Promise<Pair | null>>();
const ready = new Map<Scan, Pair>();
let level = 0;

/** The scanned relief to use instead of the one implied by the painted texture; null until it is here. */
export const scanRelief = (spec: Fabric) => (level && spec.scan ? (ready.get(spec.scan)?.relief ?? null) : null);

const dot = (rgba: number[], srgb: boolean) => {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.owner = "shared";
  t.needsUpdate = true;
  return t;
};
let blank: Pair | null = null;
/** stands in where there is no painted texture to fall back on (timber among the untextured pieces, metal) */
const nothing = () => (blank ??= { color: dot([187, 187, 187, 255], true), relief: dot([128, 128, 255, 214], false) });

const COMMON = /* glsl */ `
uniform vec2 uFabTile; uniform float uFabAge; uniform float uGrWet;
float fabRough = 0.0; float fabDent = 0.0; float fabHole = 0.0; float fabMetal = 1.0; float fabKind = 0.0;
#ifdef FAB_PLASTER
uniform sampler2D uFabUnder; uniform sampler2D uFabUnderRelief;
#endif`;

/** shared start: where on the wall this is. fM is metres on the piece itself (across, up from its foot), fW metres in the world */
const PLACE = /* glsl */ `
  vec3 fA = abs(pFn);
  float fWall = 1.0 - smoothstep(0.3, 0.65, fA.y), fUp = smoothstep(0.55, 0.9, pFn.y);
  vec2 fM = vMapUv * uFabTile;
  vec2 fW = fA.y > 0.65 ? vPaintW.xz : (fA.x > fA.z ? vPaintW.zy : vPaintW.xy);
  // turned off the axes, or its cells show as squares along every edge it draws
  vec2 fT = mat2(0.8, 0.6, -0.6, 0.8) * fW;
  float fBig = pNoise(fW * 0.37 + 7.0), fMid = pNoise(fT * 1.7 + 31.0), fFine = pNoise(fT * 8.3 + 3.0) * 0.6 + pNoise(fW * 23.0 + fT * 9.0) * 0.4;
  float fRun = fWall * smoothstep(0.26, 0.62, pNoise(vec2(fW.x * 5.5, fW.y * 0.45)) * (0.45 + 0.9 * pNoise(vec2(fW.x * 1.3 + 40.0, fW.y * 0.2))));
  vec3 fC = diffuseColor.rgb;`;

const BODY: Record<Kind, string> = {
  plaster: /* glsl */ `${PLACE}
  float foot = fWall * smoothstep(1.15, 0.0, fM.y + (fMid - 0.5) * 1.1 + (fBig - 0.5) * 0.7);
  fC *= mix(vec3(1.0), vec3(1.0, 0.9, 0.74), smoothstep(0.45, 0.85, fBig) * 0.7);
  fC *= mix(vec3(1.0), vec3(0.6, 0.54, 0.43), foot * 0.8);
  fC *= mix(vec3(1.0), vec3(0.72, 0.68, 0.6), fRun * 0.75);
  // where the coat has come away: rubble shows, the lip throws a line of shade
  float k = fBig * 0.42 + fMid * 0.38 + fFine * 0.2 + foot * 0.13;
  fabHole = fWall * smoothstep(0.665, 0.685, k);
  vec3 behind = texture2D(uFabUnder, vMapUv * uFabTile * 0.4167).rgb * vec3(0.6, 0.52, 0.42);
  fC *= 1.0 + 0.12 * smoothstep(0.6, 0.665, k) * (1.0 - fabHole);
  fC = mix(fC, behind * (1.0 - 0.6 * smoothstep(0.75, 0.68, k)), fabHole);
  fabDent = -0.035 * fabHole;
  fabRough = 0.04 * foot;`,
  stone: /* glsl */ `${PLACE}
  float foot = fWall * smoothstep(1.7, 0.1, fM.y + (fMid - 0.5) * 1.3 + (fBig - 0.5) * 1.2) * uFabAge;
  float lum = dot(fC, vec3(0.3, 0.55, 0.15));
  fC *= mix(vec3(1.08, 1.0, 0.88), vec3(0.8, 0.86, 0.94), smoothstep(0.2, 0.8, fBig));
  fC *= mix(vec3(1.0), vec3(0.52, 0.5, 0.45), foot * 0.75);
  fC *= mix(vec3(1.0), vec3(0.5, 0.48, 0.47), fRun * 0.6 * (0.35 + 0.65 * uFabAge));
  // moss starts in the joints, keeps off floors that are walked on, and is no brighter than its stone allows
  float round_ = 0.12, joint = 0.0;
  #ifdef USE_MAP
    round_ = dot(diffuse * texture2D(map, vMapUv, 5.0).rgb, vec3(0.3, 0.55, 0.15));
    joint = clamp(1.0 - dot(diffuse * sampledDiffuseColor.rgb, vec3(0.3, 0.55, 0.15)) / max(round_, 0.004), -0.5, 0.7);
  #endif
  float moss = smoothstep(0.64, 0.84, fMid * 0.48 + fFine * 0.27 + fBig * 0.2 + foot * 0.26 + fUp * 0.16 + joint * 0.24 - (1.0 - uFabAge) * 0.3) * uFabAge;
  fC = mix(fC, vec3(0.075, 0.09, 0.033) * (0.45 + fFine) * mix(0.22, 1.0, smoothstep(0.01, 0.16, round_)) + fC * 0.12, moss * 0.8);
  fC = mix(fC, vec3(lum) * vec3(1.35, 1.32, 1.15), smoothstep(0.8, 0.9, pNoise(fW * 3.3 + 90.0)) * 0.45 * uFabAge * (1.0 - moss));
  fabRough = 0.08 * moss;`,
  roof: /* glsl */ `${PLACE}
  float lum = dot(fC, vec3(0.3, 0.55, 0.15));
  // old straw and old oak both go silver, unevenly, and rot first where the water runs
  fC = mix(fC, vec3(lum) * vec3(1.06, 1.0, 0.92), 0.25 + 0.5 * fMid);
  fC *= 0.66 + 0.68 * fBig;
  float gully = smoothstep(0.55, 0.9, pNoise(vec2(fM.x * 2.4 + 5.0, fM.y * 0.35)));
  fC *= mix(vec3(1.0), vec3(0.55, 0.52, 0.5), gully * 0.7);
  float moss = smoothstep(0.56, 0.74, fBig * 0.45 + fMid * 0.35 + fFine * 0.2) * uFabAge;
  fC = mix(fC, vec3(0.1, 0.125, 0.03) * (0.5 + fFine), moss * 0.72);
  fabDent = 0.02 * moss;`,
  wood: /* glsl */ `${PLACE}
  float lum = dot(fC, vec3(0.3, 0.55, 0.15));
  fC = mix(fC, vec3(lum) * vec3(1.12, 1.0, 0.86), 0.15 + 0.5 * fBig);
  fC *= mix(vec3(1.0), vec3(0.55, 0.5, 0.44), fWall * smoothstep(0.45, 0.0, fM.y + (fMid - 0.5) * 0.5) * 0.7 * uFabAge);
  fC *= mix(1.0, 0.72, fRun * 0.6);`,
  flat: /* glsl */ `${PLACE}
  if (fabKind > 1.5) {
    // cloth: the weave up close, sun-fading and stains further off
    vec2 th = (vMapUv - 200.0) * 420.0;
    float near = 1.0 - smoothstep(0.6, 2.2, max(fwidth(th.x), fwidth(th.y)));
    fC *= 1.0 + 0.22 * near * sin(th.x) * sin(th.y);
    fC *= 0.8 + 0.4 * fMid;
    fC = mix(fC, vec3(dot(fC, vec3(0.33))) * vec3(1.1, 1.0, 0.85), 0.3 * fBig);
  } else if (fabKind > 0.5) {
    float lum = dot(fC, vec3(0.3, 0.55, 0.15));
    fC = mix(fC, vec3(lum) * vec3(1.25, 1.12, 0.96), 0.55 * fBig);
    fC *= mix(vec3(1.0), vec3(0.6, 0.57, 0.5), fRun * 0.5);
  } else {
    // bone, chalk and whitewash take the dirt worst; everything plain is a little uneven to the touch
    float pale = smoothstep(0.2, 0.55, dot(fC, vec3(0.3, 0.55, 0.15)));
    fC *= 0.86 + 0.28 * fFine;
    fC *= 1.0 - 0.3 * pale;
    fC *= mix(vec3(1.0), vec3(0.42, 0.33, 0.22), pale * (0.7 * smoothstep(0.3, 0.72, fMid * 0.6 + fFine * 0.4) + 0.3 * fRun));
    fC *= 1.0 - 0.5 * pale * (1.0 - smoothstep(0.015, 0.06, abs(pNoise(fT * vec2(5.0, 1.7) + 11.0) - 0.5))); // and it cracks
    fabDent = 0.012 * fFine * mix(0.4, 1.0, pale);
  }`,
  metal: /* glsl */ `
  // black iron rusts, copper and brass go green in the hollows; both keep a rubbed, brighter skin elsewhere
  vec2 fW = abs(pFn.y) > 0.6 ? vPaintW.xz : (abs(pFn.x) > abs(pFn.z) ? vPaintW.zy : vPaintW.xy);
  vec3 fC = diffuseColor.rgb;
  float hi = max(fC.r, max(fC.g, fC.b)), sat = hi > 0.0 ? (hi - min(fC.r, min(fC.g, fC.b))) / hi : 0.0;
  float bite = pNoise(fW * 13.0) * 0.55 + pNoise(fW * 41.0 + 9.0) * 0.45;
  float iron = 1.0 - smoothstep(0.3, 0.5, sat);
  float eaten = smoothstep(0.52, 0.74, bite);
  // forged iron is black from the fire, not grey, and too rough to mirror the sky: a cap that did looked like blue plastic
  fC *= mix(vec3(1.0), vec3(0.6, 0.54, 0.47), iron);
  fC = mix(fC, mix(vec3(0.13, 0.24, 0.17), vec3(0.16, 0.065, 0.025), iron), eaten * mix(0.45, 0.6, iron));
  fabRough = mix(mix(0.2, 0.5, iron), mix(0.42, 0.8, iron), eaten);
  fabMetal = (1.0 - 0.8 * eaten) * mix(1.0, 0.55, iron);
  fabDent = -0.004 * eaten;`,
};

const NORMAL = /* glsl */ `
#ifdef USE_NORMALMAP_TANGENTSPACE
  {
    vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
    #ifdef FAB_PLASTER
      mapN = mix(mapN, texture2D(uFabUnderRelief, vMapUv * uFabTile * 0.4167).xyz * 2.0 - 1.0, fabHole);
    #endif
    #ifdef FAB_FLAT
      if (abs(fabKind - 1.0) < 0.5)
    #endif
    mapN.xy *= normalScale;
    #ifdef FAB_FLAT
      else mapN = vec3(0.0, 0.0, 1.0);
    #endif
    normal = normalize(tbn * mapN);
  }
#endif
{
  // the height of moss and the depth of a broken edge, from the picture itself
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(fabDent) * r1 + dFdy(fabDent) * r2);
  normal = normalize(max(abs(det), 1e-9) * normal - clamp(length(grad) > 0.0 ? abs(det) / length(grad) : 1.0, 0.0, 1.0) * grad);
}`;

/** Whether the weather is on: the define has no value, so it is there or it is not. */
const worn = (mat: THREE.Material) => mat.defines?.VK_FABRIC !== undefined;

/** Wrap a world material that already has `painted()` on it. */
export function fabric<T extends THREE.MeshStandardMaterial>(mat: T, spec: Fabric): T {
  const kit = spec.kit ?? [1, 1];
  const own: Live = { mat, spec, painted: mat.map, tile: new THREE.Vector2(kit[0], kit[1]), under: { value: null }, underRelief: { value: null } };
  const age = { value: spec.age ?? 1 };
  live.push(own);
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    if (!worn(mat)) return;
    Object.assign(shader.uniforms, { uFabTile: { value: own.tile }, uFabAge: age, uGrWet: GROUND_SKY.uGrWet, uFabUnder: own.under, uFabUnderRelief: own.underRelief });
    let f = shader.fragmentShader.replace("#include <common>", `#include <common>\n#define FAB_${spec.kind.toUpperCase()}\n${COMMON}`);
    if (spec.kind === "flat")
      f = f.replace("#include <map_fragment>", `
  fabKind = step(50.0, vMapUv.x) + step(150.0, vMapUv.x);
  diffuseColor.rgb *= mix(vec3(1.0), texture2D(map, vMapUv).rgb * 2.2, 1.0 - step(0.5, abs(fabKind - 1.0)));`);
    else if (spec.scan) f = f.replace("#include <map_fragment>", `#include <map_fragment>\n diffuseColor.rgb *= ${(spec.tone ?? 1).toFixed(3)};`);
    f = f
      .replace("#include <alphamap_fragment>", `{${BODY[spec.kind]}
  fC *= 1.0 - 0.32 * uGrWet * uFabAge;
  diffuseColor.rgb = fC;
}
#include <alphamap_fragment>`)
      .replace("#include <metalnessmap_fragment>", `roughnessFactor = clamp(roughnessFactor + fabRough - 0.3 * uGrWet * uFabAge, 0.06, 1.0);
#include <metalnessmap_fragment>
metalnessFactor *= fabMetal;`)
      .replace("#include <normal_fragment_maps>", NORMAL);
    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ""}|fab-${spec.kind}${spec.scan ? (spec.tone ?? 1) : ""}`;
  if (level) queueMicrotask(wear); // made after the others were dressed
  return mat;
}

let loaderOf: ((url: string) => Promise<THREE.Texture>) | null = null;
function loader(renderer: THREE.WebGLRenderer) {
  if (!loaderOf) {
    const l = import("three/examples/jsm/loaders/KTX2Loader.js").then(({ KTX2Loader }) =>
      decoderReady(new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).setWorkerLimit(2).detectSupport(renderer)));
    loaderOf = (url) => l.then((k) => k.loadAsync(url));
    l.catch(() => (loaderOf = null)); // the next scan asked for tries afresh
  }
  return loaderOf;
}

function fetchPair(renderer: THREE.WebGLRenderer, scan: Scan, px: number) {
  const key = `${scan}_${px}`;
  let p = loaded.get(key);
  if (!p) {
    const get = loader(renderer), url = (part: string, size: number) => `${import.meta.env.BASE_URL}textures/shared_texture_${scan}_${part}_${size}.ktx2`;
    p = Promise.all([get(url("color", px)), get(url("relief", 512))]).then(([color, relief]) => {
      color.colorSpace = THREE.SRGBColorSpace;
      relief.colorSpace = THREE.NoColorSpace;
      for (const t of [color, relief]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.userData.owner = "shared";
      }
      return { color, relief };
    }).catch((e) => {
      console.warn("no scan", key, e);
      loaded.delete(key); // offline or refused: the painted texture stays, and the next change of quality asks again
      return null;
    });
    loaded.set(key, p);
  }
  return p;
}

/** Put on every material what its level of detail and the downloads allow. */
function wear() {
  const on = level > 0, rubble = ready.get("masonry") ?? (on ? nothing() : null);
  for (const l of live) {
    const { mat, spec, painted } = l, pair = spec.scan && on ? ready.get(spec.scan) : undefined;
    const kit = spec.kit ?? [1, 1], map = pair?.color ?? painted ?? (on ? nothing().color : null);
    l.tile.set(kit[0], kit[1]);
    if (pair && spec.kind !== "flat") {
      const span = SPAN[spec.scan!];
      for (const t of [pair.color, pair.relief]) t.repeat.set(kit[0] / span, kit[1] / span);
      l.tile.set(span, span);
    }
    l.under.value = rubble?.color ?? null;
    l.underRelief.value = rubble?.relief ?? null;
    if (!!mat.map !== !!map || worn(mat) !== on) mat.needsUpdate = true;
    mat.map = map;
    const { VK_FABRIC: _, ...defines } = mat.defines ?? {};
    if (on) defines.VK_FABRIC = "";
    if (!painted) {
      // surface.ts keeps no relief for these
      mat.normalMap = on ? (pair ?? nothing()).relief : null;
      if (on) defines.VK_RELIEF = "";
      else delete defines.VK_RELIEF;
    }
    mat.defines = defines;
    if (pair) painted?.dispose(); // its copy on the card: three uploads it again if Low asks for it
  }
  retierSurfaces(); // asks scanRelief() for each material's relief again
}

/**
 * Put the scans on, or take them off: none on Low (or with surface detail set to Painted), 512 px on Medium, 1024 above it.
 * Call once the world's materials exist and again whenever the graphics settings change.
 */
export function dressScans(renderer: THREE.WebGLRenderer, quality: string, detail: number) {
  const px = quality === "low" || !detail ? 0 : quality === "medium" ? 512 : 1024;
  if (px === level) return;
  level = px;
  ready.clear();
  wear();
  if (!px) {
    for (const p of loaded.values()) void p.then((pair) => { if (!level) { pair?.color.dispose(); pair?.relief.dispose(); } });
    return;
  }
  const scans = [...new Set(live.flatMap((l) => (l.spec.scan ? [l.spec.scan] : [])))];
  void Promise.all(scans.map(async (s) => {
    const pair = await fetchPair(renderer, s, px);
    if (pair && level === px) ready.set(s, pair);
  })).then(() => { if (level === px) wear(); });
}
