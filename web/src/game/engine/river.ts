/**
 * WATER-01 / Painted Dusk Q6: the face of Hearthfen's creek and river.
 *
 * One mesh and one draw call for every stretch of running water. Each vertex knows how deep the water is there and which
 * way it runs, so the shader can let the bed show in the shallows, lace the waterline with foam, break white where the
 * bed falls away, and carry its ripples round the bends. The sky, the far bank and the low sun are mirrored by
 * calculation, not by drawing the world twice, so phones get the same water.
 *
 * It draws and nothing more: where a player can walk, and how wading slows them, are still the terrain's to say.
 */
import * as THREE from "three";
import type { WATER } from "./kit.ts";
import { type Ford, STONES } from "./ford.ts";
import { tag } from "./tag.ts";

/** Rings on the water at one time. */
export const RINGS = 8;
/** Seconds a ring lasts. */
export const RING_LIFE = 2.6;

export type Course = {
  pts: readonly (readonly [number, number])[];
  /** metres of water over the middle of the bed */
  depth: number;
  /** half the width drawn: a little past the waterline, which the depth finds for itself */
  half: number;
  /** strips from bank to bank */
  strips: number;
  /** metres a second */
  speed: number;
  /** how much of the water is left at a place, for a creek that ends inside a river; 1 when absent */
  keep?: (x: number, z: number) => number;
};

/** A row of bridge piers standing in the stream, evenly spaced along x. */
export type Piers = { x: number; z: number; gap: number; count: number };

export type Station = { x: number; y: number; z: number; /** the way the water runs */ tx: number; tz: number; /** metres down the course */ along: number };

/** The middle of a course: where its face stands and which way it runs at each point. */
export function stations(c: Course, heightAt: (x: number, z: number) => number): Station[] {
  let along = 0;
  return c.pts.map(([x, z], i) => {
    const [ax, az] = c.pts[Math.max(0, i - 1)];
    const [bx, bz] = c.pts[Math.min(c.pts.length - 1, i + 1)];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    if (i) along += Math.hypot(x - c.pts[i - 1][0], z - c.pts[i - 1][1]);
    return { x, y: heightAt(x, z) + c.depth, z, tx: (bx - ax) / l, tz: (bz - az) / l, along };
  });
}

/** The middle of a course so many metres down it, between stations too. */
export function downstream(line: readonly Station[], along: number): Station {
  let i = 1;
  while (i < line.length - 1 && line[i].along < along) i++;
  const a = line[i - 1], b = line[i], k = Math.min(1, Math.max(0, (along - a.along) / (b.along - a.along || 1)));
  const mix = (p: number, q: number) => p + (q - p) * k;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), tx: mix(a.tx, b.tx), tz: mix(a.tz, b.tz), along };
}

/**
 * Every course in one geometry. `uv` is metres across and along; `aFlow` the way it runs; `aBed` is depth in metres,
 * how white it breaks (0..1), and how much of it is there.
 */
