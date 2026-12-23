/**
 * WATER-01: what lives in the running water. Trout hold against the stream, rise, now and then leap, and bolt from
 * anyone who wades in; dragonflies dart and hover along the banks by day in dry weather.
 *
 * Everything keeps to places spaced along the stream, and to the time of day on the clock, so two players on one bank
 * see the same leap from the same pool without anything being sent. Bolting is worked out on each screen from the
 * bodies seen there. Nothing here is saved, hunted or in the way.
 *
 * One mesh, one draw call, and not drawn at all away from the water.
 */
import * as THREE from "three";
import { tag } from "./tag.ts";
import { film, type Ford, STONES } from "./ford.ts";
import type { WATER } from "./kit.ts";
import type { River, Station } from "./river.ts";

/** Most drawn at once, by quality. */
export const SHOWN = { low: [5, 3], medium: [8, 5], high: [10, 6] } as const;
const FISH = 10;
const FLIES = 6;
/** Nothing further off than this is drawn. */
export const SEEN = 38;
/** A leap: seconds in the air, metres up, metres on. */
export const LEAP = { time: 0.78, up: 0.72, on: 1.5 };
/** How near a body comes before a trout bolts, and before a dragonfly gives way. */
export const SHY = { fish: 3.4, fly: 2.2 };

/** Seconds for a stone to dry, and how much wetter than the last a foot leaves each dry stone it treads. */
export const DRY = 16;
const CARRY = 0.72;
/** What the terrain's own `waterAt` says where the creek's face meets its bank. */
const WATERLINE = 0.4;
/** Seconds between the rings that spread from somebody standing in the stream. */
const LAP = 1.3;

export type Body = { x: number; z: number };
export type Haunt = { x: number; y: number; z: number; /** upstream */ ux: number; uz: number; /** metres to where the flies keep, off the middle */ bank: number; seed: number };

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Places a trout would lie, every `gap` metres of a course, where the water is level enough to hold in. */
export function haunts(line: readonly Station[], gap: number, bank: number, seed: number, off: number): Haunt[] {
  const out: Haunt[] = [];
  let want = gap * 0.6;
  for (let i = 1; i < line.length - 1; i++) {
    if (line[i].along < want) continue;
    const s = line[i];
    want = s.along + gap;
    if (Math.abs(line[i - 1].y - line[i + 1].y) / (line[i + 1].along - line[i - 1].along) > 0.12) continue;
    const id = seed + i;
    const aside = (hash(id) * 2 - 1) * off;
    out.push({ x: s.x - s.tz * aside, y: s.y, z: s.z + s.tx * aside, ux: -s.tx, uz: -s.tz, bank: (hash(id + 5) < 0.5 ? -1 : 1) * bank - aside, seed: id });
  }
  return out;
}

export type Trout = { x: number; y: number; z: number; pitch: number; /** 0..1 through a leap; -1 when in the water */ air: number; /** how many times it has come up, so that each is met once */ rises: number; leaps: boolean };

/** Where the trout of a haunt is at a moment, if nobody troubles it. */
export function troutAt(h: Haunt, now: number, out: Trout): Trout {
  const every = 11 + hash(h.seed + 1) * 17;
  const t = now + hash(h.seed + 2) * every;
  const n = Math.floor(t / every);
  const u = t - n * every;
  const leaps = hash(h.seed * 3.1 + (n % 997)) < 0.62;
  const sway = Math.sin(now * 0.31 + h.seed) * 0.42 + Math.sin(now * 0.83 + h.seed * 2) * 0.12;
  const drift = Math.sin(now * 0.23 + h.seed * 1.7) * 0.55;
  out.x = h.x + h.ux * drift - h.uz * sway;
  out.z = h.z + h.uz * drift + h.ux * sway;
  out.y = h.y - 0.24;
  out.pitch = 0;
  out.air = -1;
  out.rises = n;
  out.leaps = leaps;
  if (leaps && u < LEAP.time) {
    const k = u / LEAP.time;
    out.air = k;
    out.x += h.ux * LEAP.on * (k - 0.5);
    out.z += h.uz * LEAP.on * (k - 0.5);
    out.y = h.y - 0.12 + 4 * k * (1 - k) * LEAP.up;
    out.pitch = Math.atan2(4 * LEAP.up * (1 - 2 * k), LEAP.on);
  }
  return out;
}

