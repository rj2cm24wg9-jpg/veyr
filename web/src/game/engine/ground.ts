import * as THREE from "three";
import { snowTracks, SPAN } from "./snowtracks.ts";
import { lowTier } from "./lowTier.ts";
import { photoGround, type PhotoGround } from "../look/ground-shader.ts";
import { isPhotographed, usesGround } from "../look/ground-textures.ts";
import type { GroundField } from "../look/ground-field.ts";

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

/**
 * What the sky has done to the ground: one set of uniforms shared by every groundy material, written each frame by
 * engine/atmosphere.ts. All zero under a dry or roofed sky, and the shader then skips the whole block.
 */
export const GROUND_SKY = {
  /** how soaked the ground is, 0..1: it outlasts the rain and dries slowly */
  uGrWet: { value: 0 },
  /** rain falling on it now, 0..1: rings in the puddles */
  uGrRain: { value: 0 },
  /** ground mist, 0..1 */
  uGrMist: { value: 0 },
  uGrTime: { value: 0 },
  /** how deep the snow lies, 0..1 */
  uGrSnow: { value: 0 },
  /** footprints pressed into it, and the point that map is centred on */
  uGrTracks: { value: snowTracks.texture },
  uGrTrackAt: { value: snowTracks.at },
  /** how far the wind has carried the mist, in metres */
  uGrDrift: { value: new THREE.Vector2() },
};

/** Snow in the shade of a painted dusk: faintly violet, never paper white. */
const SNOW = "vec3(0.56, 0.6, 0.73)";

/**
 * The most the sun's glint may add (linear light), a warm amber. Uncapped, a low dusk sun spread it over a whole pool,
 * which went white and read as a snowdrift across the way by the market.
 */
export const GLINT_MAX = [0.11, 0.08, 0.045] as const;

/**
 * How much of the lying snow the trodden way loses (0..1), so the lane still shows through as brown slush and the route
 * reads in snow.
 */
export const TRODDEN_SNOW = 0.5;

/**
 * The trodden way once the rain has stopped: its damp patches hang on longer than the rest (`hold` scales when a spot
 * gives up its water), with firm edges, darkened by `dark`. It is how a player sees that weather has passed.
 */
export const LANE = { hold: 0.4, edge: 0.12, dark: 0.2 } as const;

/** How much darker the grass beside the way stays while it dries: the margin that keeps the lane the lighter of the two. */
export const TURF_DAMP = 0.2;

/** How damp the trodden way still is where the puddle noise is `n`, after the rain. Mirrors the shader. */
export function laneDampAt(n: number, wet: number): number {
  const from = Math.max(0, Math.min(DRYING.crown, (DRYING.crown - n) * DRYING.slope)) * LANE.hold;
  const t = Math.max(0, Math.min(1, (wet - from) / LANE.edge));
  return t * t * (3 - 2 * t);
}

/** How much darker the earth of a footprint pressed into mud is than the mud round it, before the water in it. */
export const MUD_PRINT = 0.68;

/** The share of bare soil (splat weight) from which wet ground starts, and then fully takes, a print. */
export const PRINT_SOIL = [0.3, 0.7] as const;

/** The share of a bead's warm glint that the lit lip of a print takes. */
export const PRINT_LIP = 0.6;

/**
 * How the ground dries: every spot lets go of its water at its own wetness, set by the noise that also places the
 * puddles (high `n` is a hollow). In full rain all of it is wet; afterwards the crowns pale first and the hollows last.
 */
export const DRYING = { crown: 0.75, slope: 1.3, edge: 0.2 } as const;
/** 0..1, how wet the spot with noise `n` still looks under overall wetness `wet`. The shader below does the same. */
export function dampAt(n: number, wet: number): number {
  const from = Math.min(DRYING.crown, Math.max(0, (DRYING.crown - n) * DRYING.slope));
  const t = Math.min(1, Math.max(0, (wet - from) / DRYING.edge));
  return t * t * (3 - 2 * t) * Math.sqrt(Math.max(0, wet));
}

