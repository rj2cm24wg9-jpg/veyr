import * as THREE from "three";
import { lowTier } from "./lowTier.ts";

/**
 * Ground surface detail for every outdoor terrain (GX-B06, roadmap M5).
 *
 * The terrain stays one mesh, one draw and one material. Vertex colour still carries the art
 * direction (meadow, litter, road, ash); what this adds is what the surface is *made of*: three
 * tileable detail layers (turf, soil with pebbles, rock) blended per vertex by a `splat`
 * attribute, each with its own relief so the sun rakes across blades, grit and cracks.
 *
 * Each layer is one small RGBA texture built in code: R = shade (0.5 leaves the colour alone),
 * G/B = the surface normal's x/z, A = height (used to let pebbles and tufts win the blend).
 * No downloads, no licences. Low reads each layer once; Medium and High read a second, wider
 * scale so the pattern never repeats visibly toward the horizon.
 */

export const GROUND_SIZE = 256;

/** A hash on a wrapped lattice: the same value at x and x + period, so noise built on it tiles. */
function lattice(ix: number, iy: number, period: number, seed: number) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, period: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy, period, seed), b = lattice(ix + 1, iy, period, seed);
  const c = lattice(ix, iy + 1, period, seed), d = lattice(ix + 1, iy + 1, period, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Tileable fractal noise over the unit square, 0..1. */
function fbmTile(u: number, v: number, base: number, octaves: number, seed: number) {
  let sum = 0, amp = 0.5, norm = 0, p = base;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(u * p, v * p, p, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type GroundKind = "turf" | "soil" | "rock";

/** The height field of one layer, N×N, 0..1, tileable. */
export function groundHeights(kind: GroundKind, n = GROUND_SIZE): Float32Array {
  const h = new Float32Array(n * n);
  const at = (x: number, y: number) => (((y % n) + n) % n) * n + (((x % n) + n) % n);
  if (kind === "turf") {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 0.18 + 0.3 * fbmTile(x / n, y / n, 6, 4, 11);
    // tufts: short blades fanning out from a root, tallest at the tip of the stroke
    const r = rand(9001);
    const tufts = Math.round((n * n) / 150);
    for (let i = 0; i < tufts; i++) {
      const cx = r() * n, cy = r() * n, lean = r() * Math.PI * 2, blades = 4 + Math.floor(r() * 5);
      for (let b = 0; b < blades; b++) {
        const ang = lean + (r() - 0.5) * 2.2, len = (4 + r() * 9) * (n / GROUND_SIZE), top = 0.55 + r() * 0.45;
        for (let t = 0; t <= len; t += 0.5) {
          const k = t / len;
          const i2 = at(Math.round(cx + Math.cos(ang) * t), Math.round(cy + Math.sin(ang) * t));
          h[i2] = Math.max(h[i2], top * (0.35 + 0.65 * k));
        }
      }
    }
  } else if (kind === "soil") {
    const r = rand(4242);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 0.22 + 0.34 * fbmTile(x / n, y / n, 5, 5, 23) + (r() - 0.5) * 0.07;
    // pebbles and grit: domes that stand proud of the dirt
    const stones = Math.round((n * n) / 420);
    for (let i = 0; i < stones; i++) {
      const cx = r() * n, cy = r() * n, big = r() < 0.18;
      const rad = (big ? 4 + r() * 5 : 1.2 + r() * 2.6) * (n / GROUND_SIZE), top = big ? 0.75 + r() * 0.25 : 0.5 + r() * 0.3;
      const sq = 0.7 + r() * 0.6, R = Math.ceil(rad * 1.5);
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx * sq, dy / sq) / rad;
        if (d >= 1) continue;
        const i2 = at(Math.round(cx) + dx, Math.round(cy) + dy);
        h[i2] = Math.max(h[i2], top * Math.sqrt(1 - d * d));
      }
    }
  } else {
    // rock: ridged strata, then cracks cut along the edges of a wrapped cell pattern
    const cells = 7, r = rand(777);
    const px: number[] = [], py: number[] = [];
    for (let i = 0; i < cells * cells; i++) { px.push(r()); py.push(r()); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n;
      const ridge = 1 - Math.abs(2 * fbmTile(u, v, 4, 5, 51) - 1);
      const strata = 0.5 + 0.5 * Math.sin((v + fbmTile(u, v, 3, 3, 71) * 0.35) * Math.PI * 2 * 5);
      let f1 = 9, f2 = 9;
      const gx = Math.floor(u * cells), gy = Math.floor(v * cells);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const cx = (((gx + ox) % cells) + cells) % cells, cy = (((gy + oy) % cells) + cells) % cells;
        const dx = gx + ox + px[cy * cells + cx] - u * cells, dy = gy + oy + py[cy * cells + cx] - v * cells;
        const d = Math.hypot(dx, dy);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      const crack = Math.min(1, (f2 - f1) * 7);
      h[y * n + x] = (0.3 + 0.45 * ridge + 0.12 * strata) * (0.35 + 0.65 * crack);
    }
  }
  return h;
}

/** One layer packed as RGBA8: shade, normal x, normal z, height. */
export function groundLayer(kind: GroundKind, n = GROUND_SIZE): Uint8Array {
  const h = groundHeights(kind, n);
  const out = new Uint8Array(n * n * 4);
  const wrap = (i: number) => ((i % n) + n) % n;
  const steep = kind === "turf" ? 2.6 : kind === "soil" ? 3.2 : 3.8;
  let mean = 0;
  for (let i = 0; i < h.length; i++) mean += h[i];
  mean /= h.length;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const dx = (h[y * n + wrap(x + 1)] - h[y * n + wrap(x - 1)]) * steep;
    const dy = (h[wrap(y + 1) * n + x] - h[wrap(y - 1) * n + x]) * steep;
    // shade: height above the layer's mean, so the layer averages 0.5 and never shifts the palette
    const shade = 0.5 + (h[i] - mean) * (kind === "turf" ? 0.85 : 0.7);
    out[i * 4] = Math.max(0, Math.min(255, Math.round(shade * 255)));
    out[i * 4 + 1] = Math.max(0, Math.min(255, Math.round((0.5 - dx * 0.5) * 255)));
    out[i * 4 + 2] = Math.max(0, Math.min(255, Math.round((0.5 - dy * 0.5) * 255)));
    out[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(h[i] * 255)));
  }
  return out;
}