/** Where a haunt's dragonfly is: still, then somewhere else at once. */
export function flyAt(h: Haunt, now: number, out: { x: number; y: number; z: number; yaw: number; dips: number }) {
  const beat = 1.5 + hash(h.seed + 7) * 0.8;
  const t = now + hash(h.seed + 8) * 50;
  const n = Math.floor(t / beat);
  const k = Math.min(1, (t - n * beat) / 0.34);
  const e = k * k * (3 - 2 * k);
  // every seventh rest is a touch on the water
  const at = (i: number, a: number) => hash(h.seed * 1.9 + (i % 991) * 3.7 + a) * 2 - 1;
  const up = (i: number) => (i % 7 === 0 ? 0.03 : 0.55 + at(i, 2) * 0.28);
  const x0 = at(n - 1, 0) * 1.7, x1 = at(n, 0) * 1.7, z0 = at(n - 1, 1) * 0.8, z1 = at(n, 1) * 0.8;
  const along = x0 + (x1 - x0) * e, side = h.bank + z0 + (z1 - z0) * e;
  out.x = h.x + h.ux * along - h.uz * side;
  out.z = h.z + h.uz * along + h.ux * side;
  out.y = h.y + up(n - 1) + (up(n) - up(n - 1)) * e + Math.sin(now * 5 + h.seed) * 0.015;
  const dx = h.ux * (x1 - x0) - h.uz * (z1 - z0), dz = h.uz * (x1 - x0) + h.ux * (z1 - z0);
  out.yaw = Math.atan2(dx, dz);
  out.dips = n % 7 === 0 && k >= 1 ? n : -1;
  return out;
}

type Kept = { rises: number; aloft: boolean; dips: number; /** bolted: how far off its place it is, and how hard it still swims */ ox: number; oz: number; vx: number; vz: number; calm: number; lift: number };

export type Scene = {
  now: number;
  dt: number;
  eye: { x: number; z: number };
  bodies: readonly Body[];
  /** 0 by day, 1 at night */
  dark: number;
  /** 0 dry, 1 pouring */
  foul: number;
  /** 0 dry, 1 pouring: what wets the stones, where `foul` is any bad weather */
  rain?: number;
  quality: "low" | "medium" | "high";
};
/** `hard` 1 is a trout falling back from a leap. */
export type Splash = (x: number, y: number, z: number, hard: number) => void;

export class RiverLife {
  readonly mesh: THREE.Mesh;
  private a = Array.from({ length: FISH + FLIES }, () => new THREE.Vector4(0, -999, 0, 0));
  private b = Array.from({ length: FISH + FLIES }, () => new THREE.Vector4(0, 0, 0, 0));
  private kept = new Map<Haunt, Kept>();
  private near: Haunt[] = [];
  private scanned = -1;
  private trout: Trout = { x: 0, y: 0, z: 0, pitch: 0, air: -1, rises: 0, leaps: false };
  private fly = { x: 0, y: 0, z: 0, yaw: 0, dips: -1 };
  private waded = new WeakMap<object, { x: number; z: number; /** the stone underfoot, or -1 */ stone: number; /** 0..1, how wet the feet are */ feet: number; /** when the water last rang */ rang: number }>();
  /** 0..1 for each stone of the ford: what feet and rain have left on it */
  private wet = new Array<number>(STONES).fill(0);
  private spots: readonly Haunt[];
  private river: River;
  private depthAt: (x: number, z: number) => number;
  private ford?: Ford;