/** Puddles, wet earth, rain rings and drifting mist. `rings` is the number of ripple layers (1 on Low). */
const SKY_PARS = (rings: number) => `
uniform float uGrWet; uniform float uGrRain; uniform float uGrMist; uniform float uGrTime; uniform vec2 uGrDrift; uniform float uGrSnow; uniform sampler2D uGrTracks; uniform vec2 uGrTrackAt;
varying float vGrUp;
float grPud = 0.0; float grRing = 0.0; float grMud = 0.0; float grPool = 0.0; float grPath = 0.0;
// the photographed ground (look/ground-shader.ts) says where water gathers, and leaves less of the painted sky in it
float grDip = 0.0; float grFake = 1.0;
#define grPaint step(0.9, grFake) // 1 on the painted ground, 0 on the photographed one
float grLane = 0.0; float grSheen = 0.0; float grSpark = 0.0;
float grHash(vec2 p) { p = mod(p, 289.0); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float grNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grHash(i), grHash(i + vec2(1.0, 0.0)), f.x), mix(grHash(i + vec2(0.0, 1.0)), grHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float grDrop(vec2 p, float k) {
  vec2 i = floor(p), f = fract(p) - 0.5;
  float h = grHash(i + k);
  float t = fract(uGrTime * (1.1 + h * 0.5) + h * 7.0);
  float d = length(f - (vec2(grHash(i + k + 3.1), grHash(i + k + 9.7)) - 0.5) * 0.4);
  // fewer cells are struck as the rain eases, so it thins out rather than only dimming
  float struck = clamp((uGrRain * 1.3 - grHash(i + k + 5.3)) * 6.0, 0.0, 1.0);
  return (1.0 - smoothstep(0.0, ${rings > 1 ? "0.05" : "0.085"}, abs(d - t * 0.34))) * (1.0 - t) * struck;
}
float grRings(vec2 p) { return grDrop(p * ${rings > 1 ? "1.7" : "1.15"}, 0.0)${rings > 1 ? " + grDrop(p * 2.3 + 0.5, 17.0)" : ""}; }
`;

