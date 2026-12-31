import * as THREE from "three";
import { BRUSH_GLSL, brush } from "../engine/brush.ts";
import { GRASS_DENSITY, GRASS_METRES, type Gfx } from "../engine/gfx.ts";
import { GROUND_SKY } from "../engine/ground.ts";
import { GUST_GLSL, shared } from "../engine/kit.ts";
import { tag } from "../engine/tag.ts";
import type { Decal } from "../engine/fx.ts";
import { WIND_GLSL } from "../engine/wind.ts";
import { CoverWindow, emptyFloors, groundOf, layFloor, readLawn, SOWN, TILE, TILE_METRES, type Floors, type Ground, type Land, type Lawn, type Lore } from "./ground-cover.ts";

/**
 * The grass of the lands that have any (Medium and up): a sward of separate thin blades, each planted, bent, blown and
 * coloured by the graphics card from a hash of where it stands. The processor only lists which square patches of ground
 * are in view, once a frame, into a few short instance lists, one draw for each step of detail.
 *
 * Blades thin out with distance in one fixed order, each shrinking away before its turn, and those that stay grow as
 * much wider, so nothing pops; well before they are too thin to draw cleanly they take the colour and light of the
 * ground itself, so the far edge of the field cannot be seen.
 */

/** The full sward (blades to a square metre) before thinning, at density 1, and where thinning starts. */
const SWARD = 430;
const NEAR = 6;
const THIN = 1.45;
/** Share of the sward that still stands `d` metres from the eye. The shader's `share` is the same. */
export const standing = (d: number) => Math.min(1, (NEAR / Math.max(d, 0.01)) ** THIN);

/** Where each step of detail starts (m), how large its patches are, and how many cross-cuts a blade has. */
const STEPS = [
  { from: 0, size: 1, cuts: 3 }, { from: 5.5, size: 1, cuts: 2 }, { from: 8, size: 1, cuts: 2 }, { from: 11.5, size: 2, cuts: 2 }, { from: 16, size: 2, cuts: 1 },
  { from: 22, size: 4, cuts: 1 }, { from: 32, size: 4, cuts: 1 }, { from: 46, size: 8, cuts: 1 }, { from: 66, size: 8, cuts: 1 }, { from: 92, size: 8, cuts: 1 },
] as const;
export type Step = { from: number; size: number; cuts: number; blades: number };
/** The steps in use for a reach and a density; `fine` is false on Medium, whose blades are plain triangles sooner. */
export function stepsFor(reach: number, density: number, fine: boolean): Step[] {
  return STEPS.filter((s) => s.from < reach).map((s) => {
    const cuts = fine ? s.cuts : Math.min(s.cuts, 2, s.from > 10 ? 1 : 2);
    const blades = Math.ceil(SWARD * density * standing(s.from)) * s.size * s.size;
    return { from: s.from, size: s.size, cuts, blades };
  });
}
/** Flowers to a square metre at most, and how far off (m) they are drawn. */
const FLOWERS = 7;
const FLOWERS_TO = 16;
/** Leafy plants (fern, dock, reed): one place for each to a square metre, seven fronds of so many pairs of leaflets, out to so many metres. */
const FRONDS = 7;
const PLANTS_TO = 46;

/** One patch: `blades` in thinning order, spread over its square metres in turn so that any leading part covers all of it. */
function patchGeo(step: Step): THREE.InstancedBufferGeometry {
  const { size, cuts, blades } = step, metres = size * size, tips: number[] = [], at: number[] = [], idx: number[] = [];
  const levels = cuts === 3 ? [0, 0.34, 0.7] : cuts === 2 ? [0, 0.52] : [0];
  for (let b = 0; b < blades; b++) {
    const own = Math.floor(b / metres), m = b % metres, first = at.length / 4;
    for (const t of levels) for (const side of [-1, 1]) {
      tips.push(side, t, 0);
      at.push(own, m % size, Math.floor(m / size), 0);
    }
    tips.push(0, 1, 0);
    at.push(own, m % size, Math.floor(m / size), 0);
    for (let k = 0; k < cuts; k++) {
      const a = first + k * 2;
      if (k < cuts - 1) idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
      else idx.push(a, a + 1, a + 2);
    }
  }
  // a flower is a small six-petalled cup at the tip of one of the first few blades of its square metre
  if (step.from < FLOWERS_TO) for (let m = 0; m < metres; m++) for (let f = 0; f < FLOWERS; f++) {
    const first = at.length / 4;
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      tips.push(k ? Math.cos(a) : 0, k ? Math.sin(a) : 0, k ? 1 : 0);
      at.push(f, m % size, Math.floor(m / size), 1);
      if (k) idx.push(first, first + k, first + (k % 6) + 1);
    }
  }
  // a plant's frond is a rib with toothed leaflets either side; the shader draws it out into a fern, a dock or a reed
  if (step.from < PLANTS_TO) for (let m = 0, pairs = step.from < 10 ? 6 : step.from < 20 ? 3 : 2; m < metres; m++) for (let f = 0; f < FRONDS; f++) {
    const first = at.length / 4;
    for (let k = 0; k <= pairs; k++) tips.push(0, k / pairs, 0);
    for (let k = 0; k < pairs; k++) tips.push(-1, (k + 0.85) / pairs, 0, 1, (k + 0.85) / pairs, 0);
    for (let k = 0; k < pairs * 3 + 1; k++) at.push(f, m % size, Math.floor(m / size), 2);
    for (let k = 0; k < pairs; k++) idx.push(first + k, first + k + 1, first + pairs + 1 + k * 2, first + k, first + pairs + 2 + k * 2, first + k + 1);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tips), 3));
  g.setAttribute("aBlade", new THREE.BufferAttribute(new Uint16Array(at), 4));
  g.setIndex(at.length / 4 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
  g.instanceCount = 0;
  return g;
}