  /** `shared` is the water's own clock and light. `depthAt` is 0..1, how much of a place is water (the terrain's own `waterAt`). */
  constructor(parent: THREE.Object3D, spots: readonly Haunt[], river: River, shared: typeof WATER, depthAt: (x: number, z: number) => number, ford?: Ford) {
    // no trout lies among the stones people cross by
    this.spots = ford ? spots.filter((h) => Math.hypot(h.x - ford.at.x, h.z - ford.at.z) > 3) : spots;
    this.ford = ford;
    this.river = river;
    this.depthAt = depthAt;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uA: { value: this.a }, uB: { value: this.b }, uWet: { value: this.wet }, ...shared });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", VERTEX_HEAD).replace("#include <beginnormal_vertex>", VERTEX_POSE).replace("#include <begin_vertex>", "vec3 transformed = lp;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", FRAGMENT_HEAD).replace("#include <opaque_fragment>", FRAGMENT_SUNK);
    };
    mat.customProgramCacheKey = () => "riverlife2";
    this.mesh = tag(new THREE.Mesh(lifeGeometry(ford), mat), "fx");
    this.mesh.name = "riverlife";
    this.mesh.userData.poses = this.a;
    this.mesh.frustumCulled = false; // placed in the shader; hidden below when nothing is near
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** How many are on show, for tests and the debug hook. */
  shown() {
    const live = (v: THREE.Vector4) => v.w > 0;
    return { ford: this.ford?.stones, wet: this.ford && [...this.wet], fish: this.a.slice(0, FISH).filter(live).length, flies: this.a.slice(FISH).filter(live).length, at: this.a.map((v, i) => ({ x: v.x, y: v.y, z: v.z, fly: i >= FISH, up: v.w > 0 && this.b[i].w === 1 })).filter((_, i) => live(this.a[i])), aloft: this.b.slice(0, FISH).filter((v, i) => live(this.a[i]) && v.w > 0).length };
  }

  update(s: Scene, splash: Splash) {
    this.wade(s, splash);
    for (let i = 0; i < STONES; i++) this.wet[i] = Math.max(this.wet[i] - s.dt / DRY, Math.min(1, s.foul * 1.2) * (s.rain ?? 0));
    if (Math.abs(s.now - this.scanned) > 0.5) {
      this.scanned = s.now;
      const off = (h: Haunt) => (h.x - s.eye.x) ** 2 + (h.z - s.eye.z) ** 2;
      this.near = this.spots.filter((h) => off(h) < SEEN * SEEN).sort((p, q) => off(p) - off(q)).slice(0, FISH);
      for (const h of this.kept.keys()) if (!this.near.includes(h)) this.kept.delete(h);
    }
    const [fish, flies] = SHOWN[s.quality];
    const out = s.dark < 0.45 && s.foul < 0.35;
    for (let i = 0; i < FISH; i++) this.place(i, i < fish ? this.near[i] : undefined, s, splash);
    for (let i = 0; i < FLIES; i++) this.flit(FISH + i, out && i < flies ? this.near[i] : undefined, s);
    this.mesh.visible = this.near.length > 0;
  }

  /** The water bends away from whoever walks in it. Foam and spray are the ground-effects lane's (FORD-01). */
  private wade(s: Scene, splash: Splash) {
    const ford = this.ford;
    for (const b of s.bodies) {
      const was = this.waded.get(b);
      if (!was) { this.waded.set(b, { x: b.x, z: b.z, stone: -1, feet: 0, rang: s.now }); continue; }
      const gone = Math.hypot(b.x - was.x, b.z - was.z);
      if (gone > 4) { was.x = b.x; was.z = b.z; was.stone = -1; continue; } // carried off, not walked
      const on = ford ? ford.stoneAt(b.x, b.z) : -1;
      if (ford && on >= 0) {
        was.x = b.x;
        was.z = b.z;
        if (on === was.stone) continue;
        was.stone = on;
        was.rang = s.now;
        const stone = ford.stones[on];
        if (stone.top < 0) {
          // ankle deep: a footfall slaps the sheet of water off the stone
          was.feet = 1;
          this.river.ring(stone.x, stone.z, 0.75, stone.r);
          splash(b.x, ford.face, b.z, 0.45);
        } else {
          // a dry one takes the wet off the feet, and shivers the water it stands in
          if (was.feet > 0.05) this.wet[on] = Math.max(this.wet[on], was.feet);
          was.feet *= CARRY;
          this.river.ring(stone.x, stone.z, 0.4, stone.r);
        }
        continue;
      }
      was.stone = -1;
      const deep = this.depthAt(b.x, b.z) > WATERLINE;
      was.feet = deep ? 1 : Math.max(0, was.feet - s.dt / 6); // the grass dries them
      // the stream breaks round whoever stands in it, and rings at every stride of whoever walks
      if (gone < 1.1 && !(deep && s.now - was.rang > LAP)) continue;
      if (deep) {
        this.river.ring(b.x, b.z, gone < 0.3 ? 0.35 : 0.65);
        was.rang = s.now;
      }
      was.x = b.x;
      was.z = b.z;
    }
  }

  private place(i: number, h: Haunt | undefined, s: Scene, splash: Splash) {
    const A = this.a[i], B = this.b[i];
    if (!h) { A.w = 0; return; }
    const f = troutAt(h, s.now, this.trout);
    let k = this.kept.get(h);
    if (!k) this.kept.set(h, (k = { rises: f.rises, aloft: f.air >= 0, dips: -1, ox: 0, oz: 0, vx: 0, vz: 0, calm: 0, lift: 0 }));
    let yaw = Math.atan2(h.ux, h.uz), haste = 0;
    const x = f.x + k.ox, z = f.z + k.oz;
    for (const b of s.bodies) {
      const dx = x - b.x, dz = z - b.z;
      if (k.calm > 0 || dx * dx + dz * dz > SHY.fish * SHY.fish) continue;
      // away along the stream, whichever way that is, and never up the bank
      const way = dx * h.ux + dz * h.uz >= 0 ? 1 : -1;
      k.vx = h.ux * way * 6.5;
      k.vz = h.uz * way * 6.5;
      k.calm = 5;
      this.river.ring(x, z, 0.8);
      splash(x, h.y, z, 0.35);
    }
    if (k.calm > 0) {
      k.calm -= s.dt;
      const slow = Math.exp(-s.dt * 1.7);
      k.ox += k.vx * s.dt;
      k.oz += k.vz * s.dt;
      k.vx *= slow;
      k.vz *= slow;
      haste = Math.min(1, Math.hypot(k.vx, k.vz) / 3);
      if (haste > 0.1) yaw = Math.atan2(k.vx, k.vz);
    } else {
      const home = Math.exp(-s.dt * 0.45);
      k.ox *= home;
      k.oz *= home;
    }
    // one that has been put to flight does not leap till it is home
    const away = k.calm > 0 || Math.hypot(k.ox, k.oz) > 0.8;
    const aloft = f.air >= 0 && !away;
    if (aloft !== k.aloft) {
      k.aloft = aloft;
      if (!away) {
        this.river.ring(x, z, 1);
        splash(x, h.y, z, aloft ? 0.6 : 1);
      }
    } else if (f.rises !== k.rises && !f.leaps && !away) this.river.ring(x, z, 0.6); // only took a fly
    k.rises = f.rises;
    A.set(x, f.air >= 0 && !aloft ? h.y - 0.24 : f.y, z, 1.15 + hash(h.seed + 3) * 0.6);
    B.set(yaw, aloft ? f.pitch : 0, haste, aloft ? 1 : 0);
  }

  private flit(i: number, h: Haunt | undefined, s: Scene) {
    const A = this.a[i], B = this.b[i];
    if (!h) { A.w = 0; return; }
    const f = flyAt(h, s.now, this.fly);
    const k = this.kept.get(h);
    let lift = 0;
    for (const b of s.bodies) lift = Math.max(lift, 1 - Math.hypot(f.x - b.x, f.z - b.z) / SHY.fly);
    if (k) {
      k.lift += (Math.max(0, lift) - k.lift) * Math.min(1, s.dt * 5);
      if (f.dips >= 0 && f.dips !== k.dips && k.lift < 0.1) this.river.ring(f.x, f.z, 0.35);
      k.dips = f.dips;
    }
    A.set(f.x, f.y + (k?.lift ?? 0) * 1.6, f.z, 1);
    B.set(f.yaw, 0, h.seed % 2, 2);
  }
}