const SKY_COLOR = `
if (uGrWet > 0.001) {
  // water stands where the ground is low and bare, and only on the flat; off the worn edge of a hole it runs in (weights over one: engine/digMesh.ts)
  float n = grNoise(gu * 0.34) * 0.64 + grNoise(gu * 1.05 + 19.0) * 0.36 + grDip - clamp(dot(vGrSplat, vec3(1.0)) - 1.0, 0.0, 1.0);
  float flat_ = smoothstep(0.93, 0.99, vGrUp);
  float level = mix(0.9, 0.7, uGrWet) - gw.y * 0.09 + gw.z * 0.12;
  grPud = smoothstep(level, level + 0.1, n) * flat_ * smoothstep(0.15, 0.6, uGrWet);
  // hollows hold their water longest (see dampAt)
  float from = clamp((${DRYING.crown} - n) * ${DRYING.slope}, 0.0, ${DRYING.crown});
  float damp = smoothstep(from, from + ${DRYING.edge}, uGrWet) * sqrt(uGrWet);
  // soaked turf goes deeper than the trodden way through it, so the route still reads in rain and at dusk
  // photographed turf is dark enough as it is: soaked as deep as the painted one it went black beside a bright road
  float soak = damp * (gw.x * 0.3 * grFake * grFake + gw.y * mix(0.34, 0.22, grPaint) + gw.z * 0.28);
  diffuseColor.rgb *= 1.0 - soak;
  // trodden earth turns to mud: a deeper umber, slick in patches (the shine is added after the lights)
  grMud = clamp(gw.y * 1.15 + gw.z * 0.25, 0.0, 1.0) * damp * flat_;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.02, 0.84, 0.64), grMud);
  // a dark muddy rim, then the water itself
  diffuseColor.rgb *= 1.0 - 0.22 * damp * smoothstep(level - 0.08, level, n) * flat_;
  // a painted pool is a dark violet shape; through a photographed one its own bed shows
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.62, 0.56, 0.48), vec3(0.42, 0.43, 0.52), grPaint), grPud);
  grN *= 1.0 - grPud;
  // rain over: the lane itself stays dark and shining in patches, and dries out last (see laneDampAt)
  float after = 1.0 - smoothstep(0.02, 0.3, uGrRain);
  float held = from * ${LANE.hold};
  grLane = smoothstep(held, held + ${LANE.edge}, uGrWet) * smoothstep(0.35, 0.8, gw.y) * flat_ * after;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(${(1 - LANE.dark).toFixed(2)}, ${(1 - LANE.dark * 1.08).toFixed(2)}, ${(1 - LANE.dark * 1.1).toFixed(2)}), grLane);
  // the grass drinks it and stays dark longer than the beaten way, which must not sink into it at dusk
  diffuseColor.rgb *= 1.0 - ${TURF_DAMP} * gw.x * smoothstep(0.02, 0.3, uGrWet) * after;
  if (grLane > 0.01) {
    grSheen = smoothstep(0.3, 0.85, grNoise(gu * vec2(0.9, 0.45) + 31.0)) * grLane * (1.0 - grPud);
    // a few small round beads of water, one to a cell
    vec2 cell = floor(gu * 2.6); float pick = grHash(cell + 5.0);
    vec2 bead = fract(gu * 2.6) - 0.5 - (vec2(grHash(cell + 13.0), grHash(cell + 29.0)) - 0.5) * 0.6;
    grSpark = (1.0 - smoothstep(0.04, 0.12, length(bead))) * step(0.72, pick) * grLane * smoothstep(0.1, 0.5, uGrWet);
  }
  // feet press into the mud and water stands in the print
  vec2 mq = abs(vGrW.xz - uGrTrackAt);
  // any wet bare earth takes a print, not only where the mud happens to lie damp: a trail must not break up
  float soft_ = smoothstep(${PRINT_SOIL[0]}, ${PRINT_SOIL[1]}, gw.y) * flat_ * smoothstep(0.15, 0.45, uGrWet);
  if (soft_ > 0.0 && max(mq.x, mq.y) < ${(SPAN / 2 - 1).toFixed(1)}) {
    vec2 mu = vGrW.xz / ${SPAN.toFixed(1)};
    // three looks along the diagonal widen the print, so it reads past the beads and speckle of the lane
    float tr = max(texture2D(uGrTracks, mu).r, max(texture2D(uGrTracks, mu + vec2(0.0028, -0.0028)).r, texture2D(uGrTracks, mu - vec2(0.0028, -0.0028)).r));
    // the low threshold takes in the soft edge of the map's cells, so a print reads at walking distance
    float print_ = smoothstep(0.02, 0.35, tr) * soft_;
    // the far lip of the print catches the light, the hollow holds a little water and shows the sky in it
    float lip = clamp((texture2D(uGrTracks, mu).r - texture2D(uGrTracks, mu + vec2(0.0022, 0.0022)).r) * 2.5, 0.0, 1.0) * soft_;
    diffuseColor.rgb *= 1.0 - ${MUD_PRINT} * print_;
    grPud = max(grPud, 0.95 * print_ * (1.0 - lip));
    // no beads or film inside the print: it is one dark pool with a lit lip
    // the lip also takes a small warm light of its own: the dusk sky is too dim to pick it out on a phone
    grSpark = max(grSpark * (1.0 - print_), lip * ${PRINT_LIP.toFixed(2)});
    grSheen = max(grSheen * (1.0 - print_), lip * 2.2);
  }
  // drops ring open water and bare trodden path only: not a puddle's damp fringe, and no turf however muddy
  grPool = smoothstep(0.6, 0.95, grPud);
  grPath = smoothstep(0.5, 0.8, grMud) * (1.0 - smoothstep(0.08, 0.25, gw.x));
  // as the rain eases fewer drops fall (grDrop) and each fades, gently enough to be seen going
  if (uGrRain > 0.02 && grPool + grPath > 0.0) grRing = grRings(gu) * smoothstep(0.02, 0.45, uGrRain) * (1.0 - smoothstep(18.0, 34.0, gDist));
}
if (uGrSnow > 0.001) {
  // high ground takes it first and keeps it longest; steep faces and trodden earth show through
  float depth = uGrSnow * (1.0 + 0.6 * smoothstep(3.0, 16.0, vGrW.y));
  float sn = grNoise(gu * 0.21 + 7.0) * 0.6 + grNoise(gu * 1.3) * 0.25 + grNoise(gu * 6.0) * 0.15;
  float cover = smoothstep(0.0, 0.22, depth * 1.12 - sn - gw.y * 0.45) * smoothstep(0.72, 0.92, vGrUp);
  // feet keep the way thin
  cover *= 1.0 - ${TRODDEN_SNOW} * smoothstep(0.35, 0.85, gw.y) * (0.7 + 0.6 * grNoise(gu * 0.9 + 3.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW} * (0.9 + 0.2 * grNoise(gu * 2.6)), cover * 0.93);
  grN *= 1.0 - cover * 0.6;
  grPud *= 1.0 - cover;
  grMud *= 1.0 - cover;
  grPool *= 1.0 - cover;
  grPath *= 1.0 - cover;
  grSheen *= 1.0 - cover;
  grSpark *= 1.0 - cover;
  // where thawing snow meets the earth it goes to dark slush
  diffuseColor.rgb *= 1.0 - 0.3 * uGrWet * cover * (1.0 - cover) * 4.0 * (1.0 - cover);
  // footprints: trodden snow is shaded and violet, and its sides catch the light
  vec2 tq = abs(vGrW.xz - uGrTrackAt);
  if (cover > 0.0 && max(tq.x, tq.y) < ${(SPAN / 2 - 1).toFixed(1)}) {
    vec2 tu = vGrW.xz / ${SPAN.toFixed(1)};
    float tr = smoothstep(0.08, 0.7, texture2D(uGrTracks, tu).r);
    vec2 slope = vec2(texture2D(uGrTracks, tu + vec2(0.0039, 0.0)).r, texture2D(uGrTracks, tu + vec2(0.0, 0.0039)).r) - tr;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.48, 0.63), tr * cover);
    grN += slope * 1.2 * cover;
  }
}
`;