const VERT_PARS = /* glsl */ `
attribute vec4 aBlade;
attribute vec2 aCell;
uniform highp sampler2D uLawn;
uniform sampler2D uCover;
uniform vec4 uLawnAt;   // corner of the terrain grid (x, z) from the field's origin, metres to a step, grid columns
uniform vec4 uField;    // sward at full density, reach (m), rows of the terrain grid, metres a pixel covers at 1 m
uniform vec3 uEye;      // the camera, from the field's origin
uniform vec3 uOrigin;
uniform float uTime; uniform float uWind; uniform float uGrSnow; uniform float uGrWet;
uniform vec4 uPress[4]; uniform vec4 uPressTurn[4];
varying vec3 vBladeCol;
varying vec2 vBlade;    // how much light passes through here, how matt it is
${WIND_GLSL}${GUST_GLSL}${BRUSH_GLSL}
uvec3 gfHash(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 gfRand(ivec2 c, int n) { return vec3(gfHash(uvec3(uint(c.x + 32768), uint(c.y + 32768), uint(n)))) * (1.0 / 4294967295.0); }
struct Soil { float y; vec3 n; vec3 col; };
vec3 gfUnpack(float v) { return vec3(mod(v, 256.0), mod(floor(v / 256.0), 256.0), floor(v / 65536.0)) / 255.0; }
vec3 gfNormal(float v) { vec2 h = vec2(mod(v, 4096.0), floor(v / 4096.0)) / 2047.5 - 1.0; return vec3(h.x, sqrt(max(0.0, 1.0 - dot(h, h))), h.y); }
// the ground on the very triangle that is drawn at p
Soil gfSoil(vec2 p) {
  vec2 f = (p - uLawnAt.xy) / uLawnAt.z;
  ivec2 i = clamp(ivec2(floor(f)), ivec2(0), ivec2(int(uLawnAt.w), int(uField.z)) - 2);
  vec2 u = clamp(f - vec2(i), 0.0, 1.0);
  bool low = u.x + u.y <= 1.0;
  vec3 w = low ? vec3(1.0 - u.x - u.y, u.x, u.y) : vec3(u.x + u.y - 1.0, 1.0 - u.y, 1.0 - u.x);
  vec4 a = texelFetch(uLawn, low ? i : i + 1, 0), b = texelFetch(uLawn, i + ivec2(1, 0), 0), d = texelFetch(uLawn, i + ivec2(0, 1), 0);
  vec3 col = (gfUnpack(a.z) * w.x + gfUnpack(b.z) * w.y + gfUnpack(d.z) * w.z);
  return Soil(dot(w, vec3(a.x, b.x, d.x)), normalize(gfNormal(a.y) * w.x + gfNormal(b.y) * w.y + gfNormal(d.y) * w.z), col * col);
}
// what grows at p; nothing at all on a square that is bare, however green its neighbours are
vec4 gfCover(vec2 p) {
  int m = textureSize(uCover, 0).x - 1;
  vec2 s = p * 2.0;
  ivec2 own = ivec2(floor(s));
  if (texelFetch(uCover, own & m, 0).r <= 0.0) return vec4(0.0);
  vec2 q = s - 0.5; ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i);
  return mix(mix(texelFetch(uCover, i & m, 0), texelFetch(uCover, (i + ivec2(1, 0)) & m, 0), f.x),
             mix(texelFetch(uCover, (i + ivec2(0, 1)) & m, 0), texelFetch(uCover, (i + 1) & m, 0), f.x), f.y);
}
`;

