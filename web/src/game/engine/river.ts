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
import { lowTier } from "./lowTier.ts";
import { MistBanks } from "../look/mist.ts";
import { shore } from "../look/shore.ts";
import { fineWater, PARS_AT, WATER_PARS } from "../look/water.ts";
import { SKYLESS } from "../look/weathered.ts";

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
  private readonly parent: THREE.Object3D;
  /** the ground as drawn, which the bank is laid over */
  private readonly groundAt: (x: number, z: number) => number;
  /** the wet margin, and the fog that lies on the water: made the first time a tier that shows them is running */
  private edge?: { bank: THREE.Mesh; mist: MistBanks };
  private rain = { value: 0 };
  private courses: { line: Station[]; course: Course; far: number }[];
  /** the ground under the water, and beside it */
  readonly bedAt: (x: number, z: number) => number;

  constructor(parent: THREE.Object3D, courses: readonly Course[], piers: Piers, ripples: THREE.Texture, shared: typeof WATER, heightAt: (x: number, z: number) => number, ford?: Ford, groundAt = heightAt) {
    this.parent = parent;
    this.groundAt = groundAt;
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
        .replace(PARS_AT, FRAGMENT_HEAD)
        .replace("#include <color_fragment>", FRAGMENT_TINT)
        .replace("#include <opaque_fragment>", FRAGMENT_FACE);
      shader.fragmentShader = SKYLESS + shader.fragmentShader;
      fineWater(shader);
    };
    this.material.customProgramCacheKey = () => `river6|${lowTier() ? 0 : 1}`;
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
    const low = lowTier();
    if (!low && !this.edge) {
      const every = (step: number) => this.courses.map(({ line, course }) => {
        const long = line[line.length - 1].along, n = Math.ceil(long / step);
        return { line: Array.from({ length: n + 1 }, (_, i) => downstream(line, (i / n) * long)), half: course.half, keep: course.keep };
      });
      this.edge = { bank: shore(every(0.9), this.groundAt), mist: new MistBanks(this.parent, every(2), this.groundAt) };
      this.parent.add(this.edge.bank);
    }
    if (this.edge) {
      this.edge.bank.visible = !low;
      this.edge.mist.update(low);
    }
  }
}

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute vec2 aFlow; attribute vec3 aBed; attribute float aSpeed;
varying vec3 vRPos; varying vec2 vRUv; varying vec2 vRFlow; varying vec3 vRBed; varying float vRSpeed;`;

const VERTEX_BODY = /* glsl */ `#include <begin_vertex>
vRPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRUv = uv; vRFlow = aFlow; vRBed = aBed; vRSpeed = aSpeed;`;

const FRAGMENT_HEAD = /* glsl */ `${PARS_AT}
varying vec3 vRPos; varying vec2 vRUv; varying vec2 vRFlow; varying vec3 vRBed; varying float vRSpeed;
uniform vec4 uRing[${RINGS}]; uniform vec4 uPiers;
uniform vec3 uFord; uniform vec4 uStone[${STONES}];
${WATER_PARS}`;

/** The water's own colour, before the light: the stones of a near bed through clear water, bottle green over a far one. */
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
vec3 wV = cameraPosition - vRPos;
float dist = length(wV);
wV /= dist;
float t = uWTime * vRSpeed, calm = 1.0 / (1.0 + dist * 0.045);
vec2 q = vRUv;
// ripples ride the stream: long ones slowly, short ones faster, and a cross-chop that does not travel
vec2 a = texture2D(normalMap, vec2(q.x * 0.13, q.y * 0.085 - t * 0.075)).xy * 2.0 - 1.0;
vec2 b = texture2D(normalMap, vec2(q.x * 0.31 + 0.37, q.y * 0.21 - t * 0.26)).xy * 2.0 - 1.0;
vec2 c = texture2D(normalMap, vec2(q.x * 0.83 + q.y * 0.21, q.y * 0.67 - t * 0.95 + 0.11)).xy * 2.0 - 1.0;
vec2 rip = a * 0.3 + b * 0.34 + c * (0.3 + 0.5 * vRBed.y) * calm;
#ifdef W_FINE
  // wind chop, drawn out along the current, and the stream's own small quick wrinkles
  vec2 e = texture2D(uChop, vec2(q.x * 0.42, q.y * 0.2 - t * 0.24)).xy * 2.0 - 1.0, f = texture2D(uChop, vec2(q.x * 0.95 + 0.5, q.y * 0.55 - t * 0.8)).xy * 2.0 - 1.0;
  rip = rip * 0.8 + (e * 0.85 + f * 0.55 * calm) * (0.35 + 0.65 * smoothstep(0.05, 0.5, rBed)) * (0.7 + 0.8 * vRBed.y) * (0.45 + 0.55 * calm) * (1.0 + uRain * 0.9);
#endif
// from across-and-along to the world
vec2 along = normalize(vRFlow), across = vec2(-along.y, along.x);
vec2 wN = (across * rip.x + along * rip.y) * mix(0.2, 0.42, vRBed.y) * (0.45 + 0.55 * calm);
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
  wN += d / max(r, 0.05) * w * 0.55;
  crest += max(w, 0.0);
  // a pale rim runs out in front, no thinner than can be seen from where one stands
  crest += smoothstep(0.05 + dist * 0.006, 0.0, abs(r - front + 0.1)) * left * left * min(g.w, 1.0) * 0.75;
}
wRain(vRPos.xz, dist, wN, crest);
float rDeep = 1.0 - exp(-max(rBed, 0.0) * 1.0), rSun = smoothstep(0.02, 0.35, uWSun.y);
// what the water itself gives back: silt held up in the shallows, bottle green and blue below
vec3 rBody = mix(vec3(0.07, 0.07, 0.036), vec3(0.014, 0.043, 0.036), smoothstep(0.05, 0.7, rDeep));
#ifdef W_FINE
  float rPath;
  vec3 rFloor = wBed(vRPos, wV, wN * 0.9, max(rBed, 0.0), rSun, rPath), rLeft = wThrough(rPath * 0.85);
  // wet stones shine and darken before they are under
  diffuseColor.rgb = rFloor * 1.25 * rLeft + rBody * (1.0 - rLeft);
  diffuseColor.a = smoothstep(0.0, 0.16, rBed) * mix(0.72, 0.97, smoothstep(0.1, 0.6, rBed));
#else
  vec3 rLeft = wThrough(max(rBed, 0.0) * 2.2);
  diffuseColor.rgb = vec3(0.2, 0.165, 0.09) * rLeft + rBody * (1.0 - rLeft);
  diffuseColor.a = mix(0.3, 0.9, rDeep);
#endif`;