// after the lights: the sky in the water and a glint of whatever sun is left, then the mist over everything
const SKY_LIGHT = `
if (uGrWet > 0.001) {
  vec3 grV = normalize(vViewPosition);
  vec3 grNn = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), grPud));
  float fres = pow(1.0 - clamp(dot(grNn, grV), 0.0, 1.0), 3.0);
  #ifdef USE_FOG
  vec3 grSkyC = fogColor * vec3(0.24, 0.27, 0.42) + vec3(0.008, 0.008, 0.022);
  #else
  vec3 grSkyC = vec3(0.22, 0.24, 0.3);
  #endif
  // the far bank of a puddle shows darker shapes than the open sky above it
  // the wind shivers what the water holds
  float grShape = 0.45 + 1.1 * grNoise(vGrW.xz * vec2(1.3, 0.7) + 3.0 + uGrDrift * 0.9);
  outgoingLight = mix(outgoingLight, mix(vec3(dot(grSkyC, vec3(0.4))), grSkyC, grPaint) * grShape, grFake * grPud * clamp(0.14 + 0.52 * fres, 0.0, 0.5));
  outgoingLight += grSkyC * fres * uGrWet * 0.08 * (1.0 - grPud) * (1.0 - grMud);
  // the water film on the trodden way catches what light is left in the air
  outgoingLight += (dot(grSkyC, vec3(1.0)) * vec3(0.17, 0.115, 0.062) + vec3(0.008, 0.0055, 0.0028)) * grFake * grFake * grPath * (1.0 - grPool * mix(0.5, 1.0, grPaint));
  // broad streaks of shine on the mud, so a wet lane reads even on a small screen. Umber, not the sky's blue:
  // only the brightness of the air is borrowed, so it still dims at night.
  if (grMud > 0.01) {
    float slick = smoothstep(0.48, 0.72, grNoise(vGrW.xz * vec2(1.5, 0.8) + 11.0)) * grMud * (1.0 - grPud);
    float air = dot(grSkyC, vec3(1.0));
    outgoingLight += (air * vec3(0.17, 0.105, 0.055) + vec3(0.01, 0.006, 0.002)) * slick * (0.35 + 0.65 * fres);
    #if NUM_DIR_LIGHTS > 0
    outgoingLight += directionalLights[0].color * vec3(1.0, 0.72, 0.42) * slick * pow(max(dot(reflect(-grV, grNn), directionalLights[0].direction), 0.0), 8.0) * 0.045;
    #endif
  }
  #if NUM_DIR_LIGHTS > 0
  float glint = pow(max(dot(reflect(-grV, grNn), directionalLights[0].direction), 0.0), 40.0);
  // on a pool the wind breaks it into streaks
  float spark = glint * (grPud * 0.5 * smoothstep(0.85, 1.35, grShape) + uGrWet * 0.04);
  outgoingLight += min(directionalLights[0].color * spark, vec3(${GLINT_MAX.join(", ")}));
  #endif
  // after the rain: a warm film on the damp lane, and small points where water still lies in the grit
  outgoingLight += (dot(grSkyC, vec3(1.0)) * vec3(0.095, 0.064, 0.038) + vec3(0.006, 0.004, 0.002)) * grSheen * (0.35 + 0.65 * fres);
  outgoingLight += vec3(0.13, 0.095, 0.052) * grSpark;
  outgoingLight += (grSkyC * 1.15 + 0.045) * grRing * grPool;
  // on the mud the ring is a fainter, warmer splash; among photographed stones it would look stamped on, so fainter still
  outgoingLight += (dot(grSkyC, vec3(1.0)) * vec3(0.24, 0.2, 0.15) + vec3(0.024, 0.018, 0.011)) * grFake * grRing * grPath * (1.0 - grPool);
}
if (uGrMist > 0.001) {
  vec2 mp = vGrW.xz - uGrDrift;
  float m = grNoise(mp * 0.085) * 0.68 + grNoise(mp * 0.23 - uGrDrift * 0.11 + 41.0) * 0.32;
  m = smoothstep(0.42, 0.78, m) * uGrMist * smoothstep(5.0, 16.0, length(vViewPosition));
  #ifdef USE_FOG
  vec3 mc = fogColor * 1.28 + 0.025;
  #else
  vec3 mc = vec3(0.4, 0.42, 0.46);
  #endif
  outgoingLight = mix(outgoingLight, mc, m * 0.72);
}
`;