/** Everything about a blade is settled here; the fragment shader only lights the colour it is given. */
const BLADE_VERT = /* glsl */ `
vec3 gfPos; vec3 objectNormal;
{
  int own = int(aBlade.x + 0.5), flower = int(aBlade.w + 0.5);
  ivec2 metre = ivec2(floor(aCell + 0.5)) + ivec2(aBlade.yz + 0.5);
  vec3 ra = gfRand(metre, own), rb = gfRand(metre, own + 4096);
  vec2 root = vec2(metre) + ra.xy;
  // tussocks: a blade belongs to the nearest of a few jittered centres, stands in toward it and leans out from it
  vec2 tg = root / 0.62 - 0.5; ivec2 ti = ivec2(floor(tg)); vec2 heart = root; float best = 9.0; vec3 clump = vec3(0.5);
  for (int k = 0; k < 4; k++) {
    ivec2 c = ti + ivec2(k & 1, k >> 1);
    vec3 r = gfRand(c, 9001);
    vec2 h = (vec2(c) + 0.5 + (r.xy - 0.5) * 0.7) * 0.62;
    float d = distance(h, root);
    if (d < best) { best = d; heart = h; clump = vec3(r.z, fract(r.z * 17.0), fract(r.z * 71.0)); }
  }
  root = mix(root, heart, 0.24 * ra.z);
  vec3 plantA = vec3(0.0), plantB = plantA;
  if (flower == 2) {
    plantA = gfRand(metre, 5001); plantB = gfRand(metre, 5002);
    heart = root = vec2(metre) + plantA.xy;
  }
  vec4 grown = gfCover(root);
  Soil soil = gfSoil(root);
  vec3 foot = vec3(root.x, soil.y, root.y);
  float away = distance(foot, uEye), reach = uField.y;
  // thinning: every blade has its own place in the order, and shrinks into the ground before its turn
  float share = min(1.0, pow(${NEAR.toFixed(1)} / max(away, 0.01), ${THIN.toFixed(2)}));
  float order = (float(own) + rb.x) / uField.x;
  float up = clamp((share - order) / (0.22 * share), 0.0, 1.0) * step(rb.y * 0.999, grown.r) * (1.0 - smoothstep(reach * 0.72, reach * 0.98, away));
  float melt = smoothstep(reach * 0.22, reach * 0.8, away);
  // kinds: broad leaves, dry stalks, seed heads, flowers in drifts of one colour
  float broad = step(rb.z, grown.b * 0.85) * step(0.35, clump.y), wild = grown.a;
  vec3 patchR = gfRand(ivec2(floor((root + 3.0 * sin(root.yx * 0.31)) / 9.0)), 77);
  float blooms = step(fract(rb.z * 7.0 + 0.13), (wild - 0.25) * 1.5) * step(0.38, patchR.x) * step(float(own), ${(FLOWERS - 0.5).toFixed(1)}) * (1.0 - smoothstep(${(FLOWERS_TO - 5).toFixed(1)}, ${(FLOWERS_TO - 0.5).toFixed(1)}, away));
  float seedy = (1.0 - blooms) * step(fract(rb.z * 13.0 + 0.4), wild * 0.16);
  float dry = max(step(fract(rb.x * 31.0), 0.045 + 0.07 * wild), seedy);
  broad *= (1.0 - seedy) * (1.0 - blooms);
  float tall = grown.g * (0.55 + 0.75 * ra.z) * mix(0.72, 1.3, clump.x) * mix(1.0, 0.62, broad) * (1.0 + 0.45 * seedy + 0.35 * dry * (1.0 - seedy));
  tall = mix(tall, max(tall, 0.2) * 1.15, blooms);
  if (flower == 1) up *= blooms;
  float reed = step(0.56, grown.g), fern = (1.0 - reed) * step(plantB.x, 0.62);
  if (flower == 2) {
    up = step(plantA.z, grown.r * max(0.62 * smoothstep(0.25, 0.75, grown.b), 0.5 * reed)) * (1.0 - smoothstep(30.0, ${PLANTS_TO.toFixed(1)}, away));
    tall = mix(mix(0.36, 0.62, fern), 1.25, reed) * (0.7 + 0.45 * plantB.y) * (0.75 + 0.4 * ra.y);
  }
  // tells on the ground must be read: the sward lies flat inside them
  for (int k = 0; k < 4; k++) if (uPress[k].z > 0.0) {
    vec2 q = root - uPress[k].xy; q = vec2(q.x * uPressTurn[k].x - q.y * uPressTurn[k].y, q.x * uPressTurn[k].y + q.y * uPressTurn[k].x) / uPress[k].zw;
    up *= 1.0 - uPressTurn[k].z * (1.0 - smoothstep(0.92, 1.12, mix(length(q), max(abs(q.x), abs(q.y)), uPressTurn[k].w)));
  }
  // nothing left of it (most blades, far out): every corner in one place draws nothing, and the rest need not be worked out
  if (up <= 0.0) { gfPos = foot; objectNormal = soil.n; vBladeCol = vec3(0.0); vBlade = vec2(0.0); } else {
  tall *= up;
  // where it leans: out of its tussock, each tussock with a mind of its own, then the wind and whoever wades through
  float turn = ra.x * 41.0, spin = clump.y * 6.2832;
  vec2 face = vec2(cos(turn), sin(turn));
  vec2 lean = normalize((root - heart) / 0.3 + vec2(cos(spin), sin(spin)) * 0.7 + face * 0.8 + 1e-3) * mix(0.12, 0.75, rb.y * rb.y * 0.6 + 0.4 * clump.z) * mix(1.0, 1.9, broad);
  if (flower == 2) {
    float a = (float(own) + 0.55 * ra.x + plantB.z) * ${((Math.PI * 2) / FRONDS).toFixed(5)};
    face = vec2(cos(a), sin(a));
    lean = face * mix(mix(0.95, 1.5, fern) * (0.6 + 0.8 * ra.z), 0.1 + 0.3 * ra.z, reed);
  }
  vec2 wide = foot.xz + uOrigin.xz;
  float front = vFront(wide, uTime), give = mix(1.0, 0.35, broad);
  lean += VWIND * give * (0.24 * vLean(wide, uTime, front, uWind) + (0.03 + 0.1 * front) * min(uWind, 2.0) * sin(uTime * 6.3 + rb.x * 6.2832 + wide.x * 0.9));
  vec3 push = vBrush(foot + uOrigin + vec3(0.0, 0.1, 0.0), 0.6, uTime);
  lean += push.xz * 3.2;
  // a bow that keeps its length however far it is pushed
  vec3 tip = tall * vec3(lean.x, 1.0, lean.y) / sqrt(1.0 + dot(lean, lean)), knee = tall * vec3(lean.x * 0.22, 0.62, lean.y * 0.22);
  float t = flower == 1 ? 1.0 : position.y;
  vec3 along = 2.0 * (1.0 - t) * knee + 2.0 * t * (tip - knee) + vec3(0.0, 1e-4, 0.0);
  vec3 toEye = normalize(uEye - foot);
  vec2 across = normalize(vec2(toEye.z, -toEye.x) + 1e-4);
  // a blade seen edge on would be thinner than a pixel, so each turns a little toward the eye
  face = normalize(face + across * sign(dot(face, across) + 1e-4) * 0.75);
  float px = away * uField.w;
  float broadness = max((0.0052 + 0.0042 * rb.z) * mix(1.0, 3.4, broad) * mix(1.0, 0.6, max(seedy, blooms)) * pow(${SWARD.toFixed(1)} / uField.x, 0.6) * pow(share, -0.72), px * 0.56);
  float taper = broad > 0.5 ? sqrt(max(0.0, 1.0 - t)) * (0.45 + 1.7 * t) : 1.0 - pow(t, 1.8);
  if (seedy > 0.5) taper = t > 0.6 && t < 0.9 ? 2.4 : taper;
  float half_ = broadness * taper * smoothstep(0.0, 0.25, up);
  gfPos = foot - vec3(0.0, 0.015, 0.0) + 2.0 * (1.0 - t) * t * knee + t * t * tip + vec3(face.x, 0.0, face.y) * position.x * half_ * float(flower == 0);
  // light: the blade's own rounded face up close, the ground's further off, so that a far field is calm
  vec3 n = normalize(cross(vec3(face.x, 0.0, face.y), along));
  n *= sign(dot(n, toEye) + 1e-5);
  n = normalize(n + vec3(face.x, 0.0, face.y) * position.x * 0.55 * float(flower == 0));
  objectNormal = normalize(mix(n, soil.n, mix(0.5, 1.0, melt)));
  // colour: out of the painted ground, dark in the thick of it at the foot, clear green or straw at the tip
  vec3 earth = soil.col * vec3(1.03, 1.0, 0.92);
  float light = dot(earth, vec3(0.3, 0.6, 0.1)), sweep = 0.5 + 0.3 * sin(wide.x * 0.19 + wide.y * 0.11) + 0.2 * sin(wide.y * 0.31 - wide.x * 0.07);
  vec3 green = mix(vec3(0.62, 1.32, 0.34), vec3(1.25, 1.3, 0.36), clamp(sweep * 0.6 + clump.x * 0.55 - 0.1, 0.0, 1.0));
  green = mix(green, vec3(0.5, 1.28, 0.42), broad);
  vec3 blade = mix(earth, max(light, 0.045) * green, 0.72) * (0.82 + 0.36 * clump.z) * (0.9 + 0.2 * ra.z);
  blade = mix(blade, max(light, 0.06) * vec3(2.3, 1.75, 0.82), dry * 0.8);
  float deep = mix(0.3, 0.62, max(1.0 - grown.r, 0.4 * smoothstep(12.0, 26.0, away)));
  vec3 col = blade * mix(deep, 1.42, t * (0.55 + 0.45 * t));
  // the wind turns the blades over and shows their paler backs: a gust is a band of light running through the meadow
  col *= mix(vec3(1.0), 0.95 + vec3(0.62, 0.58, 0.44) * front * min(uWind, 1.2), t * 0.9);
  col = mix(col, earth * mix(0.84, 1.12, t), melt);
  float thin = mix(0.95, 0.35, melt) * t;
  if (flower == 1) {
    vec3 petal = patchR.y < 0.34 ? vec3(0.62, 0.56, 0.45) : patchR.y < 0.62 ? vec3(0.62, 0.36, 0.035) : patchR.y < 0.84 ? vec3(0.24, 0.17, 0.42) : vec3(0.46, 0.09, 0.035);
    col = position.z > 0.5 ? petal * (0.8 + 0.4 * ra.y) : mix(vec3(0.42, 0.24, 0.03), petal * 0.4, step(0.62, patchR.y));
    vec3 axis = normalize(vec3(lean.x, 1.5, lean.y) + 0.8 * toEye), e1 = normalize(cross(axis, vec3(0.3, 0.1, 1.0))), e2 = cross(axis, e1);
    float r = max(0.014 + 0.011 * ra.y, px * 0.9) * smoothstep(0.0, 0.4, up);
    gfPos += (e1 * position.x + e2 * position.y) * r + axis * position.z * r * 0.35;
    objectNormal = normalize(axis + 0.4 * (e1 * position.x + e2 * position.y));
    thin = 0.5;
  }
  if (flower == 2) {
    vec2 side = vec2(-lean.y, lean.x) / max(length(lean), 1e-3);
    float shape = mix(mix(sqrt(t) * (1.0 - t * t) * 1.5, sin(3.1416 * pow(t, 0.62)), fern), 1.0 - 0.9 * t * t, reed);
    float out_ = position.x * tall * (1.0 - 0.4 * fern * step(0.84, plantB.y)) * mix(mix(0.26, 0.23, fern), 0.012, reed) * shape;
    gfPos += vec3(side.x, 0.0, side.y) * out_ - vec3(0.0, 0.35 * abs(out_), 0.0);
    n = normalize(cross(vec3(side.x, 0.0, side.y), -along) + 1e-4);
    n *= sign(n.y + 1e-4);
    objectNormal = normalize(mix(n + vec3(side.x, 0.0, side.y) * position.x * 0.4, soil.n, 0.25 + 0.5 * melt));
    vec3 leaf = mix(mix(vec3(0.62, 1.22, 0.5), vec3(0.95, 1.35, 0.34), fern), vec3(0.9, 1.2, 0.42), reed);
    leaf = mix(leaf, vec3(1.25, 0.86, 0.36), fern * step(0.84, plantB.y) * (0.1 + 0.45 * ra.x)); // the odd fern turned, frond by frond
    col = max(light, 0.05) * leaf * (0.75 + 0.5 * plantB.y) * mix(0.38, 1.35, t) * (0.86 + 0.28 * abs(position.x));
    col = mix(col, earth, melt * 0.6);
    thin = 0.6 * t;
  }
  col *= 1.0 - 0.26 * uGrWet * (1.0 - 0.6 * t);
  col = mix(col, vec3(0.56, 0.6, 0.73) * (0.75 + 0.3 * t), smoothstep(0.0, 0.7, uGrSnow) * (0.35 + 0.45 * t) * (0.7 + 0.3 * ra.y));
  vBladeCol = col;
  vBlade = vec2(thin, melt);
  }
}`;