export function riverGeometry(courses: readonly Course[], heightAt: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], flow: number[] = [], bed: number[] = [], speed: number[] = [], idx: number[] = [];
  for (const c of courses) {
    const line = stations(c, heightAt);
    const base = pos.length / 3;
    line.forEach((s, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      const fall = Math.max(0, a.y - b.y) / Math.max(0.5, b.along - a.along);
      const white = Math.min(1, Math.max(0, (fall - 0.05) / 0.3));
      for (let k = 0; k <= c.strips; k++) {
        const w = (k / c.strips) * 2 - 1;
        // strips are narrower toward the banks, where the depth changes
        const across = Math.sign(w) * (1 - (1 - Math.abs(w)) ** 1.35) * c.half;
        const x = s.x - s.tz * across, z = s.z + s.tx * across;
        pos.push(x, s.y, z);
        uv.push(across, s.along);
        flow.push(s.tx, s.tz);
        bed.push(s.y - heightAt(x, z), white, (Math.abs(w) === 1 ? 0 : 1) * (c.keep?.(x, z) ?? 1));
        speed.push(c.speed);
      }
      if (i === line.length - 1) return;
      for (let k = 0; k < c.strips; k++) {
        const v = base + i * (c.strips + 1) + k, n = v + c.strips + 1;
        idx.push(v, v + 1, n, v + 1, n + 1, n);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 2));
  g.setAttribute("aBed", new THREE.Float32BufferAttribute(bed, 3));
  g.setAttribute("aSpeed", new THREE.Float32BufferAttribute(speed, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export class River {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshPhongMaterial;
  private rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 99, 0));
  private next = 0;
  private rain = { value: 0 };
  private courses: { line: Station[]; course: Course; far: number }[];
  /** the ground under the water, and beside it */
  readonly bedAt: (x: number, z: number) => number;

  constructor(parent: THREE.Object3D, courses: readonly Course[], piers: Piers, ripples: THREE.Texture, shared: typeof WATER, heightAt: (x: number, z: number) => number, ford?: Ford) {
    this.bedAt = heightAt;
    this.courses = courses.map((course) => ({ course, line: stations(course, heightAt), far: course.half + 6 }));
    this.material = new THREE.MeshPhongMaterial({
      color: 0xffffff, specular: 0x000000, shininess: 10, transparent: true, depthWrite: false,
      normalMap: ripples, normalScale: new THREE.Vector2(0.001, 0.001), // sampled by the code below; the light sees flat water
    });
    const own = {
      uRing: { value: this.rings },
      uRain: this.rain,
      uFord: { value: ford ? new THREE.Vector3(ford.at.x, ford.at.z, ford.at.r) : new THREE.Vector3(0, 0, -1) },
      uStone: { value: Array.from({ length: STONES }, (_, i) => { const s = ford?.stones[i]; return s ? new THREE.Vector4(s.x, s.z, s.r, s.top) : new THREE.Vector4(0, 0, 0, 0); }) },
      uPiers: { value: new THREE.Vector4(piers.x, piers.z, piers.gap, piers.count) },
    };
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, own);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", VERTEX_HEAD).replace("#include <begin_vertex>", VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", FRAGMENT_HEAD)
        .replace("#include <color_fragment>", FRAGMENT_TINT)
        .replace("#include <opaque_fragment>", FRAGMENT_FACE);
    };
    this.material.customProgramCacheKey = () => "river3";
    this.mesh = tag(new THREE.Mesh(riverGeometry(courses, heightAt), this.material), "water");
    this.mesh.name = "river";
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;
    parent.add(this.mesh);
  }

  /** How high the drawn water stands at a place, or null where the ground is above it. */
  faceAt(x: number, z: number): number | null {
    let top: number | null = null;
    for (const { line, course, far } of this.courses) {
      let near = far * far, y = 0;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z;
        const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        const off = (a.x + dx * k - x) ** 2 + (a.z + dz * k - z) ** 2;
        if (off < near) { near = off; y = a.y + (b.y - a.y) * k; }
      }
      if (near > course.half ** 2 || (course.keep?.(x, z) ?? 1) < 0.5 || y - this.bedAt(x, z) < 0.06) continue;
      if (top === null || y > top) top = y;
    }
    return top;
  }

  /** The middle of whichever course runs by a place, and how far down it that is. */
  courseBy(x: number, z: number): { line: readonly Station[]; along: number; speed: number } {
    let best = { line: this.courses[0].line as readonly Station[], along: 0, speed: this.courses[0].course.speed }, near = Infinity;
    for (const { line, course } of this.courses) for (const s of line) {
      const off = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (off < near) { near = off; best = { line, along: s.along, speed: course.speed }; }
    }
    return best;
  }

  /** A ring spreads from here, already `out` metres wide; `strength` 1 is a leaping fish. The oldest makes way. */
  ring(x: number, z: number, strength: number, out = 0) {
    this.rings[this.next].set(x, z, Math.max(0, out - 0.12) / 0.85, strength);
    this.next = (this.next + 1) % RINGS;
  }

  /** Rings still spreading. */
  live() {
    return this.rings.filter((r) => r.z < RING_LIFE).length;
  }

  update(dt: number, rain: number) {
    for (const r of this.rings) r.z = Math.min(99, r.z + dt);
    this.rain.value = rain;
  }
}

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute vec2 aFlow; attribute vec3 aBed; attribute float aSpeed;
varying vec3 vRPos; varying vec2 vRUv; varying vec2 vRFlow; varying vec3 vRBed; varying float vRSpeed;`;

const VERTEX_BODY = /* glsl */ `#include <begin_vertex>
vRPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRUv = uv; vRFlow = aFlow; vRBed = aBed; vRSpeed = aSpeed;`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
varying vec3 vRPos; varying vec2 vRUv; varying vec2 vRFlow; varying vec3 vRBed; varying float vRSpeed;
uniform float uWTime; uniform vec3 uWSun; uniform vec3 uWSunCol; uniform vec3 uWZenith;
uniform vec4 uRing[${RINGS}]; uniform float uRain; uniform vec4 uPiers;
uniform vec3 uFord; uniform vec4 uStone[${STONES}];
float rHash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }`;