const layers = new Map<GroundKind, THREE.DataTexture>();
function layerTex(kind: GroundKind) {
  let t = layers.get(kind);
  if (!t) {
    t = new THREE.DataTexture(groundLayer(kind), GROUND_SIZE, GROUND_SIZE, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.name = "ground-" + kind;
    t.userData.owner = "shared"; // one set for every zone: never disposed with a zone
    t.needsUpdate = true;
    layers.set(kind, t);
  }
  return t;
}

/** The shared detail layer itself, for ground drawn by another material (engine/digMesh.ts). */
export const groundTexture = (kind: GroundKind): THREE.Texture => layerTex(kind);

/**
 * Splat weights (turf, soil, rock) for one terrain vertex from what the zone already knows:
 * its painted colour, its slope, and how much path or water is there.
 */
export function splatOf(r: number, g: number, b: number, slope: number, path = 0, water = 0): [number, number, number] {
  const green = g - Math.max(r, b);
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  const s01 = (a: number, c: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (c - a))); return t * t * (3 - 2 * t); };
  const rock = Math.max(s01(0.5, 0.95, slope), s01(0.09, 0.03, sat) * s01(0.3, 0.5, (r + g + b) / 3) * 0.6);
  const turf = s01(0.0, 0.06, green) * (1 - Math.min(1, path * 1.3)) * (1 - s01(0.15, 0.6, water)) * (1 - rock);
  const soil = Math.max(0, 1 - turf - rock);
  return [turf, soil, rock];
}

/** Adds the three-layer ground to a terrain material. The geometry needs a vec3 `splat` attribute. */
export function groundy<T extends THREE.Material>(mat: T, bump = 1): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const uniforms = {
    uGrTurf: { value: layerTex("turf") },
    uGrSoil: { value: layerTex("soil") },
    uGrRock: { value: layerTex("rock") },
    uGrBump: { value: Number(bump.toFixed(2)) },
  };
  mat.onBeforeCompile = (shader, renderer) => {
    const far = !lowTier(); // read as each program is built: a quality change rebuilds it (engine/surface.ts)
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 splat;\nvarying vec3 vGrSplat;\nvarying vec3 vGrW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvGrSplat = splat;\nvGrW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D uGrTurf; uniform sampler2D uGrSoil; uniform sampler2D uGrRock; uniform float uGrBump;
        varying vec3 vGrSplat; varying vec3 vGrW;
        vec2 grN = vec2(0.0); float grR = 0.95;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec2 gu = vGrW.xz;
          float gDist = length(vViewPosition);
          vec4 ta = texture2D(uGrTurf, gu * 0.41);
          vec4 tb = texture2D(uGrSoil, gu * 0.33);
          vec4 tc = texture2D(uGrRock, gu * 0.19);
          ${far ? `
          // a second, wider read of each layer takes over with distance: no visible repeat on a far hillside
          float gFar = smoothstep(14.0, 60.0, gDist);
          ta = mix(ta, texture2D(uGrTurf, gu.yx * 0.057 + 0.37), gFar * 0.85);
          tb = mix(tb, texture2D(uGrSoil, gu.yx * 0.049 + 0.11), gFar * 0.85);
          tc = mix(tc, texture2D(uGrRock, gu.yx * 0.031 + 0.63), gFar * 0.85);` : ""}
          // height blend: tufts push through thin soil, stones stand proud of turf
          vec3 gw = vGrSplat * (vec3(ta.a, tb.a, tc.a) * 0.9 + 0.25);
          gw = gw * gw;
          gw /= max(1e-4, gw.x + gw.y + gw.z);
          vec4 gl = ta * gw.x + tb * gw.y + tc * gw.z;
          diffuseColor.rgb *= 0.5 + gl.r;
          // turf: a little warm-cool drift so a meadow is not one green
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 1.0, 0.86) + (ta.a - 0.5) * vec3(0.0, 0.12, 0.0), gw.x * 0.6);
          // turf is matt, trodden soil a little less, and stone catches the light; what stands proud is worn smoother
          grR = dot(gw, vec3(0.97, 0.92, 0.8)) - (gl.a - 0.5) * 0.14;
          grN = (gl.gb - 0.5) * 2.0 * uGrBump * (1.0 - smoothstep(70.0, 160.0, gDist) * 0.7);
        }`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(grR, 0.5, 1.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4(grN.x, 0.0, grN.y, 0.0)).xyz);`,
      );
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ""}|ground${lowTier() ? 1 : 2}`;
  return mat;
}