/** Light through a thin blade: full in the face of a low sun, a little from behind at any hour. Shadows are already in directLight. */
const THROUGH = /* glsl */ `
void RE_Direct_Blade( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float into = saturate( dot( - geometryViewDir, directLight.direction ) ), far_ = saturate( 0.35 - 0.65 * dot( geometryNormal, directLight.direction ) );
  into *= into; into *= into;
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3( 0.42, 0.36, 0.13 ) * vBlade.x * ( 1.9 * into + 0.55 * far_ );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Blade
`;

type Look = Record<string, THREE.IUniform>;
function bladeMaterial(uniforms: Look) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.DoubleSide });
  mat.name = "grass";
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const swap = (text: string, find: string, to: string) => {
      if (!text.includes(find)) throw new Error(`grass: three's shader no longer contains "${find}"`);
      return text.replace(find, to);
    };
    let v = swap(shader.vertexShader, "#include <common>", "#include <common>\n" + VERT_PARS);
    v = swap(v, "#include <beginnormal_vertex>", BLADE_VERT);
    shader.vertexShader = swap(v, "#include <begin_vertex>", "vec3 transformed = gfPos;");
    let f = swap(shader.fragmentShader, "#include <common>", "#include <common>\nvarying vec3 vBladeCol; varying vec2 vBlade; uniform float uGrWet;");
    // a sward shades itself: a lone flat blade would throw the whole sky back and look frosted
    f = swap(f, "#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nfloat gfShine = mix(0.2, 0.8, uGrWet); material.specularColor *= gfShine; material.specularColorBlended *= gfShine; material.specularF90 *= gfShine;");
    f = swap(f, "#include <color_fragment>", "diffuseColor.rgb = vBladeCol;");
    f = swap(f, "#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor - 0.3 * uGrWet, 0.96, vBlade.y);");
    f = swap(f, "#include <lights_physical_pars_fragment>", "#include <lights_physical_pars_fragment>\n" + THROUGH);
    // both faces of a blade are lit alike
    shader.fragmentShader = swap(f, "#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"));
  };
  mat.customProgramCacheKey = () => "grass-field";
  return mat;
}