/** The water's own colour, before the light: silt over a near bed, bottle green over a far one. */
const FRAGMENT_TINT = /* glsl */ `#include <color_fragment>
// the bank is not ruled with a straight edge: stones and roots push the shallows about
vec2 rBank = texture2D(normalMap, vRPos.xz * 0.115).xy * 2.0 - 1.0, rNook = texture2D(normalMap, vRPos.zx * 0.43 + 0.3).xy * 2.0 - 1.0;
float rBed = vRBed.x + (rBank.x * 0.22 + rNook.y * 0.12) * smoothstep(0.8, 0.1, vRBed.x);
// a ford's stones: a thin sheet slides over those that lie awash, and the stream breaks in a collar round every one
float rCollar = 0.0;
if (distance(vRPos.xz, uFord.xy) < uFord.z) {
  vec2 rRun = normalize(vRFlow);
  for (int i = 0; i < ${STONES}; i++) {
    vec4 s = uStone[i];
    vec2 d = vRPos.xz - s.xy;
    float down = dot(d, rRun), side = abs(dot(d, vec2(-rRun.y, rRun.x))), gap = length(d) - s.z;
    if (s.w < 0.0) rBed = mix(-s.w, rBed, smoothstep(-0.05, 0.14, gap));
    float lace = smoothstep(0.15, 0.02, abs(gap - 0.05 + rNook.x * 0.05)) * (0.75 + 0.25 * smoothstep(0.3, -0.3, down));
    float tail = smoothstep(0.11, 0.0, abs(side - s.z * 0.7 - max(down, 0.0) * 0.1)) * smoothstep(0.0, 0.4, down) * exp(-max(down, 0.0) * 1.1);
    rCollar = max(rCollar, max(lace, tail * 0.6));
  }
}
float rDeep = 1.0 - exp(-max(rBed, 0.0) * 1.0);
diffuseColor.rgb = mix(vec3(0.21, 0.17, 0.085), vec3(0.026, 0.074, 0.078), smoothstep(0.1, 0.85, rDeep));
diffuseColor.a = mix(0.3, 0.86, rDeep);`;