/** One trout and one dragonfly, repeated for every slot, nose toward +z; then the wet tops of a ford's dry stones, in place. */
export function lifeGeometry(ford?: Ford): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], slot: number[] = [], idx: number[] = [];
  const put = (i: number, p: number[], n: number[], c: number[]) => { pos.push(...p); nor.push(...n); col.push(...c); slot.push(i); return slot.length - 1; };
  const fin = (i: number, pts: number[][], n: number[], c: number[]) => {
    const v = pts.map((p) => put(i, p, n, c));
    for (let k = 2; k < v.length; k++) idx.push(v[0], v[k - 1], v[k]);
  };
  // half-height, half-width and lift of the body, nose to tail
  const cut: [number, number, number, number][] = [[0.27, 0.008, 0.008, 0], [0.2, 0.042, 0.03, 0.002], [0.07, 0.066, 0.042, 0], [-0.08, 0.05, 0.03, 0.002], [-0.2, 0.02, 0.012, 0.004]];
  const back = [0.16, 0.13, 0.07, 1], flank = [0.46, 0.38, 0.22, 1], belly = [0.72, 0.62, 0.45, 1], web = [0.3, 0.19, 0.1, 0.9];
  for (let i = 0; i < FISH; i++) {
    const rows = cut.map(([z, hh, hw, y]) => Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      return put(i, [s * hw, y + c * hh, z], [s, c, 0], c > 0.4 ? back : c < -0.4 ? belly : flank);
    }));
    for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < 6; k++) {
      const a = rows[r][k], b = rows[r][(k + 1) % 6], c = rows[r + 1][k], d = rows[r + 1][(k + 1) % 6];
      idx.push(a, b, c, b, d, c);
    }
    fin(i, [[0, 0.004, -0.18], [0, 0.085, -0.32], [0, 0.004, -0.275], [0, -0.075, -0.32]], [1, 0.3, 0], web);
    fin(i, [[0, 0.055, 0.06], [0, 0.115, -0.02], [0, 0.05, -0.05]], [1, 0.3, 0], web);
    for (const s of [-1, 1]) fin(i, [[s * 0.03, -0.03, 0.13], [s * 0.085, -0.055, 0.05], [s * 0.03, -0.04, 0.08]], [0, 1, 0], web);
  }
  for (let j = 0; j < FLIES; j++) {
    const i = FISH + j;
    const body = [1, 1, 1, 1], wing = [0.8, 0.86, 0.9, 0.42];
    for (const n of [[1, 0, 0], [0, 1, 0]]) {
      const w = (s: number, r: number, z: number) => [n[1] * s * r, n[0] * s * r, z];
      fin(i, [w(-1, 0.012, 0.06), w(1, 0.012, 0.06), w(1, 0.009, -0.01), w(1, 0.004, -0.11), w(-1, 0.004, -0.11), w(-1, 0.009, -0.01)], n, body);
    }
    for (const s of [-1, 1]) for (const [z, sweep] of [[0.032, 0.012], [0.008, -0.022]]) fin(i, [[0, 0.01, z], [s * 0.075, 0.013, z + sweep + 0.012], [s * 0.1, 0.013, z + sweep], [s * 0.07, 0.012, z + sweep - 0.014]], [0, 1, 0], wing);
  }
  ford?.stones.forEach((s, i) => {
    if (s.top < 0) return; // awash: the river's own shader wets it
    const f = film(s, ford.face, i);
    const v = f.at.map(([x, y, z, w]) => put(FISH + FLIES + i, [x, y, z], [0, 1, 0], [1, 1, 1, w]));
    idx.push(...f.idx.map((k) => v[k]));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute("aSlot", new THREE.Float32BufferAttribute(slot, 1));
  g.setIndex(idx);
  return g;
}

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute float aSlot; uniform vec4 uA[${FISH + FLIES}]; uniform vec4 uB[${FISH + FLIES}]; uniform float uWTime; uniform float uWet[${STONES}];
varying vec3 vFilm; varying vec3 vAt; // wetness of a stone, how far in from its rim, whether it is one
varying vec2 vShow; // how far under the water it is; how squarely the eye looks down on it
vec3 lp;`;

const VERTEX_POSE = /* glsl */ `
int si = int(aSlot + 0.5);
lp = position;
vec3 objectNormal = normal;
vFilm = vec3(0.0);
vShow = vec2(0.0);
if (si >= ${FISH + FLIES}) {
  vFilm = vec3(uWet[si - ${FISH + FLIES}], color.a, 1.0);
  if (vFilm.x <= 0.0) lp = vec3(0.0, -999.0, 0.0);
} else {
vec4 pA = uA[si], pB = uB[si];
if (pB.w < 1.5) {
  // a trout swims from the shoulders back, harder when it bolts or leaps
  float tail = clamp(0.2 - position.z, 0.0, 0.6);
  lp.x += sin(uWTime * (5.0 + 16.0 * max(pB.z, pB.w)) + aSlot * 2.4 + position.z * 9.0) * tail * tail * (0.28 + 0.4 * max(pB.z, pB.w));
} else {
  lp *= 1.9;
  lp.y += abs(position.x) * sin(uWTime * 95.0 + aSlot + step(0.02, position.z) * 2.0) * 0.45;
}
lp *= pA.w;
float cp = cos(pB.y), sp = sin(pB.y);
lp.yz = vec2(lp.y * cp + lp.z * sp, lp.z * cp - lp.y * sp);
objectNormal.yz = vec2(objectNormal.y * cp + objectNormal.z * sp, objectNormal.z * cp - objectNormal.y * sp);
float cy = cos(pB.x), sy = sin(pB.x);
lp.xz = vec2(lp.x * cy + lp.z * sy, lp.z * cy - lp.x * sy);
objectNormal.xz = vec2(objectNormal.x * cy + objectNormal.z * sy, objectNormal.z * cy - objectNormal.x * sy);
lp += pA.xyz;
vShow = vec2(pB.w < 0.5 ? 1.0 : 0.0, clamp(normalize(cameraPosition - lp).y, 0.0, 1.0));
}
vAt = lp;
`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
varying vec2 vShow; varying vec3 vFilm; varying vec3 vAt;
uniform vec3 uWSun; uniform vec3 uWSunCol; uniform vec3 uWZenith;`;

/** Under water only a dark shape shows, and only to someone looking down on it. */
const FRAGMENT_SUNK = /* glsl */ `if (vShow.x > 0.5) { outgoingLight *= vec3(0.3, 0.36, 0.3); diffuseColor.a *= 0.72 * smoothstep(0.14, 0.5, vShow.y); }
if (vFilm.z > 0.5) {
  // wet stone is darker and takes the sky; it dries in from the rim, in patches
  float patchy = sin(vAt.x * 17.0 + sin(vAt.z * 11.0) * 1.7) * sin(vAt.z * 15.0 + 1.3) * 0.16;
  float damp = smoothstep(0.0, 0.3, vFilm.y * 0.55 + patchy + vFilm.x * 1.25 - 0.62) * smoothstep(0.0, 0.12, vFilm.x);
  vec3 V = normalize(cameraPosition - vAt);
  vec3 N = normalize(vec3(patchy * 0.5, 1.0, cos(vAt.x * 13.0) * 0.06));
  float up = max(dot(N, V), 0.0);
  float sheen = 0.035 + 0.55 * pow(1.0 - up, 3.5);
  vec3 sky = mix(vec3(dot(uWZenith, vec3(0.3, 0.5, 0.2))) * vec3(1.06, 1.0, 0.92), uWZenith, 0.25); // overcast by the trees
  vec3 glint = uWSunCol * pow(max(dot(reflect(-V, N), normalize(uWSun)), 0.0), 60.0) * 1.3 * step(0.0, uWSun.y);
  outgoingLight = vec3(0.012, 0.011, 0.012) + sky * sheen + glint;
  diffuseColor.a = damp * clamp(0.5 + sheen * 0.4 + dot(glint, vec3(0.3)), 0.0, 0.92);
}
#include <opaque_fragment>`;