const packColour = (r: number, g: number, b: number) => {
  const c = (v: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255);
  return c(r) + c(g) * 256 + c(b) * 65536;
};
/** The terrain as a small float picture: height, normal, colour. */
function lawnTexture(l: Lawn) {
  const n = l.nx * l.nz, out = new Float32Array(n * 4), half = (v: number) => Math.round((v + 1) * 2047.5);
  for (let i = 0; i < n; i++) {
    out[i * 4] = l.pos[i * 3 + 1];
    out[i * 4 + 1] = half(l.nor[i * 3]) + half(l.nor[i * 3 + 2]) * 4096;
    out[i * 4 + 2] = packColour(l.col[i * 3], l.col[i * 3 + 1], l.col[i * 3 + 2]);
    out[i * 4 + 3] = l.splat[i * 3];
  }
  const t = new THREE.DataTexture(out, l.nx, l.nz, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

/** Everything in a land's finished meshes that lies on its ground and is flat enough to stand on. */
export function readFloors(root: THREE.Object3D, lawn: Lawn): Floors {
  const floors = emptyFloors(lawn), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh, mat = m.material as THREE.Material;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(mat) || mat.transparent) return;
    if (["terrain", "foliage", "water", "fx", "sky"].includes(m.userData.cat as string)) return;
    const p = m.geometry.getAttribute("position"), index = m.geometry.index;
    if (!p) return;
    for (let i = 0, n = index ? index.count : p.count; i + 2 < n; i += 3) {
      const at = (k: number, v: THREE.Vector3) => v.fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
      at(0, a);
      at(1, b);
      at(2, c);
      layFloor(floors, lawn, a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  });
  return floors;
}

type Settled = { land: Land; lawn: THREE.DataTexture; origin: THREE.Vector3 };

export class GrassField {
  readonly root = new THREE.Group();
  /** a field is drawn in this land on these settings, so the older tufts can stay away */
  active = false;
  private readonly settled = new WeakMap<THREE.Object3D, Settled | null>();
  private readonly lore = new Map<string, Lore>();
  private now: Settled | null = null;
  private window: CoverWindow | null = null;
  private meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[] = [];
  private lists: Int16Array[] = [];
  private steps: Step[] = [];
  private key = "";
  private readonly frustum = new THREE.Frustum();
  private readonly m = new THREE.Matrix4();
  private readonly at: Ground = { y: 0, up: 1, turf: 0, r: 0, g: 0, b: 0 };
  private readonly u = {
    uLawn: { value: null as THREE.Texture | null },
    uCover: { value: null as THREE.Texture | null },
    uLawnAt: { value: new THREE.Vector4() },
    uField: { value: new THREE.Vector4() },
    uEye: { value: new THREE.Vector3() },
    uOrigin: { value: new THREE.Vector3() },
    uPress: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uPressTurn: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uTime: shared.time,
    uWind: shared.wind,
    uBrush: brush.at,
    uStir: brush.stir,
    uGrSnow: GROUND_SKY.uGrSnow,
    uGrWet: GROUND_SKY.uGrWet,
  };
  private readonly material = bladeMaterial(this.u as unknown as Look);

  constructor() {
    this.root.name = "grass-field";
    tag(this.root, "foliage", "shared");
  }

  /** What only a land's builder knows about it. Call before the land is first seen. */
  know(zone: string, lore: Lore) {
    this.lore.set(zone, lore);
  }

  /** Ground was dug, filled or built on between these corners (everywhere, if none are given): the grass there is worked out afresh. */
  changed(minX = -1e4, minZ = -1e4, maxX = 1e5, maxZ = 1e4) {
    if (!this.window || !this.now) return;
    if (maxX - minX > 200) this.window.enter(this.now.land);
    else this.window.forget(minX, minZ, maxX, maxZ);
  }

  private settle(zone: string, root: THREE.Object3D, blocks: Land["blocks"]): Settled | null {
    let s = this.settled.get(root);
    if (s !== undefined) return s;
    const mesh = root.getObjectByName("terrain") as THREE.Mesh | undefined, lawn = mesh ? readLawn(mesh.geometry) : null;
    s = lawn && {
      land: { id: zone, lawn, blocks, lore: this.lore.get(zone) ?? {}, floors: readFloors(root, lawn) },
      lawn: lawnTexture(lawn),
      // blades are placed from a nearby corner, so that a land far out on the map keeps its millimetres
      origin: new THREE.Vector3(Math.floor((lawn.x0 + (lawn.nx * lawn.step) / 2) / 256) * 256, 0, 0),
    };
    this.settled.set(root, s);
    if (s) mesh!.geometry.addEventListener("dispose", () => s!.lawn.dispose());
    return s;
  }

  private rebuild(g: Gfx, fine: boolean) {
    for (const m of this.meshes) {
      m.geometry.dispose();
      this.root.remove(m);
    }
    const reach = GRASS_METRES[g.grass], density = GRASS_DENSITY[g.grass], size = reach > 62 ? 512 : 256;
    this.steps = stepsFor(reach, density, fine);
    this.lists = this.steps.map(() => new Int16Array(1024 * 2));
    this.meshes = this.steps.map((s, i) => {
      const geo = patchGeo(s), cells = new THREE.InstancedBufferAttribute(this.lists[i], 2).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("aCell", cells);
      const m = new THREE.Mesh(geo, this.material);
      m.frustumCulled = false; // patches are culled one by one
      m.receiveShadow = true;
      m.raycast = () => {};
      m.name = "grass " + s.from;
      this.root.add(m);
      return m;
    });
    if (this.window?.size !== size) {
      this.u.uCover.value?.dispose();
      this.window = new CoverWindow(size);
      const t = new THREE.DataTexture(this.window.bytes, size, size, THREE.RGBAFormat);
      t.needsUpdate = true;
      this.u.uCover.value = t;
      this.now = null;
    }
    this.u.uField.value.x = SWARD * density;
    this.u.uField.value.y = reach;
  }

  /** Once a frame, before drawing. `low` draws none. `pixels` is the height of the picture. */
  update(zone: string, root: THREE.Object3D | undefined, blocks: Land["blocks"], g: Gfx, tier: "low" | "medium" | "high", camera: THREE.PerspectiveCamera, pixels: number, tells: readonly Decal[]) {
    const s = tier !== "low" && g.grass > 0 && SOWN[zone] && root ? this.settle(zone, root, blocks) : null;
    this.active = !!s;
    if (!s) {
      // the blades are put away, not the root: whoever hides the whole field must find it still hidden
      for (const m of this.meshes) m.visible = false;
      return;
    }
    const key = g.grass + tier;
    if (key !== this.key) this.rebuild(g, tier === "high");
    this.key = key;
    const window = this.window!, u = this.u;
    if (s !== this.now) {
      this.now = s;
      window.enter(s.land);
      u.uLawn.value = s.lawn;
      const l = s.land.lawn;
      u.uLawnAt.value.set(l.x0 - s.origin.x, l.z0 - s.origin.z, l.step, l.nx);
      u.uField.value.z = l.nz;
      this.root.position.copy(s.origin);
      u.uOrigin.value.copy(s.origin);
    }
    camera.updateMatrixWorld();
    const eye = u.uEye.value.setFromMatrixPosition(camera.matrixWorld), reach = u.uField.value.y;
    const near = window.step(eye.x, eye.z, 26, 2);
    if (near) {
      const t = u.uCover.value!;
      window.take((start, count) => t.addUpdateRange(start, count));
      t.needsUpdate = true;
    }
    u.uField.value.w = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, pixels));
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.list(eye, reach, s.origin);
    this.press(tells, s.origin);
    eye.sub(s.origin);
  }

  private readonly counts: number[] = [];
  private eyeX = 0;
  private eyeY = 0;
  private eyeZ = 0;
  /** Lists the patches in view, near ones first, each in the coarsest step that still holds all its blades. */
  private list(eye: THREE.Vector3, reach: number, origin: THREE.Vector3) {
    this.eyeX = eye.x;
    this.eyeY = eye.y;
    this.eyeZ = eye.z;
    for (let i = 0; i < this.steps.length; i++) this.counts[i] = 0;
    const cx = Math.floor(eye.x / TILE_METRES), cz = Math.floor(eye.z / TILE_METRES), rings = Math.ceil(reach / TILE_METRES);
    for (let r = 0; r <= rings; r++)
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : Math.max(1, r * 2)) if (this.window!.has(cx + i, cz + j)) this.patch((cx + i) * TILE_METRES, (cz + j) * TILE_METRES, 3, reach, origin);
    this.meshes.forEach((m, i) => {
      const n = this.counts[i];
      m.visible = n > 0;
      m.geometry.instanceCount = n;
      if (n) m.geometry.getAttribute("aCell").needsUpdate = true;
    });
  }
  /** One square of ground 1 << k metres across: skipped, listed, or split in four. */
  private patch(x: number, z: number, k: number, reach: number, origin: THREE.Vector3) {
    const w = this.window!, size = 1 << k, sx = x * 2, sz = z * 2;
    if (!w.most[k][w.cell(k, sx, sz)]) return;
    const tile = w.cell(3, sx, sz) * 2, lo = w.span[tile], hi = w.span[tile + 1];
    const dx = Math.max(0, x - this.eyeX, this.eyeX - x - size), dz = Math.max(0, z - this.eyeZ, this.eyeZ - z - size), dy = Math.max(0, lo - this.eyeY, this.eyeY - hi);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > reach) return;
    const mx = x + size / 2, mz = z + size / 2;
    // the height of the patch itself, not of its whole tile, or a hillside would keep far too much
    const my = k > 2 ? (lo + hi) / 2 : groundOf(this.now!.land.lawn, mx, mz, this.at).y + 0.4, round = k > 2 ? size * 0.71 + (hi - lo) / 2 : size * (0.71 + 0.35) + 0.6;
    for (const p of this.frustum.planes) if (p.normal.x * mx + p.normal.y * my + p.normal.z * mz + p.constant < -round) return;
    let step = this.steps.length - 1;
    while (step > 0 && this.steps[step].from > d) step--;
    if (this.steps[step].size < size) {
      const half = size / 2, a = this.eyeX > mx ? half : 0, b = this.eyeZ > mz ? half : 0;
      this.patch(x + a, z + b, k - 1, reach, origin);
      this.patch(x + half - a, z + b, k - 1, reach, origin);
      this.patch(x + a, z + half - b, k - 1, reach, origin);
      this.patch(x + half - a, z + half - b, k - 1, reach, origin);
      return;
    }
    while (step > 0 && this.steps[step].size > size) step--;
    const list = this.lists[step], n = this.counts[step];
    if (n * 2 >= list.length) return;
    list[n * 2] = x - origin.x;
    list[n * 2 + 1] = z - origin.z;
    this.counts[step] = n + 1;
  }

  private readonly near: Decal[] = [];
  /** How soon a tell gets its pressed grass: the nearest first, and a mark that warns of nothing (the lock ring) last. */
  private far = ({ mesh }: Decal) => Math.hypot(mesh.position.x - this.eyeX, mesh.position.z - this.eyeZ) + (mesh.userData.quiet ? 1e4 : 0);

  /** Four tells at once; each presses the sward down as it appears and lets it rise after. */
  private press(tells: readonly Decal[], origin: THREE.Vector3) {
    const { uPress, uPressTurn } = this.u, near = this.near;
    near.length = 0;
    for (const d of tells) {
      if (!d.mesh.visible) continue;
      const at = this.far(d);
      let i = near.length;
      while (i > 0 && this.far(near[i - 1]) > at) i--;
      if (i > 3) continue;
      for (let k = Math.min(3, near.length); k > i; k--) near[k] = near[k - 1];
      near[i] = d;
    }
    let n = 0;
    for (const { mesh: t, mat } of near) {
      uPress.value[n].set(t.position.x - origin.x, t.position.z - origin.z, Math.max(0.05, t.scale.x), Math.max(0.05, t.scale.z));
      uPressTurn.value[n++].set(Math.cos(t.rotation.y), Math.sin(t.rotation.y), 0.88 * Math.min(1, mat.uniforms.uA.value), mat.uniforms.uShape.value === 2 ? 1 : 0);
    }
    for (; n < 4; n++) uPress.value[n].z = 0;
  }

  /** Triangles sent this frame, for the tests and the developer overlay. */
  get load() {
    return this.meshes.reduce((sum, m, i) => sum + (m.geometry.index!.count / 3) * (this.counts[i] ?? 0), 0);
  }

  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    this.u.uCover.value?.dispose();
    this.now?.lawn.dispose();
    this.material.dispose();
  }
}
export { TILE };