const FRAGMENT_FACE = /* glsl */ `{
  float t = uWTime * vRSpeed;
  vec2 q = vRUv;
  float dist = length(cameraPosition - vRPos);
  // ripples ride the stream: long ones slowly, short ones faster, and a cross-chop that does not travel
  vec2 a = texture2D(normalMap, vec2(q.x * 0.13, q.y * 0.085 - t * 0.075)).xy * 2.0 - 1.0;
  vec2 b = texture2D(normalMap, vec2(q.x * 0.31 + 0.37, q.y * 0.21 - t * 0.26)).xy * 2.0 - 1.0;
  vec2 c = texture2D(normalMap, vec2(q.x * 0.83 + q.y * 0.21, q.y * 0.67 - t * 0.95 + 0.11)).xy * 2.0 - 1.0;
  float calm = 1.0 / (1.0 + dist * 0.045);
  vec2 rip = a * 0.3 + b * 0.34 + c * (0.3 + 0.5 * vRBed.y) * calm;
  // from across-and-along to the world
  vec2 along = normalize(vRFlow), side = vec2(-along.y, along.x);
  vec2 n = (side * rip.x + along * rip.y) * mix(0.2, 0.42, vRBed.y) * (0.45 + 0.55 * calm);

  // rings: where a fish rose, a dragonfly dipped, somebody waded
  float crest = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 g = uRing[i];
    float left = 1.0 - g.z / ${RING_LIFE.toFixed(1)};
    if (left <= 0.0) continue;
    vec2 d = vRPos.xz - g.xy;
    float r = length(d), front = 0.12 + g.z * 0.85;
    if (r > front + 0.5) continue;
    float w = sin((r - front) * 17.0) * exp(-abs(r - front + 0.18) * 3.6) * left * left * g.w;
    n += d / max(r, 0.05) * w * 0.55;
    crest += max(w, 0.0);
    // a pale rim runs out in front, no thinner than can be seen from where one stands
    crest += smoothstep(0.05 + dist * 0.006, 0.0, abs(r - front + 0.1)) * left * left * min(g.w, 1.0) * 0.75;
  }
  // rain: a drop in every cell, each to its own time
  if (uRain > 0.02 && dist < 34.0) {
    for (int k = 0; k < 2; k++) {
      vec2 p = vRPos.xz * (k == 0 ? 1.7 : 2.6) + float(k) * 7.3, cell = floor(p);
      float h = rHash(cell), life = fract(uWTime * (0.8 + h * 0.5) + h * 9.0);
      vec2 d = fract(p) - 0.5 - (vec2(h, fract(h * 57.0)) - 0.5) * 0.4;
      float r = length(d), w = sin((r - life * 0.32) * 42.0) * smoothstep(0.11, 0.0, abs(r - life * 0.32)) * (1.0 - life);
      w *= step(fract(h * 131.0), uRain) * smoothstep(34.0, 12.0, dist);
      n += d / max(r, 0.02) * w * 0.32;
      crest += max(w, 0.0) * 0.3;
    }
  }

  vec3 N = normalize(vec3(n.x, 1.0, n.y));
  vec3 V = normalize(cameraPosition - vRPos);
  float cosV = clamp(dot(N, V), 0.0, 1.0);
  float fres = 0.03 + 0.85 * pow(1.0 - cosV, 4.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  #ifdef USE_FOG
    vec3 hor = fogColor;
  #else
    vec3 hor = uWZenith;
  #endif
  // the mirrored world: a warm band low down on the sun's side, open sky above, and the dark of the far trees beneath
  float sunUp = smoothstep(-0.05, 0.15, uWSun.y);
  float low = 1.0 - smoothstep(0.1, 0.75, uWSun.y);
  float toSun = max(dot(normalize(R.xz + 1e-4), normalize(uWSun.xz + 1e-4)), 0.0);
  vec3 band = mix(hor, uWSunCol * 0.85, sunUp * low * toSun * 0.6);
  vec3 sky = mix(band, uWZenith * 1.12, smoothstep(0.1, 0.6, R.y));
  float az = atan(R.x, R.z);
  float trees = 0.2 + 0.1 * sin(az * 9.0 + vRPos.z * 0.05) + 0.055 * sin(az * 23.0 + vRPos.x * 0.21) + 0.03 * sin(az * 61.0);
  vec3 wood = hor * vec3(0.17, 0.22, 0.2) + vec3(0.02, 0.012, 0.034);
  vec3 mirror = mix(wood, sky, smoothstep(trees - 0.07, trees + 0.09, R.y));
  float sd = max(dot(R, normalize(uWSun)), 0.0);
  vec3 glit = uWSunCol * (pow(sd, 480.0) * 2.6 + pow(sd, 48.0) * 0.16) * sunUp;
  // a low sun is caught by the ripples a long way to either side of its own path
  glit += vec3(1.0, 0.58, 0.24) * uWSunCol * smoothstep(0.35, 0.8, abs(b.x * 0.7 + c.x * 0.6)) * (0.25 + 0.75 * toSun) * low * sunUp * fres * 0.55;

  // light through the ripples plays over a near bed
  float net = 1.0 - abs(c.x * 0.8 + b.y * 0.7) - 0.35 * abs(a.x + a.y);
  vec3 bedLight = uWSunCol * pow(clamp(net, 0.0, 1.0), 5.0) * (1.0 - rDeep) * (1.0 - rDeep) * calm * 0.17 * smoothstep(0.02, 0.35, uWSun.y);
  outgoingLight = mix(outgoingLight + bedLight, mirror, fres) + glit;

  // foam: lace at the waterline, white where the bed falls, a V behind each bridge pier
  float grain = 0.5 + 0.5 * (b.x * 0.75 + c.y * 0.65 + a.x * 0.35);
  float lap = rBed + (a.y * 0.5 + sin(uWTime * 0.9 + q.y * 0.55) * 0.35) * 0.075;
  float edge = smoothstep(0.2 + 0.16 * rBank.y, 0.03, lap) * smoothstep(-0.35, 0.25, rBank.y + rNook.x * 0.5);
  float foam = edge * smoothstep(0.5, 0.72, grain + edge * 0.14) * 0.62;
  foam += vRBed.y * smoothstep(0.4, 0.72, grain) * 0.85;
  float span = (vRPos.x - uPiers.x) / uPiers.z;
  float past = vRPos.z - uPiers.y;
  if (span > -0.5 && span < uPiers.w - 0.5 && past > -5.5 && past < 11.0) {
    float off = abs(fract(span + 0.5) - 0.5) * uPiers.z;
    float arm = smoothstep(0.42, 0.0, abs(off - 1.3 - max(past, 0.0) * 0.13)) * smoothstep(-5.0, -2.0, past) * exp(-max(past, 0.0) * 0.24);
    float churn = smoothstep(1.5, 0.4, off) * step(0.0, past) * exp(-past * 0.5);
    foam += (arm * 0.9 + churn * 0.6) * smoothstep(0.34, 0.74, grain);
  }
  foam += rCollar * smoothstep(0.3, 0.66, grain + rCollar * 0.12) * 0.62;
  foam = clamp(foam + crest * 0.4, 0.0, 0.9);
  vec3 froth = hor * 0.72 + uWSunCol * 0.2 * sunUp + vec3(0.02);
  outgoingLight = mix(outgoingLight, froth, foam);

  float al = mix(diffuseColor.a, 1.0, clamp(fres * 1.2 + dot(glit, vec3(0.3)), 0.0, 1.0));
  al = max(al, foam);
  diffuseColor.a = al * smoothstep(0.0, 0.2, rBed) * smoothstep(0.0, 0.6, vRBed.z);
}
#include <opaque_fragment>`;