/**
 * Adds the three-layer ground to a terrain material. The geometry needs a vec3 `splat` attribute. With surface detail on it
 * becomes the photographed ground of look/: `field` says what that zone is made of (none: a cave floor; null: painted always).
 */
export function groundy<T extends THREE.Material>(mat: T, bump = 1, field?: GroundField | null): T {
  const photo: PhotoGround = { field: field ?? null }, shot = () => isPhotographed(mat);
  if (field !== null) usesGround(mat, field ? (field.tracks ? 2 : 1) : 0);
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const uniforms = {
    uGrTurf: { value: layerTex("turf") },
    uGrSoil: { value: layerTex("soil") },
    uGrRock: { value: layerTex("rock") },
    uGrBump: { value: Number(bump.toFixed(2)) },
    ...GROUND_SKY,
  };
  mat.onBeforeCompile = (shader, renderer) => {
    const far = !lowTier(); // read as each program is built: a quality change rebuilds it (engine/surface.ts)
    prev?.call(mat, shader, renderer);
    if (shot()) {
      Object.assign(shader.uniforms, GROUND_SKY);
      return photoGround(shader, photo, bump, { pars: SKY_PARS(2).replace("grFake = 1.0", "grFake = 0.45"), color: SKY_COLOR, light: SKY_LIGHT });
    }
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 splat;\nvarying vec3 vGrSplat;\nvarying vec3 vGrW;\nvarying float vGrUp;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvGrSplat = splat;\nvGrW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGrUp = normalize(mat3(modelMatrix) * objectNormal).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D uGrTurf; uniform sampler2D uGrSoil; uniform sampler2D uGrRock; uniform float uGrBump;
        varying vec3 vGrSplat; varying vec3 vGrW;
        vec2 grN = vec2(0.0); float grR = 0.95;
        ${SKY_PARS(far ? 2 : 1)}`,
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
          ${SKY_COLOR}
        }`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(grR, 0.5, 1.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4(grN.x, 0.0, grN.y, 0.0)).xyz);`,
      )
      .replace("#include <opaque_fragment>", `${SKY_LIGHT}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ""}|ground${lowTier() ? 1 : 2}|sky1`;
  return mat;
}

/**
 * Snow on the things that stand on the ground: thatch and shingle (only their upward faces) and grass blades.
 * The same uniform as the ground, so roofs whiten and thaw with it; no extra geometry or draws.
 */
export function frosted<T extends THREE.Material>(mat: T, blade = false): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uGrSnow = GROUND_SKY.uGrSnow;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFrostW;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 fw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            fw = instanceMatrix * fw;
          #endif
          vFrostW = (modelMatrix * fw).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGrSnow; varying vec3 vFrostW;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (uGrSnow > 0.001) {
          float fn = fract(sin(dot(floor(vFrostW.xz * 5.0), vec2(127.1, 311.7))) * 43758.5453);
          float cover = smoothstep(0.0, 0.7, uGrSnow) * ${blade ? "(0.5 + 0.3 * fn)" : "smoothstep(0.25, 0.6, normalize(cross(dFdx(vFrostW), dFdy(vFrostW))).y) * (0.72 + 0.2 * fn)"};
          diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, cover);
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ""}|frost${blade ? "b" : ""}`;
  return mat;
}