const FRAGMENT_FACE = /* glsl */ `{
  vec3 N = normalize(vec3(wN.x, 1.0, wN.y)), glit;
  float cosV = clamp(dot(N, wV), 0.0, 1.0);
  float fres = 0.028 + 0.9 * pow(1.0 - cosV, 4.2);
  vec3 seen = wMirror(N, wV, vRPos, 1.0, glit), hor = wAir();
  float sunUp = smoothstep(-0.05, 0.15, uWSun.y), low = 1.0 - smoothstep(0.1, 0.75, uWSun.y);
  float toSun = max(dot(normalize(reflect(-wV, N).xz + 1e-4), normalize(uWSun.xz + 1e-4)), 0.0);
  // a low sun is caught by the ripples a long way to either side of its own path
  glit += vec3(1.0, 0.58, 0.24) * uWSunCol * smoothstep(0.35, 0.8, abs(b.x * 0.7 + c.x * 0.6)) * (0.25 + 0.75 * toSun) * low * sunUp * fres * 0.55;
  #ifdef W_FINE
    // sparks: single wrinkles that happen to face the sun
    float spark = smoothstep(0.5, 0.95, e.x * 0.6 + f.y * 0.7 + 0.35 * b.x) * pow(max(toSun, 0.0), 6.0);
    glit += uWSunCol * spark * sunUp * (0.25 + low) * (0.25 + 0.75 * fres) * 1.3;
  #else
    // light through the ripples plays over a near bed
    float net = 1.0 - abs(c.x * 0.8 + b.y * 0.7) - 0.35 * abs(a.x + a.y);
    outgoingLight += uWSunCol * pow(clamp(net, 0.0, 1.0), 5.0) * (1.0 - rDeep) * (1.0 - rDeep) * calm * 0.17 * rSun;
  #endif
  // the last hand's breadth is a dark wet margin, not a bright line of sky
  float margin = smoothstep(0.3, 0.04, rBed);
  outgoingLight = mix(outgoingLight * (1.0 - 0.45 * margin), seen, fres * (1.0 - 0.8 * margin)) + glit * (1.0 - margin);

  // foam: lace at the waterline, white where the bed falls, a V behind each bridge pier, a ring round whatever stands in it
  float grain = 0.5 + 0.5 * (b.x * 0.75 + c.y * 0.65 + a.x * 0.35);
  float lap = rBed + (a.y * 0.5 + sin(uWTime * 0.9 + q.y * 0.55) * 0.35) * 0.075;
  float edge = smoothstep(0.2 + 0.16 * rBank.y, 0.03, lap) * smoothstep(-0.35, 0.25, rBank.y + rNook.x * 0.5);
  // a quiet bank has no foam: only where the stream runs fast against it, and then in scraps
  edge *= smoothstep(0.08, 0.5, vRBed.y) + 0.22 * smoothstep(0.25, 0.75, rNook.y + rBank.x * 0.6);
  float span = (vRPos.x - uPiers.x) / uPiers.z;
  float past = vRPos.z - uPiers.y, wake = 0.0;
  if (span > -0.5 && span < uPiers.w - 0.5 && past > -5.5 && past < 11.0) {
    float off = abs(fract(span + 0.5) - 0.5) * uPiers.z;
    float arm = smoothstep(0.42, 0.0, abs(off - 1.3 - max(past, 0.0) * 0.13)) * smoothstep(-5.0, -2.0, past) * exp(-max(past, 0.0) * 0.24);
    float churn = smoothstep(1.5, 0.4, off) * step(0.0, past) * exp(-past * 0.5);
    wake = arm * 0.9 + churn * 0.6;
  }
  #ifdef W_FINE
    // threads of froth ride the stream; it gathers where the water is broken and thins to a net as it goes
    float veins = smoothstep(0.62, 0.95, 0.5 + a.x * 0.55 + b.x * 0.35) * smoothstep(0.1, 0.4, rBed) * 0.3 * min(vRSpeed, 1.5);
    float cover = max(max(edge * 0.75, vRBed.y * 1.15 * smoothstep(0.25, 0.6, grain)), max(wake, max(rCollar * 0.9, wStanding(wV) * 0.85 * smoothstep(0.22, 0.5, vRBed.x))));
    cover = max(cover, veins);
    float foam = wFroth(vec2(q.x, q.y * 0.75), vec2(0.0, t * 0.62), cover) * (0.45 + 0.5 * cover);
    // too far to see threads: only how much there is
    foam = mix(foam, cover * 0.42, smoothstep(18.0, 45.0, dist));
  #else
    float foam = edge * smoothstep(0.5, 0.72, grain + edge * 0.14) * 0.62 + vRBed.y * smoothstep(0.4, 0.72, grain) * 0.85;
    foam += wake * smoothstep(0.34, 0.74, grain) + rCollar * smoothstep(0.3, 0.66, grain + rCollar * 0.12) * 0.62;
  #endif
  foam = clamp(foam + crest * 0.4, 0.0, 0.92);
  vec3 froth = hor * 0.72 + uWSunCol * 0.2 * sunUp + vec3(0.02);
  outgoingLight = mix(outgoingLight, froth, foam);

  float al = mix(diffuseColor.a, 1.0, clamp(fres * 1.2 + dot(glit, vec3(0.3)), 0.0, 1.0));
  al = max(al, foam);
  diffuseColor.a = al * smoothstep(0.0, 0.2, rBed) * smoothstep(0.0, 0.6, vRBed.z);
}
#include <opaque_fragment>`;
