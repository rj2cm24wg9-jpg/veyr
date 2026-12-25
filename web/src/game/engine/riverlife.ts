/**
 * WATER-01: what lives in the running water. Trout hold against the stream, rise, now and then leap, and bolt from
 * anyone who wades in; dragonflies (engine/dragonfly.ts) keep the banks by day in dry weather.
 *
 * Everything keeps to places spaced along the stream, and to the time of day on the clock, so two players on one bank
 * see the same leap from the same pool without anything being sent. Bolting is worked out on each screen from the
 * bodies seen there. Nothing here is saved, hunted or in the way.
 *
 * Reed beds and their moorhens (engine/reeds.ts), shoals of small fish (engine/shoals.ts) and herons (engine/heron.ts) are drawn here too. One mesh, one draw call, only as many triangles as
 * there are things near, and not drawn at all away from the water.
 */
import * as THREE from "three";
import { Glimmer } from "./glimmer.ts";
import { type Lead, Waymark } from "./waymark.ts";
import { tag } from "./tag.ts";
import { Crossing, LAMPS, LEAVES } from "./crossing.ts";
import { film, type Ford, STONES } from "./ford.ts";
import { FordShoal, Frog, FROGS, skimming } from "./fordshoal.ts";
import { Dragonfly, type Perch } from "./dragonfly.ts";
import { Heron, HERON, HERON_POSE, HERON_SEEN, HERONS, heronShape, stances } from "./heron.ts";
import type { WATER } from "./kit.ts";
import { type Bed, BEDS_SEEN, Moorhen, PRESSES, Presses, type Reed, SPRING } from "./reeds.ts";
import { DACE, DACE_LOW, type Pool, Shoal, SHOALS } from "./shoals.ts";
import { type Flight, open, skim, stoneAt, type Throw } from "./skim.ts";
import type { RiverCue } from "./riversound.ts";
import type { River, Station } from "./river.ts";

/** Most drawn at once, by quality. */
export const SHOWN = { low: [5, 3], medium: [8, 5], high: [10, 6] } as const;
const SHOALS_SHOWN = { low: 2, medium: 3, high: 3 } as const;
const HENS_SHOWN = { low: 2, medium: 3, high: 3 } as const;
const FISH = 10;
const FLIES = 6;
const HENS = 3;
/** Dragonflies that skim a ford's pool: they take the places of those furthest off, so no more are drawn than were. */
const SKIMMERS = 2;
/** Slots of `aSlot`: what is placed by uniforms, then the ford's stones, the shoals, and the reed beds. */
const STALKS = FISH + FLIES + HENS;
const HURLED = STALKS + HERONS;
/** Skimmed stones in the air at once (engine/skim.ts): one more, and the oldest is lost sight of. */
export const HURLS = 3;
/** What the stream carries past a ford, and the lamps on its cairns (engine/crossing.ts). */
const ADRIFT = HURLED + HURLS;
const LIT = ADRIFT + LEAVES;
/** The frogs of a ford's pool; a phone has two. */
const FROGS_SHOWN = { low: 2, medium: FROGS, high: FROGS } as const;
/** Sparks over a lamp that calls, and how high they go: well over the bushes on the banks. */
export const SPARKS = 16;
const MAST = 5.5;
const CROAKERS = LIT + LAMPS;
/** A thing to gather, at its place on the ground: its look is what `mesh` holds. */
export type Find = { x: number; y: number; z: number; mesh?: THREE.Object3D; kind?: string };
/** How far a rock with ore in it stands out of the water it lies in. */
export const PROUD = 0.5;

/** Glints on the water by what the player is to gather (engine/waymark.ts), and how far out they lie. */
export const GLITTER = 14;
const SPREAD = 0.85;
/** What stands in the water to be broken out, and how small a rock is drawn once it is (Game.ts draws it at 0.35). */
const ORES = ["flint", "copper"], SPENT = 0.5;
const GLINT = CROAKERS + FROGS;
const MOVERS = GLINT + 1;
/** Catching by hand (`grab`): how long one stands, how far off a fish may be and how far off one's way, the step that takes it; and its leap from the hands. */
export const CATCH = { still: 4, hint: 7, reach: 2.1, wide: 0.28, step: 0.5, time: 1.3, up: 0.85, on: 1.2 };
type Prey = { x: number; y: number; z: number; /** as large as it is drawn */ size: number; cm: number; what: "dace" | "trout" };
/** What somebody is told who has caught one; `best` is the longest they had caught before. */
export const landed = (f: { what: string; cm: number }, best: number) => `A ${f.what}, ${f.cm} cm! It slips back.${best && f.cm > best ? " Your best yet." : ""}`;
/** Seconds a stone's touch goes on frightening what is near. */
const STARTLE = 0.3;
const SHOALED = MOVERS + STONES;
const GROWN = SHOALED + SHOALS;
/** Nothing further off than this is drawn. */
export const SEEN = 38;
/** A leap: seconds in the air, metres up, metres on. */
export const LEAP = { time: 0.78, up: 0.72, on: 1.5 };
/** How near a body comes before a trout bolts. */
export const SHY = { fish: 3.4 };
/**
 * Whoever stands still by the water is forgotten: after a while the trout whose lie is in reach comes over beside them and
 * feeds there, a rise every few seconds, till they move. `near` is how close they may stand to it, once forgotten.
 */
export const WATCH = { after: 3, settle: 2.5, every: 4.5, reach: 7.5, near: 0.7, pace: 1.1, beside: 1.3, /** and no further than this from its lie toward the bank: they stay over deep water */ out: 0.8, /** one that has come over is off at a step from here */ start: 5 };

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

export type Trout = { x: number; y: number; z: number; pitch: number; /** 0..1 through a leap; -1 when in the water */ air: number; /** how many times it has come up, so that each is met once */ rises: number; leaps: boolean; /** 0..1 as it comes up under a fly, its back out of the water at 1 */ up?: number };

/** A rise to a fly: seconds coming up, and going down again. */
export const RISE = { up: 0.45, down: 0.95 };

/** How far up it is `v` seconds after it takes the fly (before, below nought), and how it points. */
const upAt = (v: number) => {
  const k = Math.max(0, v < 0 ? 1 + v / RISE.up : 1 - v / RISE.down);
  return k * k * (3 - 2 * k);
};
const tilt = (v: number) => (v < 0 ? 0.42 * upAt(v) : v < RISE.down ? -0.3 * Math.sin((Math.PI * v) / RISE.down) : 0);
const LIFT = 0.22;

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
  // whatever it did first, it takes a fly somewhere about the middle of its round
  const fly = every * (0.42 + 0.2 * hash(h.seed * 1.7 + (n % 991)));
  out.rises = n * 2 + (u >= fly ? 1 : 0);
  out.leaps = leaps && u < fly;
  // it is up at the fly at the very moment that the rings start, so it sets out before then
  const next = u > every - RISE.up, v = next ? u - every : u > fly - RISE.up ? u - fly : u;
  out.up = 0;
  if (v < RISE.down && !(next ? hash(h.seed * 3.1 + ((n + 1) % 997)) < 0.62 : out.leaps && v >= 0)) {
    out.up = upAt(v);
    out.y += LIFT * out.up;
    out.pitch = tilt(v);
  }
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

type Kept = { rises: number; aloft: boolean; dips: number; /** bolted: how far off its place it is, and how hard it still swims */ ox: number; oz: number; vx: number; vz: number; calm: number; /** come over to somebody: how far, and the last fly it took there */ lx: number; lz: number; fed: number };

export type Scene = {
  now: number;
  dt: number;
  eye: { x: number; z: number };
  /** how high the listener stands, for what is heard rather than seen */
  eyeY?: number;
  bodies: readonly Body[];
  /** 0 by day, 1 at night */
  dark: number;
  /** 0 dry, 1 pouring */
  foul: number;
  /** 0 dry, 1 pouring: what wets the stones, where `foul` is any bad weather */
  rain?: number;
  quality: "low" | "medium" | "high";
  /** what whoever plays here is about, and how to tell them something (engine/waymark.ts) */
  lead?: () => Lead | null;
  tell?: (line: string) => void;
  /** what lies along the banks to be gathered */
  finds?: readonly Find[];
};
/** `hard` 1 is a trout falling back from a leap, and 0 throws up no water: it is only heard. */
export type Splash = (x: number, y: number, z: number, hard: number, cue: RiverCue) => void;

export class RiverLife {
  readonly mesh: THREE.Mesh;
  private a = Array.from({ length: MOVERS }, () => new THREE.Vector4(0, -999, 0, 0));
  private b = Array.from({ length: MOVERS }, () => new THREE.Vector4(0, 0, 0, 0));
  private kept = new Map<Haunt, Kept>();
  /** where each body stopped, and for how many seconds it has stood there */
  private stood = new WeakMap<object, { x: number; z: number; still: number }>();
  private near: Haunt[] = [];
  private scanned = -1;
  private from = { x: 0, z: 0 };
  private trout: Trout = { x: 0, y: 0, z: 0, pitch: 0, air: -1, rises: 0, leaps: false };
  private fly = { x: 0, y: 0, z: 0, yaw: 0, dips: -1 };
  private waded = new WeakMap<object, { x: number; z: number; /** the stone underfoot, or -1 */ stone: number; /** 0..1, how wet the feet are */ feet: number; /** when the water last rang */ rang: number }>();
  /** 0..1 for each stone of the ford: what feet and rain have left on it */
  private wet = new Array<number>(STONES).fill(0);
  private spots: readonly Haunt[];
  private river: River;
  private depthAt: (x: number, z: number) => number;
  private ford?: Ford;
  private beds: readonly Bed[];
  private nearBeds: Bed[] = [];
  private hens: Moorhen[];
  private presses = new Presses(Array.from({ length: PRESSES }, () => new THREE.Vector4(0, 0, 99, 0)));
  /** where the eye is, how far reeds are drawn, and how hard it blows */
  private view = { value: new THREE.Vector4(0, 0, 0, 0) };
  private darters = new Map<Haunt, Dragonfly>();
  /** whose dragonfly each slot shows */
  private flits: (Haunt | undefined)[] = [];
  /** the clock the reeds sway by */
  private time: { value: number };
  private shoals: (Shoal | FordShoal)[];
  private herons: Heron[];
  private seen: (Shoal | FordShoal)[] = [];
  /** water under each shoal fish, looked up for one in turn at a time */
  private deep = new WeakMap<object, number>();
  private turn = 0;
  private dace = Array.from({ length: SHOALS * DACE }, () => new THREE.Vector4(0, -999, 0, 0));
  /** how hard each shoal swims */
  private haste = new Array<number>(SHOALS).fill(0);
  private crossing?: Crossing;
  private waymark?: Waymark;
  private raised?: readonly Find[];
  /** the ore that stands in the water: how whole it looked last, when a pick last fell on it, and what it is */
  private ore: { x: number; y: number; z: number; mesh: THREE.Object3D; whole: number; hit: number; kind?: string; /** when it was broken out, or 0 */ out: number }[] = [];
  private glimmer = new Glimmer();
  private pond?: FordShoal;
  private frogs: Frog[] = [];
  private skimmers: Haunt[] = [];
  /** who moves by the pool: a dragonfly gets used to somebody who stands still */
  private stirring: Body[] = [];
  private fordNear = false;
  private hurls: { flight: Flight; t: number; /** touches heard */ heard: number; done?: (f: Flight) => void }[] = [];
  private stone = { x: 0, y: 0, z: 0 };
  /** everybody the creatures shy from: the wading, and where a stone has just struck */
  private feared: Body[] = [];
  /** who has just stepped out from standing still, from where, and what was in reach of them */
  private grabs = new Map<Body, { x: number; z: number; t: number; prey: Prey[] }>();
  private caught?: Prey & { t: number; tx: number; tz: number };
  /** where the caught one is drawn */
  private held = 0;
  private best = 0;
  private hinted = false;
  private whole: Uint32Array;
  private drawn = "";

  /** `shared` is the water's own clock and light. `depthAt` is 0..1, how much of a place is water (the terrain's own `waterAt`). */
  constructor(parent: THREE.Object3D, spots: readonly Haunt[], river: River, shared: typeof WATER, depthAt: (x: number, z: number) => number, ford?: Ford, beds: readonly Bed[] = [], pools: readonly Pool[] = []) {
    this.time = shared.uWTime;
    this.shoals = pools.map((p) => new Shoal(p));
    if (ford) {
      const { line, along } = river.courseBy(ford.at.x, ford.at.z);
      const pond = this.pond = new FordShoal(ford, line, along, river.bedAt);
      this.shoals.push(pond);
      this.frogs = Array.from({ length: FROGS }, (_, n) => new Frog(pond, n, river.bedAt));
      const mid = pond.place(3.4, 0), s = line[0] && pond.pool.line.reduce((p, q) => (Math.abs(q.along - pond.pool.along) < Math.abs(p.along - pond.pool.along) ? q : p));
      this.skimmers = Array.from({ length: SKIMMERS }, (_, n) => ({ ...mid, y: ford.face, ux: -s.tx, uz: -s.tz, bank: 0, seed: 61 + n }));
      for (const h of this.skimmers) this.darters.set(h, new Dragonfly(h, []));
    }
    this.herons = stances(pools, depthAt, (x, z) => (!ford || Math.hypot(x - ford.at.x, z - ford.at.z) > 11) && beds.every((b) => Math.hypot(b.x - x, b.z - z) > 2.8)).map((at) => new Heron(at));
    // no trout lies among the stones people cross by
    this.spots = ford ? spots.filter((h) => Math.hypot(h.x - ford.at.x, h.z - ford.at.z) > 3) : spots;
    this.ford = ford;
    this.crossing = ford && new Crossing(ford, river);
    this.waymark = this.crossing && new Waymark(this.crossing.line, this.crossing.ford.at);
    this.river = river;
    this.depthAt = depthAt;
    this.beds = beds;
    this.hens = beds.filter((_, i) => i % 2 === 0).map((b) => new Moorhen(b));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uA: { value: this.a }, uB: { value: this.b }, uWet: { value: this.wet }, uPress: { value: this.presses.at }, uView: this.view, uDace: { value: this.dace }, uHaste: { value: this.haste }, ...shared });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", VERTEX_HEAD).replace("#include <beginnormal_vertex>", VERTEX_POSE).replace("#include <begin_vertex>", "vec3 transformed = lp;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", FRAGMENT_HEAD).replace("#include <color_fragment>", FRAGMENT_REED).replace("#include <normal_fragment_begin>", FRAGMENT_LEAF).replace("#include <opaque_fragment>", FRAGMENT_SUNK);
    };
    mat.customProgramCacheKey = () => "riverlife12";
    this.mesh = tag(new THREE.Mesh(lifeGeometry(ford, beds, Math.min(SHOALS, this.shoals.length), Math.min(HERONS, this.herons.length)), mat), "fx");
    this.mesh.name = "riverlife";
    this.mesh.receiveShadow = true; // in the shade of the trees like the bank they are on, where there are shadows
    this.whole = Uint32Array.from(this.mesh.geometry.getIndex()!.array);
    this.mesh.userData.poses = this.a;
    this.mesh.frustumCulled = false; // placed in the shader; hidden below when nothing is near
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** How many are on show, for tests and the debug hook. */
  shown() {
    const live = (v: THREE.Vector4) => v.w > 0;
    return { caught: this.caught && { what: this.caught.what, cm: this.caught.cm, t: this.caught.t, x: this.a[this.held].x, y: this.a[this.held].y, z: this.a[this.held].z, size: this.a[this.held].w }, best: this.best, frogs: this.frogs.map((f) => ({ ...f.now, state: f.state, seat: f.seat })), skimmers: this.skimmers.map((h) => ({ ...this.darters.get(h)!.now, shown: this.flits.includes(h) })), crossing: this.crossing && { lamps: this.crossing.lamps.map((l) => ({ ...l })), leaves: this.crossing.leaves.map((l) => ({ ...l })), crossed: this.crossing.crossed, call: this.crossing.call }, glint: { x: this.a[GLINT].x, y: this.a[GLINT].y, z: this.a[GLINT].z, shown: this.a[GLINT].w > 0 ? this.b[GLINT].z : 0, running: this.glimmer.running, waits: !!this.waymark?.waits }, ore: this.ore.map((o) => ({ x: o.x, z: o.z, hit: o.hit })), ford: this.ford?.stones, wet: this.ford && [...this.wet], fish: this.a.slice(0, FISH).filter(live).length, flies: this.a.slice(FISH, FISH + FLIES).filter(live).length, darters: this.flits.flatMap((h, i) => { const d = h && this.darters.get(h); return d ? [{ x: d.now.x, y: d.now.y, z: d.now.z, still: d.now.still, perches: d.perches.length, hx: d.home.x, hz: d.home.z, slot: i }] : []; }), hurls: this.hurls.map((h) => ({ t: h.t, skips: h.flight.skips, ashore: h.flight.ashore, touches: h.flight.legs.map((l) => ({ t: l.t + l.dur, x: l.x, y: l.y, z: l.z })), ...stoneAt(h.flight, h.t, { x: 0, y: 0, z: 0 }) })), herons: this.a.slice(STALKS, HURLED).map((v, i) => ({ x: v.x, y: v.y, z: v.z, yaw: this.b[STALKS + i].x, stab: this.b[STALKS + i].y, wing: this.b[STALKS + i].z, live: v.w > 0 })).filter((h) => h.live), hens: this.a.slice(FISH + FLIES, STALKS).map((v, i) => ({ x: v.x, y: v.y, z: v.z, wing: this.b[FISH + FLIES + i].z, live: v.w > 0 })).filter((h) => h.live), shoals: this.seen.map((s) => ({ x: s.at.x, z: s.at.z, haste: s.haste, side: Math.sign(s.pool.across), ford: s instanceof FordShoal, gathered: s instanceof FordShoal ? s.gathered : 0, fish: s.fish.map((f) => ({ ...f })) })), beds: this.nearBeds.map((b) => ({ x: b.x, z: b.z, side: b.side })), pressed: this.presses.at.filter((p) => p.w > 0).length, tris: this.mesh.geometry.drawRange.count / 3, at: this.a.map((v, i) => ({ x: v.x, y: v.y, z: v.z, fly: i >= FISH && i < FISH + FLIES, hen: i >= FISH + FLIES && i < STALKS, heron: i >= STALKS && i < HURLED, up: v.w > 0 && this.b[i].w === 1 })).filter((_, i) => live(this.a[i])), aloft: this.b.slice(0, FISH).filter((v, i) => live(this.a[i]) && v.w === 1).length };
  }

  /** Open water, for a stone: not the ford's dry tops. */
  private face = (x: number, z: number) => (this.ford?.on(x, z) && !this.ford.awash(x, z) ? null : this.river.faceAt(x, z));

  /** Whether somebody standing here and facing so has water to skim a stone over. */
  canSkim(x: number, z: number, yaw: number): boolean {
    return open(x, z, yaw, this.face) !== null;
  }

  /** A stone leaves a hand. `done` hears how it went, when it has. */
  skim(o: Throw, done?: (f: Flight) => void): Flight | null {
    const flight = skim(o, this.face, (x, z) => Math.max(this.river.bedAt(x, z), this.ford?.heightAt(x, z) ?? -Infinity));
    if (!flight) return null;
    if (this.hurls.length >= HURLS) this.hurls.shift();
    this.hurls.push({ flight, t: 0, heard: 0, done });
    return flight;
  }

  private cross(s: Scene, splash: Splash) {
    const c = this.crossing;
    if (!c) return;
    this.waymark!.update(s.dt, s.eye, s.lead, this.rests);
    const worked = this.glimmer.lit > 0 && this.waymark!.worked();
    if (worked) s.tell?.(worked);
    c.call = this.waymark!.call;
    c.update(s.now, s.dt, s.bodies, s.dark, (l) => splash(l.x, l.y, l.z, 0, "kindle"), (b, bank) => {
      const line = b === s.eye ? this.waymark!.over(bank, s.lead) : null;
      if (line) s.tell?.(line);
    });
    const near = this.fordNear = (c.ford.at.x - s.eye.x) ** 2 + (c.ford.at.z - s.eye.z) ** 2 < SEEN * SEEN;
    c.leaves.forEach((l, i) => {
      this.a[ADRIFT + i].set(l.x, l.y, l.z, near ? l.size : 0);
      this.b[ADRIFT + i].set(l.yaw, l.pitch, 0, 5);
    });
    c.lamps.forEach((l, i) => {
      this.a[LIT + i].set(l.x, l.y, l.z, near ? l.glow : 0);
      this.b[LIT + i].set(0, 0, l.calls, 6);
    });
  }

  /** Rocks on the bed grow up out of the water from where they lie, so that they are seen from the bank: the place, and how near one must come, stay as they are. */
  private raise(finds: readonly Find[]) {
    this.ore = [];
    for (const f of finds) {
      const look = f.mesh?.children[0], face = look && this.river.faceAt(f.x, f.z);
      if (!f.mesh || !look || face == null || f.y >= face) continue;
      f.mesh.updateWorldMatrix(true, true);
      const top = new THREE.Box3().setFromObject(look).max.y - f.mesh.getWorldPosition(new THREE.Vector3()).y;
      look.scale.y *= Math.max(1, (face + PROUD - f.y) / (top / f.mesh.scale.y));
      this.ore.push({ x: f.x, y: face, z: f.z, mesh: f.mesh, whole: f.mesh.scale.x, hit: -Infinity, kind: f.kind, out: 0 });
    }
  }

  /** A blow makes a rock start (it is drawn a little smaller): then the water jumps round it, and what swims near is off. */
  private strike(s: Scene, splash: Splash) {
    for (const o of this.ore) {
      const whole = o.mesh.scale.x, struck = o.whole > 0.95 && o.whole - whole > 0.02 && s.now - o.hit > 0.4;
      o.whole = whole;
      o.out = whole > SPENT ? 0 : o.out || s.now;
      if (!struck || Math.hypot(o.x - s.eye.x, o.z - s.eye.z) > SEEN) continue;
      o.hit = s.now;
      const d = Math.hypot(s.eye.x - o.x, s.eye.z - o.z) || 1, x = o.x + ((s.eye.x - o.x) / d) * 0.7, z = o.z + ((s.eye.z - o.z) / d) * 0.7;
      this.river.ring(x, z, 1);
      splash(x, o.y, z, 0.8, "fall");
    }
  }

  /** Where the ore comes back first, once all of a kind is broken out: what went first (a vein takes as long as the next). */
  private rests = (said: string) => {
    let first: (typeof this.ore)[number] | null = null;
    for (const kind of ORES) {
      const all = this.ore.filter((o) => o.kind === kind);
      if (!all.length || all.some((o) => !o.out) || (first && !said.toLowerCase().includes(kind))) continue;
      first = all.reduce((a, b) => (b.out < a.out ? b : a));
    }
    return first;
  };

  /** Light on the water by what they are after. */
  private glint(s: Scene) {
    const w = this.waymark, g = this.glimmer;
    if (w) g.update(s.dt, s.eye, w.seek, this.crossing!.line, (at) => w.water(at, this.river.bedAt), (x, z) => this.river.faceAt(x, z), (x, z) => this.river.ring(x, z, 0.4), w.waits);
    this.a[GLINT].set(g.x, g.y, g.z, g.on ? 1 : 0);
    this.b[GLINT].set(0, 0, g.lit * g.full, 8);
  }

  /** The frogs: only met with near the ford, and put back where they sat when nobody is. */
  private sit(s: Scene, splash: Splash) {
    const pond = this.pond;
    if (!pond) return;
    this.stirring = s.bodies.filter((b) => pond.stillness(b) < 4);
    this.frogs.forEach((frog, i) => {
      const A = this.a[CROAKERS + i];
      if (!this.fordNear || i >= FROGS_SHOWN[s.quality]) { A.w = 0; return; }
      const f = frog.update(s.now, s.dt, s.bodies, (b) => pond.stillness(b), (x, z, into) => {
        this.river.ring(x, z, into ? 1 : 0.5);
        splash(x, frog.now.y, z, 0, into ? "sink" : "rise");
      });
      A.set(f.x, f.y, f.z, f.size);
      this.b[CROAKERS + i].set(f.yaw, f.pitch, f.sunk ? -1 - f.legs : f.legs, 7);
    });
  }

  private hurl(s: Scene, splash: Splash) {
    this.feared.length = 0;
    this.feared.push(...s.bodies);
    for (const h of this.hurls) {
      h.t += s.dt;
      const { legs, ashore, over } = h.flight;
      for (; h.heard < legs.length && legs[h.heard].t + legs[h.heard].dur <= h.t; h.heard++) {
        const l = legs[h.heard], last = h.heard === legs.length - 1;
        if (last && ashore) splash(l.x, l.y, l.z, 0, "clack");
        else {
          this.river.ring(l.x, l.z, last ? 0.9 : 0.8);
          splash(l.x, l.y, l.z, last ? 0.35 : 0.3, last ? "sink" : "skip");
        }
        if (last) h.done?.(h.flight);
      }
      const l = legs[h.heard - 1];
      if (l && h.t - l.t - l.dur < STARTLE) this.feared.push(l);
      if (h.t >= over) h.heard = Infinity;
    }
    this.hurls = this.hurls.filter((h) => h.heard !== Infinity);
    for (let i = 0; i < HURLS; i++) {
      const h = this.hurls[i], A = this.a[HURLED + i];
      if (!h) { A.w = 0; continue; }
      const p = stoneAt(h.flight, h.t, this.stone), end = h.flight.legs[h.flight.legs.length - 1];
      A.set(p.x, p.y, p.z, Math.min(1, (h.flight.over - h.t) * 4));
      // it spins flat, nose a little up, till it stops
      this.b[HURLED + i].set(h.flight.yaw + Math.min(h.t, end.t + end.dur) * 24, 0, 0, 5);
    }
  }

  update(scene: Scene, splash: Splash) {
    this.wade(scene, splash);
    this.hurl(scene, splash);
    this.cross(scene, splash);
    this.sit(scene, splash);
    if (scene.finds && scene.finds !== this.raised) this.raise(this.raised = scene.finds);
    this.strike(scene, splash);
    const struck = this.ore.filter((o) => scene.now - o.hit < STARTLE);
    this.feared.push(...struck);
    const s: Scene = this.hurls.length || struck.length ? { ...scene, bodies: this.feared } : scene;
    for (let i = 0; i < STONES; i++) this.wet[i] = Math.max(this.wet[i] - s.dt / DRY, Math.min(1, s.foul * 1.2) * (s.rain ?? 0));
    // twice a second, and at once for somebody set down somewhere else
    if (Math.abs(s.now - this.scanned) > 0.5 || Math.hypot(s.eye.x - this.from.x, s.eye.z - this.from.z) > 5) {
      this.scanned = s.now;
      this.from = { x: s.eye.x, z: s.eye.z };
      const off = (h: { x: number; z: number }) => (h.x - s.eye.x) ** 2 + (h.z - s.eye.z) ** 2;
      this.near = this.spots.filter((h) => off(h) < SEEN * SEEN).sort((p, q) => off(p) - off(q)).slice(0, FISH);
      const far = BEDS_SEEN[s.quality];
      this.nearBeds = this.beds.filter((b) => off(b) < (far + 3) ** 2);
      this.seen = this.shoals.filter((p) => off(p.at) < SEEN * SEEN).sort((p, q) => off(p.at) - off(q.at)).slice(0, SHOALS_SHOWN[s.quality]);
      this.hens.sort((p, q) => off(p.bed) - off(q.bed));
      for (const h of this.kept.keys()) if (!this.near.includes(h) && !this.skimmers.includes(h)) this.kept.delete(h);
    }
    const [fish, flies] = SHOWN[s.quality], hens = HENS_SHOWN[s.quality];
    const out = s.dark < 0.45 && s.foul < 0.35;
    for (const b of scene.bodies) {
      const was = this.stood.get(b);
      if (was && was.still >= CATCH.still) this.reach(b, was, scene);
      if (!was || Math.hypot(b.x - was.x, b.z - was.z) > 0.12) this.stood.set(b, { x: b.x, z: b.z, still: 0 });
      else was.still += s.dt;
    }
    for (let i = 0; i < FISH; i++) this.place(i, i < fish ? this.near[i] : undefined, s, splash);
    this.grab(s, splash, fish - 1);
    for (let i = 0; i < FLIES; i++) this.flit(FISH + i, out && i < flies ? (this.fordNear && i >= flies - this.skimmers.length ? this.skimmers[i - flies + this.skimmers.length] : this.near[i]) : undefined, s, splash);
    const brushed = this.presses.update(s.dt, scene.bodies, (b) => this.nearBeds.some((d) => (d.x - b.x) ** 2 + (d.z - b.z) ** 2 < 20));
    if (brushed) splash(brushed.x, s.eyeY ?? 0, brushed.z, 0, "reeds");
    this.view.value.set(s.eye.x, s.eye.z, BEDS_SEEN[s.quality], Math.min(1, s.foul));
    for (let i = 0; i < HENS; i++) this.swim(FISH + FLIES + i, i < hens ? this.hens[i] : undefined, s, splash);
    this.stalk(s, splash);
    this.seen.forEach((shoal, k) => {
      shoal.update(s.now, s.dt, s.bodies, (x: number, z: number, cue?: "dart") => { this.river.ring(x, z, cue ? 0.9 : 0.5); splash(x, shoal.fish[0].y, z, 0, cue ?? "rise"); });
      this.haste[k] = shoal.haste;
      const next = this.turn++ % DACE;
      shoal.fish.forEach((f, i) => {
        let deep = this.deep.get(f);
        if (deep === undefined || i === next) this.deep.set(f, (deep = Math.min(3, Math.max(0, f.y - this.river.bedAt(f.x, f.z)))));
        // the depth rides on the heading, in turns of 8 (see VERTEX_POSE): a phone has few uniforms to spare
        this.dace[k * DACE + i].set(f.x, f.y, f.z, Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw)) + 8 * Math.round(deep * 32));
      });
    });
    this.glint(s);
    this.pick(s.quality === "low");
    this.mesh.visible = this.near.length > 0 || this.seen.length > 0 || this.nearBeds.length > 0 || this.a[STALKS].w > 0 || this.hurls.length > 0 || this.fordNear || this.a[GLINT].w > 0;
  }

  /** Hands the card only what is on show, so that a phone does not carry every bed on the river. */
  private pick(low: boolean) {
    const { spans } = this.mesh.geometry.userData as { spans: [number, number, number?][] };
    const show: number[] = [];
    for (let i = 0; i < MOVERS; i++) if (this.a[i].w > 0) show.push(i);
    for (let i = MOVERS; i < GROWN; i++) if (spans[i] && this.wet[i - MOVERS] > 0) show.push(i);
    this.seen.forEach((_, k) => show.push(SHOALED + k));
    for (const b of this.nearBeds) show.push(GROWN + this.beds.indexOf(b));
    const key = show.join() + low + this.crossing?.lamps.map((l) => l.calls > 0);
    if (key === this.drawn) return;
    this.drawn = key;
    const index = this.mesh.geometry.getIndex()!;
    let n = 0;
    for (const i of show) {
      const [from, all, thin] = spans[i], spare = i === LIT || i === LIT + 1 ? !this.crossing?.lamps[i - LIT].calls : low, count = spare ? (thin ?? all) : all;
      (index.array as Uint32Array).set(this.whole.subarray(from, from + count), n);
      n += count;
    }
    index.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n);
  }

  private swim(i: number, hen: Moorhen | undefined, s: Scene, splash: Splash) {
    const A = this.a[i], B = this.b[i];
    if (!hen || (hen.bed.x - s.eye.x) ** 2 + (hen.bed.z - s.eye.z) ** 2 > SEEN * SEEN) { A.w = 0; return; }
    const h = hen.update(s.now, s.dt, s.bodies);
    if (h.mark) {
      const down = h.mark === "land";
      this.river.ring(h.x, h.z, down ? 0.9 : 0.4);
      splash(h.x, h.y, h.z, down ? 0.5 : 0.25, h.mark);
      if (h.mark === "patter" && h.off) splash(h.x, h.y, h.z, 0, "call");
    }
    A.set(h.x, h.y, h.z, 1.3);
    B.set(h.yaw, 0, h.wing, 3);
  }

  /** The nearest herons. A bird keeps its slot while it is in sight. */
  private stalk(s: Scene, splash: Splash) {
    let n = 0;
    // on a phone no further than the trout, so that it never calls for a draw of its own
    const far = s.quality === "low" ? SEEN : HERON_SEEN;
    for (const heron of this.herons) {
      // met from a little beyond where it is drawn, so that it is standing by the time it is seen
      if (!heron.at.some((p) => (p.x - s.eye.x) ** 2 + (p.z - s.eye.z) ** 2 < (far + 6) ** 2)) continue;
      const h = heron.update(s.now, s.dt, s.bodies);
      if (n >= HERONS || (h.x - s.eye.x) ** 2 + (h.z - s.eye.z) ** 2 > far ** 2) continue;
      if (h.mark === "stab") {
        this.river.ring(h.bx, h.bz, 0.55);
        splash(h.bx, h.y, h.bz, 0.3, "rise");
      } else if (h.mark) {
        this.river.ring(h.x, h.z, 0.6);
        splash(h.x, h.y, h.z, 0.35, h.mark === "up" ? "heron" : "foot");
      }
      this.a[STALKS + n].set(h.x, h.y, h.z, HERON.size);
      this.b[STALKS + n].set(h.yaw, h.stab, h.wing, 4);
      n++;
    }
    for (; n < HERONS; n++) this.a[STALKS + n].w = 0;
  }

  /** The water bends away from whoever walks in it. Foam and spray are the ground-effects lane's (FORD-01). */
  /** How high the water stands at a place in it. */
  private faceAt(x: number, z: number) {
    const off = (p: { x: number; z: number }) => (p.x - x) ** 2 + (p.z - z) ** 2;
    return this.river.courseBy(x, z).line.reduce((p, q) => (off(q) < off(p) ? q : p)).y;
  }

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
          splash(b.x, ford.face, b.z, 0.45, "foot");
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
        if (gone >= 1.1) splash(b.x, this.faceAt(b.x, b.z), b.z, 0.3, "foot"); // and every stride throws some up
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
    if (!k) this.kept.set(h, (k = { rises: f.rises, aloft: f.air >= 0, dips: -1, ox: 0, oz: 0, vx: 0, vz: 0, calm: 0, lx: 0, lz: 0, fed: -1 }));
    let yaw = Math.atan2(h.ux, h.uz), haste = 0;
    const x = f.x + k.ox + k.lx, z = f.z + k.oz + k.lz;
    let host: Body | undefined, still = WATCH.after;
    for (const b of s.bodies) {
      const dx = x - b.x, dz = z - b.z, stood = this.stood.get(b)?.still ?? 0;
      if (stood >= still && (b.x - h.x) ** 2 + (b.z - h.z) ** 2 < WATCH.reach ** 2) { host = b; still = stood; }
      const shy = stood >= WATCH.after ? WATCH.near : k.lx || k.lz ? WATCH.start : SHY.fish;
      if (k.calm > 0 || dx * dx + dz * dz > shy * shy) continue;
      // away along the stream, whichever way that is, and never up the bank
      const way = dx * h.ux + dz * h.uz >= 0 ? 1 : -1;
      k.vx = h.ux * way * 6.5;
      k.vz = h.uz * way * 6.5;
      k.calm = 5;
      k.ox += k.lx;
      k.oz += k.lz;
      k.lx = k.lz = 0;
      this.river.ring(x, z, 0.8);
      splash(x, h.y, z, 0.35, "rise");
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
    // over to whoever it has forgotten is there: in open water, and to one side, where they do not stand in their own light
    let wx = 0, wz = 0, bite = -9, took = -1;
    if (host && !away) {
      const dx = host.x - h.x, dz = host.z - h.z, on = dx * h.ux + dz * h.uz, over = dz * h.ux - dx * h.uz;
      const a = Math.max(-3.5, Math.min(3.5, on + (on > 0 ? -1 : 1) * WATCH.beside)), c = Math.sign(over) * Math.min(WATCH.out, Math.max(0, Math.abs(over) - 1.6));
      wx = h.ux * a - h.uz * c;
      wz = h.uz * a + h.ux * c;
      const t = still - WATCH.after - WATCH.settle;
      took = Math.floor(t / WATCH.every);
      bite = t - took * WATCH.every;
      if (bite > WATCH.every - RISE.up) bite -= WATCH.every;
      if (t < -RISE.up) bite = -9;
    }
    const tx = wx - k.lx, tz = wz - k.lz, go = Math.min(1, (s.dt * WATCH.pace) / (Math.hypot(tx, tz) || 1));
    k.lx += tx * go;
    k.lz += tz * go;
    const aloft = f.air >= 0 && !away;
    if (aloft !== k.aloft) {
      k.aloft = aloft;
      if (!away) {
        this.river.ring(x, z, 1);
        splash(x, h.y, z, aloft ? 0.6 : 1, aloft ? "leap" : "fall");
      }
    } else if (f.rises !== k.rises && !f.leaps && !away) { // only took a fly
      this.river.ring(x, z, 0.9);
      splash(x, h.y, z, 0.15, "rise");
    }
    k.rises = f.rises;
    const own = aloft ? 0 : upAt(bite), up = away || aloft ? 0 : Math.max(own, f.up ?? 0);
    if (took > k.fed && took >= 0 && !aloft) {
      this.river.ring(x, z, 0.9);
      splash(x, h.y, z, 0.15, "rise");
      const line = host === s.eye ? this.waymark?.fed() : null;
      if (line) s.tell?.(line);
    }
    k.fed = took;
    A.set(x, aloft ? f.y : h.y - 0.24 + LIFT * up, z, 1.15 + hash(h.seed + 3) * 0.6);
    // over a half, it is seen as what is out of the water is
    B.set(yaw, aloft ? f.pitch : up ? (own > (f.up ?? 0) ? tilt(bite) : f.pitch) : 0, haste, aloft ? 1 : up * 0.7);
  }

  /** What lies within reach of somebody who has stood still so long that the fish forgot them: they step at one, and may have it. */
  private reach(b: Body, was: { x: number; z: number; still: number }, s: Scene) {
    const near = (f: { x: number; z: number }) => Math.hypot(f.x - was.x, f.z - was.z) < CATCH.reach, stirs = Math.hypot(b.x - was.x, b.z - was.z) > 0.12;
    if (!stirs && (this.hinted || b !== s.eye || was.still < CATCH.hint)) return;
    const prey: Prey[] = [];
    for (let i = 0; i < SHOWN[s.quality][0]; i++) {
      const h = this.near[i], A = this.a[i];
      if (h && A.w > 0 && near(A) && A.y < h.y) prey.push({ x: A.x, y: h.y, z: A.z, size: A.w, cm: Math.round(A.w * 27), what: "trout" });
    }
    this.pond?.fish.slice(0, DACE_LOW).forEach((f, i) => {
      const k = hash(i * 3 + 7);
      if (near(f)) prey.push({ x: f.x, y: this.ford!.face, z: f.z, size: 0.7 + k * 0.25, cm: Math.round(10 + k * 9), what: "dace" });
    });
    if (!prey.length) return;
    if (stirs) this.grabs.set(b, { x: was.x, z: was.z, t: 0, prey });
    else { this.hinted = true; s.tell?.("They have forgotten you are there. Step at one to catch it."); }
  }

  /** The step decides: the fish nearest to the way it went is had. It leaps from their hands, and is off down the stream. */
  private grab(s: Scene, splash: Splash, slot: number) {
    for (const [b, g] of this.grabs) {
      g.t += s.dt;
      const dx = b.x - g.x, dz = b.z - g.z, gone = Math.hypot(dx, dz);
      if (gone < CATCH.step && g.t < 1.5) continue;
      this.grabs.delete(b);
      if (gone < CATCH.step || gone > 4 || !(this.depthAt(b.x, b.z) > WATERLINE || this.ford?.on(b.x, b.z))) continue;
      const wide = (f: Prey) => { const ex = f.x - g.x, ez = f.z - g.z; return (ex * dx + ez * dz) / gone < 0.2 ? Infinity : Math.abs(ex * dz - ez * dx) / gone; };
      const f = g.prey.reduce((p, q) => (wide(q) < wide(p) ? q : p));
      if (wide(f) > CATCH.wide) continue;
      const o = this.river.courseBy(f.x, f.z), at = o.line.reduce((p, q) => ((q.x - f.x) ** 2 + (q.z - f.z) ** 2 < (p.x - f.x) ** 2 + (p.z - f.z) ** 2 ? q : p));
      this.caught = { ...f, t: 0, tx: at.tx, tz: at.tz };
      this.river.ring(f.x, f.z, 1);
      splash(f.x, f.y, f.z, 0.9, "leap");
      if (b !== s.eye) continue;
      this.hinted = true;
      s.tell?.(landed(f, this.best));
      this.best = Math.max(this.best, f.cm);
    }
    const f = this.caught;
    if (!f) return;
    f.t += s.dt;
    const k = Math.min(1, f.t / CATCH.time), x = f.x + f.tx * CATCH.on * k, z = f.z + f.tz * CATCH.on * k;
    // it takes the place of the trout furthest off, so no more are drawn than were; and it fights all the way
    this.held = slot;
    this.a[slot].set(x, f.y + 4 * CATCH.up * k * (1 - k), z, Math.max(f.size, 1.1));
    this.b[slot].set(Math.atan2(f.tx, f.tz) + Math.sin(f.t * 17) * 0.5, Math.cos(Math.PI * k) * 0.8, 1, 1.25);
    if (k < 1) return;
    this.caught = undefined;
    this.river.ring(x, z, 1);
    splash(x, f.y, z, 0.7, "fall");
  }

  private flit(i: number, h: Haunt | undefined, s: Scene, splash: Splash) {
    const A = this.a[i], B = this.b[i];
    if (!h) { A.w = 0; this.flits[i - FISH] = undefined; return; }
    let d = this.darters.get(h);
    if (!d) this.darters.set(h, (d = new Dragonfly(h, this.perches(h))));
    // (they thin out as the light goes)
    this.flits[i - FISH] = h;
    const skims = this.skimmers.includes(h);
    const f = (skims ? skimming : flyAt)(h, s.now, this.fly), [ex, ez, far] = [s.eye.x, s.eye.z, BEDS_SEEN[s.quality] - 6];
    const at = d.update(s.now, s.dt, f, skims ? this.stirring : s.bodies, this.time.value, Math.min(1, s.foul), (p) => !p.reed || (p.x - ex) ** 2 + (p.z - ez) ** 2 < far * far);
    if (at.off) splash(at.x, at.y, at.z, 0, "whirr");
    let k = this.kept.get(h);
    if (!k && skims) this.kept.set(h, (k = { rises: 0, aloft: false, dips: -1, ox: 0, oz: 0, vx: 0, vz: 0, calm: 0, lx: 0, lz: 0, fed: -1 }));
    if (k) {
      if (f.dips >= 0 && f.dips !== k.dips && at.astray < (skims ? 0.4 : 0.1) && at.y < h.y + (skims ? 0.2 : 0.1)) this.river.ring(at.x, at.z, 0.35);
      k.dips = f.dips;
    }
    A.set(at.x, at.y, at.z, Math.max(0.05, Math.min(at.grown, (0.45 - s.dark) * 10)));
    B.set(at.yaw, -at.pitch, h.seed % 3, 2 + at.still * 0.4);
  }

  /** What the dragonfly of a haunt may settle on: bulrush heads, and a ford's dry stones. */
  private perches(h: Haunt): Perch[] {
    const off = (p: { x: number; z: number }) => Math.hypot(p.x - h.x, p.z - h.z);
    const out: Perch[] = this.beds.filter((b) => off(b) < 8).flatMap((b) => b.reeds).filter((r) => r.head && off(r) < 6).map((r) => ({ x: r.x, y: r.y, z: r.z, reed: r }));
    for (const s of this.ford?.stones ?? []) if (s.top > 0 && off(s) < 6) out.push({ x: s.x, y: this.ford!.face + s.top, z: s.z });
    return out.sort((p, q) => off(p) - off(q)).slice(0, 5);
  }
}

/**
 * One trout, one dragonfly and one moorhen, repeated for every slot, nose toward +z; then, in place, the wet tops of a
 * ford's dry stones and the reeds. `userData.spans` is where each slot's triangles stand in the index.
 */
export function lifeGeometry(ford?: Ford, beds: readonly Bed[] = [], shoals = 0, herons = 0): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], slot: number[] = [], root: number[] = [], idx: number[] = [];
  const spans: [number, number, number?][] = [];
  const put = (i: number, p: number[], n: number[], c: number[], r = [0, 0, 0, 0]) => { root.push(...r); pos.push(...p); nor.push(...n); col.push(...c); slot.push(i); return slot.length - 1; };
  const fin = (i: number, pts: number[][], n: number[], c: number[]) => {
    const v = pts.map((p) => put(i, p, n, c));
    for (let k = 2; k < v.length; k++) idx.push(v[0], v[k - 1], v[k]);
  };
  // half-height, half-width and lift of the body, nose to tail
  const cut: [number, number, number, number][] = [[0.27, 0.008, 0.008, 0], [0.2, 0.042, 0.03, 0.002], [0.07, 0.066, 0.042, 0], [-0.08, 0.05, 0.03, 0.002], [-0.2, 0.02, 0.012, 0.004]];
  const back = [0.16, 0.13, 0.07, 1], flank = [0.46, 0.38, 0.22, 1], belly = [0.72, 0.62, 0.45, 1], web = [0.3, 0.19, 0.1, 0.9];
  for (let i = 0; i < FISH; i++) {
    const from = idx.length;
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
    spans[i] = [from, idx.length - from];
  }
  for (let j = 0; j < FLIES; j++) {
    const i = FISH + j, from = idx.length;
    const body = [1, 1, 1, 1], chest = [0.4, 0.4, 0.42, 1], wing = [0.62, 0.66, 0.66, 0.5];
    for (const n of [[1, 0, 0], [0, 1, 0]]) {
      const w = (s: number, r: number, z: number) => [n[1] * s * r, n[0] * s * r, z];
      fin(i, [w(-1, 0.007, 0.065), w(1, 0.007, 0.065), w(1, 0.015, 0.05), w(1, 0.013, 0.0), w(-1, 0.013, 0.0), w(-1, 0.015, 0.05)], n, chest);
      fin(i, [w(-1, 0.006, 0.0), w(1, 0.006, 0.0), w(1, 0.0065, -0.11), w(-1, 0.0065, -0.11)], n, body);
    }
    for (const s of [-1, 1]) for (const [z, sweep] of [[0.032, 0.012], [0.008, -0.022]]) fin(i, [[0, 0.01, z], [s * 0.075, 0.013, z + sweep + 0.012], [s * 0.1, 0.013, z + sweep], [s * 0.07, 0.012, z + sweep - 0.014]], [0, 1, 0], wing);
    spans[i] = [from, idx.length - from];
  }
  for (let j = 0; j < HENS; j++) {
    const i = FISH + FLIES + j, from = idx.length;
    const slate = [0.045, 0.05, 0.066, 1], brown = [0.115, 0.08, 0.05, 1], white = [0.75, 0.74, 0.68, 1], red = [0.62, 0.07, 0.03, 1], gold = [0.8, 0.52, 0.08, 1];
    // rows from stern to breast, then up the neck: [z, y, half-width, half-height]
    const loft = (cuts: number[][], paint: (row: number, c: number) => number[]) => {
      const rows = cuts.map(([z, y, w, h], r) => Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
        return put(i, [s * w, y + c * h, z], [s, c, 0], paint(r, c));
      }));
      for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < 6; k++) {
        const a = rows[r][k], b = rows[r][(k + 1) % 6], c = rows[r + 1][k], d = rows[r + 1][(k + 1) % 6];
        idx.push(a, c, b, b, c, d);
      }
    };
    loft([[-0.19, 0.1, 0.008, 0.012], [-0.11, 0.055, 0.055, 0.045], [0.01, 0.045, 0.072, 0.062], [0.1, 0.05, 0.05, 0.055], [0.135, 0.065, 0.012, 0.02]], (r, c) => (r === 0 ? white : c > 0.3 && r < 3 ? brown : slate));
    loft([[0.09, 0.07, 0.03, 0.03], [0.125, 0.15, 0.021, 0.024], [0.15, 0.185, 0.027, 0.029], [0.182, 0.18, 0.012, 0.015]], (r) => (r === 3 ? red : slate));
    fin(i, [[-0.012, 0.187, 0.178], [0.012, 0.187, 0.178], [0, 0.168, 0.228]], [0, 1, 0.3], gold);
    for (const s of [-1, 1]) {
      fin(i, [[s * 0.066, 0.075, -0.09], [s * 0.074, 0.062, 0.06], [s * 0.074, 0.05, -0.07]], [s, 0.3, 0], white);
      fin(i, [[s * 0.076, 0.085, 0.075], [s * 0.2, 0.09, 0.07], [s * 0.33, 0.085, 0.0], [s * 0.2, 0.08, -0.07], [s * 0.076, 0.078, -0.07]], [0, 1, 0], brown);
    }
    spans[i] = [from, idx.length - from];
  }
  for (let j = 0; j < herons; j++) {
    const from = idx.length;
    heronShape((p, n, c, r) => put(STALKS + j, p, n, c, r), idx);
    spans[STALKS + j] = [from, idx.length - from];
  }
  for (let j = 0; j < HURLS; j++) {
    // a flat river stone, no rounder than it need be
    const i = HURLED + j, from = idx.length, pale = [0.5, 0.48, 0.43, 1], dim = [0.12, 0.12, 0.12, 1];
    const top = put(i, [0, 0.03, 0], [0, 1, 0], pale), under = put(i, [0, -0.03, 0], [0, -1, 0], dim);
    const rim = Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * Math.PI * 2; return put(i, [Math.sin(a) * 0.115, 0, Math.cos(a) * 0.09], [Math.sin(a), 0.5, Math.cos(a)], pale); });
    rim.forEach((v, k) => { const n = rim[(k + 1) % 7]; idx.push(top, v, n, under, n, v); });
    spans[i] = [from, idx.length - from];
  }
  for (let j = 0; j < FROGS; j++) {
    // a frog, haunches up and eyes on top. `aRoot.x` is how far a point goes back when the legs are kicked out.
    const i = CROAKERS + j, from = idx.length;
    const back = [[0.21, 0.27, 0.05, 1], [0.17, 0.28, 0.06, 1], [0.27, 0.22, 0.07, 1]][j % 3], flank = [0.36, 0.38, 0.13, 1], pale = [0.6, 0.52, 0.3, 1], dark = [0.03, 0.022, 0.012, 1];
    const ringAt = (z: number, y: number, w: number, h: number) => [0, 1, 2, 3].map((k) => { const a = (k / 4) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); return put(i, [s * w, y + c * h, z], [s, c + 0.3, 0.1], c > 0.2 ? back : c < -0.2 ? pale : flank); });
    const nose = put(i, [0, 0.09, 0.19], [0, 0.6, 0.8], back), head = ringAt(0.07, 0.1, 0.092, 0.062), hips = ringAt(-0.07, 0.065, 0.085, 0.062), rump = put(i, [0, 0.03, -0.16], [0, 0.6, -0.8], back);
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; idx.push(nose, head[k], head[n], head[k], hips[k], head[n], head[n], hips[k], hips[n], hips[k], rump, hips[n]); }
    for (const s of [-1, 1]) {
      // an eye, a haunch with its knee up, a long foot, an arm
      fin(i, [[s * 0.02, 0.135, 0.125], [s * 0.085, 0.105, 0.075], [s * 0.052, 0.185, 0.075]], [s * 0.4, 0.8, 0.5], dark);
      const leg = (pts: number[][], c: number[]) => { const v = pts.map(([x, y, z, kick]) => put(i, [s * x, y, z], [s * 0.4, 0.9, 0], c, [kick, 0, 0, 0])); for (let k = 2; k < v.length; k++) idx.push(v[0], v[k - 1], v[k]); };
      leg([[0.03, 0.1, -0.1, 0], [0.135, 0.115, 0.03, 0.2], [0.17, 0.005, -0.02, 0.24], [0.09, 0.0, -0.17, 0.12]], flank);
      leg([[0.1, 0.014, -0.1, 0.2], [0.24, 0.014, 0.07, 0.42], [0.13, 0.014, 0.1, 0.42]], back);
      leg([[0.03, 0.09, 0.1, 0], [0.095, 0.085, 0.03, 0.05], [0.13, 0.004, 0.13, 0.12]], flank);
    }
    // each face turned the way it is lit, or its light is taken from the wrong side
    for (let k = from; k < idx.length; k += 3) {
      const [a, b, c] = [idx[k], idx[k + 1], idx[k + 2]].map((v) => new THREE.Vector3().fromArray(pos, v * 3));
      if (b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3().fromArray(nor, idx[k] * 3).add(new THREE.Vector3().fromArray(nor, idx[k + 1] * 3))) < 0) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    }
    spans[i] = [from, idx.length - from];
  }
  if (ford) for (let j = 0; j < LEAVES; j++) {
    // a fallen leaf, a little cupped
    const i = ADRIFT + j, from = idx.length, c = [[0.5, 0.2, 0.05, 1], [0.55, 0.36, 0.07, 1], [0.34, 0.12, 0.05, 1]][j % 3];
    const rib = [put(i, [0, 0, 0.13], [0, 1, 0], c), put(i, [0, 0, -0.11], [0, 1, 0], c)];
    for (const s of [-1, 1]) {
      const [p, q] = [put(i, [s * 0.075, 0.022, 0.03], [-s * 0.3, 1, 0], c), put(i, [s * 0.055, 0.02, -0.06], [-s * 0.3, 1, 0], c)];
      idx.push(rib[0], p, rib[1], p, q, rib[1]);
    }
    spans[i] = [from, idx.length - from];
  }
  if (ford) for (let j = 0; j < LAMPS; j++) {
    // the glow, then the flame before it; both turn to the eye. The colour is what is seen, whatever the hour.
    const i = LIT + j, from = idx.length;
    const mid = put(i, [0, 0.12, -0.02], [0, 0, 1], [1, 0.52, 0.16, 0.42]);
    const [inner, rim] = [[0.17, 0.15], [0.52, 0]].map(([r, a0]) => Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * Math.PI * 2; return put(i, [Math.sin(a) * r, 0.12 + Math.cos(a) * r, -0.02], [0, 0, 1], [1, 0.45, 0.12, a0]); }));
    inner.forEach((v, k) => { const n = (k + 1) % 10; idx.push(mid, v, inner[n], v, rim[k], inner[n], inner[n], rim[k], rim[n]); });
    const heart = put(i, [0, 0.07, 0.02], [0, 0, 1], [1, 0.93, 0.62, 1]);
    const edge = [[0, 0], [0.045, 0.03], [0.055, 0.08], [0.028, 0.16], [0, 0.26], [-0.028, 0.16], [-0.055, 0.08], [-0.045, 0.03]].map(([x, y]) => put(i, [x, y, 0.02], [0, 0, 1], [1, 0.5, 0.1, 1]));
    edge.forEach((v, k) => idx.push(heart, v, edge[(k + 1) % edge.length]));
    const quiet = idx.length - from;
    // sparks stand over it while it calls, to be seen past the bushes. aRoot: a spark's time, its drift, its size, and that it is one
    for (let n = 0; n < SPARKS; n++) {
      const v = [[0, -1], [0.7, 0], [0, 1.3], [-0.7, 0]].map(([x, y]) => put(i, [x, y, 0.01], [0, 0, 1], [1, 0.4, 0.06, 1], [n / SPARKS, hash(n + 3.5) * 2 - 1, 0.6 + 0.4 * hash(n + 9.5), 1]));
      idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    }
    spans[i] = [from, idx.length - from, quiet];
  }
  if (ford) {
    // a glint is a star of four thin points. aRoot: where on the water, and its time
    const from = idx.length;
    for (let n = 0; n < GLITTER; n++) {
      const a = n * 2.39996, r = Math.sqrt((n + 0.5) / GLITTER) * SPREAD, w = 0.13;
      const root = [Math.sin(a) * r, Math.cos(a) * r, hash(n + 5.5), 1];
      const v = [[0, 1], [w, w], [1, 0], [w, -w], [0, -1], [-w, -w], [-1, 0], [-w, w]].map(([x, y]) => put(GLINT, [x, y, 0], [0, 1, 0], [1, 0.74, 0.32, 1], root));
      idx.push(v[7], v[0], v[1], v[1], v[2], v[3], v[3], v[4], v[5], v[5], v[6], v[7], v[1], v[3], v[5], v[1], v[5], v[7]);
    }
    spans[GLINT] = [from, idx.length - from];
  }
  ford?.stones.forEach((s, i) => {
    if (s.top < 0) return; // awash: the river's own shader wets it
    const f = film(s, ford.face, i);
    const v = f.at.map(([x, y, z, w]) => put(MOVERS + i, [x, y, z], [0, 1, 0], [1, 1, 1, w]));
    const from = idx.length;
    idx.push(...f.idx.map((k) => v[k]));
    spans[MOVERS + i] = [from, idx.length - from];
  });
  for (let k = 0; k < shoals; k++) {
    const from = idx.length;
    let few = 0;
    for (let n = 0; n < DACE; n++) {
      if (n === DACE_LOW) few = idx.length - from;
      const size = 1.45 + hash(n + 0.5) * 0.45, me = [k * DACE + n, 0, 0, 0], shade = [k * DACE + n, 1, 0, 0];
      // its shadow on the bed, first, so that the fish is laid over it
      const [head, r0, l0, tail] = [[0, 0.17], [0.045, 0.02], [-0.045, 0.02], [0, -0.2]].map(([x, z]) => put(SHOALED + k, [x * size * 1.25, 0, z * size * 1.1], [0, 1, 0], [0.004, 0.006, 0.005, 0.62], shade));
      idx.push(head, l0, r0, l0, tail, r0);
      const at = (x: number, y: number, z: number, c: number[]) => put(SHOALED + k, [x * size, y * size, z * size], [x * 9, 0.7, 0], c, me);
      const back = [0.12, 0.13, 0.1, 1], flank = [0.42, 0.43, 0.36, 1];
      const nose = at(0, 0, 0.17, back), root = at(0, 0, -0.12, back);
      // three round the shoulder, three round the hips: a ridge and two flanks
      const [sh, hip] = [[0.07, 0.027, 0.036], [-0.03, 0.022, 0.03]].map(([z, w, h]) => [at(0, h, z, back), at(w, -h * 0.4, z, flank), at(-w, -h * 0.4, z, flank)]);
      for (let j = 0; j < 3; j++) { const i = (j + 1) % 3; idx.push(nose, sh[j], sh[i], sh[j], hip[j], sh[i], sh[i], hip[j], hip[i], hip[j], root, hip[i]); }
      // a forked tail, canted so that it shows from above
      for (const s of [-1, 1]) idx.push(at(-s * 0.009, 0, -0.07, back), at(s * 0.034, s * 0.036, -0.19, back), at(0, 0, -0.145, back));
    }
    spans[SHOALED + k] = [from, idx.length - from, few];
  }
  beds.forEach((bed, n) => {
    const from = idx.length;
    for (const r of bed.reeds) sprout(GROWN + n, r, bed.y - r.y, put, idx, [0, 1]);
    // a phone draws the bed without what follows
    const thin = idx.length - from;
    for (const r of bed.reeds) sprout(GROWN + n, r, bed.y - r.y, put, idx, [2]);
    spans[GROWN + n] = [from, idx.length - from, thin];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.userData.spans = spans;
  g.setAttribute("aRoot", new THREE.Float32BufferAttribute(root, 4));
  g.setAttribute("aSlot", new THREE.Float32BufferAttribute(slot, 1));
  g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
  return g;
}

/** Three blades from one root, and on some a stalk with its brown head. The colour's alpha is how deep the root stands. */
function sprout(slot: number, r: Reed, deep: number, put: (i: number, p: number[], n: number[], c: number[], r?: number[]) => number, idx: number[], blades: number[]) {
  const at = (x: number, up: number, z: number, n: number[], c: number[], share: number) => put(slot, [r.x + x, r.y + up, r.z + z], n, [c[0], c[1], c[2], deep], [r.x, r.y, r.z, share]);
  // olive going over to straw, as they do at the back end of the year
  const dry = 0.25 + r.seed * 0.6;
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
  const foot = [0.07, 0.075, 0.03], leaf = mix([0.19, 0.235, 0.065], [0.42, 0.31, 0.12], dry), tip = mix([0.33, 0.33, 0.11], [0.62, 0.46, 0.2], dry);
  for (const b of blades) {
    const yaw = r.yaw + b * 2.2, sx = Math.sin(yaw), cz = Math.cos(yaw);
    const tall = r.tall * (1 - b * 0.17), wide = 0.021 + r.seed * 0.01;
    const row = (k: number, w: number, out: number, c: number[]) => [-1, 1].map((s) => at(cz * w * s + sx * out, tall * k, -sx * w * s + cz * out, [sx * 0.35, 0.85, cz * 0.35], c, k));
    const [a0, a1] = row(0, wide * 0.8, 0.02, foot), [b0, b1] = row(0.55, wide, 0.1 * tall, leaf);
    const [t] = row(1, 0, 0.27 * tall, tip);
    idx.push(a0, a1, b0, a1, b1, b0, b0, b1, t);
  }
  if (!r.head || !blades.includes(0)) return;
  const tall = r.tall * 1.08, stalk = [0.2, 0.19, 0.08], velvet = [0.105, 0.05, 0.022];
  const foot0 = at(-0.007, 0, 0, [0, 1, 0], foot, 0), foot1 = at(0.007, 0, 0, [0, 1, 0], foot, 0), top = at(0, tall, 0, [0, 1, 0], stalk, 1);
  idx.push(foot0, foot1, top);
  const ring = [0.8, 0.95].map((k) => [0, 1, 2].map((j) => { const a = (j / 3) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); return at(s * 0.024, tall * k, c * 0.024, [s, 0.4, c], velvet, k); }));
  for (let j = 0; j < 3; j++) { const n = (j + 1) % 3; idx.push(ring[0][j], ring[0][n], ring[1][j], ring[0][n], ring[1][n], ring[1][j]); }
}

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute float aSlot; attribute vec4 aRoot; uniform vec4 uA[${MOVERS}]; uniform vec4 uB[${MOVERS}]; uniform vec4 uPress[${PRESSES}]; uniform vec4 uView; uniform vec4 uDace[${SHOALS * DACE}]; uniform float uHaste[${SHOALS}]; uniform float uWTime; uniform float uWet[${STONES}];
uniform vec3 uWSun; varying vec3 vFilm; varying vec3 vAt; // wetness of a stone, how far in from its rim, whether it is one
varying vec2 vShow; // how far under the water it is; how squarely the eye looks down on it
vec3 lp;`;

const VERTEX_POSE = /* glsl */ `
int si = int(aSlot + 0.5);
lp = position;
vec3 objectNormal = normal;
vFilm = vec3(0.0);
vShow = vec2(0.0);
if (si >= ${GROWN}) {
  // a reed: aRoot is where it stands, and how far up it this is
  float up = aRoot.w, high = position.y - aRoot.y;
  float ph = aRoot.x * 0.35 + aRoot.z * 0.3;
  vec2 lean = vec2(0.8, 0.6) * (0.05 + 0.055 * sin(uWTime * 1.1 + ph) + 0.03 * sin(uWTime * 2.9 + ph * 4.1)) * (1.0 + 3.0 * uView.w);
  for (int i = 0; i < ${PRESSES}; i++) {
    vec4 p = uPress[i];
    if (p.w <= 0.0) continue;
    vec2 d = aRoot.xz - p.xy;
    float l = length(d), left = 1.0 - p.z / ${SPRING.toFixed(1)};
    lean += d / max(l, 0.06) * smoothstep(1.05, 0.3, l) * max(left, 0.0) * cos(p.z * 6.0) * 1.15;
  }
  float ang = min(length(lean), 1.25);
  vec2 way = lean / max(length(lean), 0.001);
  // in over the last metres of sight, and never across the eye
  float grown = smoothstep(uView.z, uView.z - 6.0, distance(aRoot.xz, uView.xy)) * smoothstep(0.35, 1.1, distance(aRoot.xz, cameraPosition.xz));
  high *= grown;
  lp.xz = mix(aRoot.xz, lp.xz, grown) + way * sin(ang * up) * high;
  lp.y = aRoot.y + high * cos(ang * up * 0.9);
  vFilm = vec3(aRoot.y + color.a - lp.y, up, -1.0);
} else if (si >= ${SHOALED}) {
  // one of a shoal: aRoot.x is which
  vec4 me = uDace[int(aRoot.x + 0.5)];
  float haste = uHaste[si - ${SHOALED}], tail = clamp(0.1 - position.z, 0.0, 0.3);
  lp.x += sin(uWTime * (6.0 + 18.0 * haste) + aRoot.x * 2.4 + position.z * 6.0) * tail * (0.12 + 0.14 * haste);
  float turns = floor((me.w + 4.0) / 8.0), head = me.w - 8.0 * turns, below = turns / 32.0;
  float cm = cos(head), sm = sin(head);
  lp.xz = vec2(lp.x * cm + lp.z * sm, lp.z * cm - lp.x * sm);
  objectNormal = normalize(vec3(objectNormal.x * cm, objectNormal.y, -objectNormal.x * sm));
  lp += me.xyz;
  if (aRoot.y > 0.5) {
    // cast away from the sun, short of the bed so that no rise in it hides them, and lost in deep water or poor light
    lp.y -= below * 0.85;
    lp.xz -= uWSun.xz / max(uWSun.y, 0.45) * below * 0.5;
    vColor.a *= smoothstep(0.02, 0.3, uWSun.y) * exp(-below * 0.35);
  }
  // a flank turns to the light as they go
  vColor.rgb *= 1.0 + 7.0 * haste * smoothstep(0.75, 1.0, sin(uWTime * 11.0 + aRoot.x * 5.1));
  vShow = vec2(1.0, clamp(normalize(cameraPosition - lp).y, 0.0, 1.0));
} else if (si >= ${MOVERS}) {
  vFilm = vec3(uWet[si - ${MOVERS}], color.a, 1.0);
  if (vFilm.x <= 0.0) lp = vec3(0.0, -999.0, 0.0);
} else {
vec4 pA = uA[si], pB = uB[si];
if (pB.w < 1.5) {
  // a trout swims from the shoulders back, harder when it bolts or leaps
  float tail = clamp(0.2 - position.z, 0.0, 0.6);
  lp.x += sin(uWTime * (5.0 + 16.0 * max(pB.z, pB.w)) + aSlot * 2.4 + position.z * 9.0) * tail * tail * (0.28 + 0.4 * max(pB.z, pB.w));
  // one that is caught turns its silver to whoever has it: a dark back would be lost against the bank
  if (pB.w > 1.1) vColor.rgb = mix(vColor.rgb, vec3(1.0, 0.95, 0.8), 0.7);
} else if (pB.w > 7.5) {
  // a glint on the water: it flashes, and is somewhere near by the next time. It faces the eye; its place does not turn with it
  float beat = uWTime * (0.5 + 0.3 * aRoot.z) + aRoot.z * 9.0, k = fract(beat), n = floor(beat);
  vec2 spot = aRoot.xy + 0.3 * vec2(sin(n * 2.3 + aRoot.z * 20.0), cos(n * 3.1 + aRoot.z * 30.0));
  float flash = smoothstep(0.0, 0.15, k) * smoothstep(0.85, 0.4, k) * pB.z;
  lp *= 0.13 * flash * (0.6 + 0.8 * aRoot.z) * clamp(distance(cameraPosition, pA.xyz) * 0.12, 0.8, 2.6);
  lp.y += 0.05;
  pB.x = atan(cameraPosition.x - pA.x, cameraPosition.z - pA.z);
  lp.xz += vec2(spot.x * cos(pB.x) - spot.y * sin(pB.x), spot.y * cos(pB.x) + spot.x * sin(pB.x));
  pB.z = 0.0;
  vFilm.z = 2.0;
} else if (pB.w > 6.5) {
  // a frog: its legs go back as they kick, and its throat goes while it sits
  float legs = pB.z < 0.0 ? -1.0 - pB.z : pB.z;
  lp.z -= aRoot.x * legs;
  lp.x *= 1.0 - 0.35 * legs * step(0.01, aRoot.x);
  lp.y *= 1.0 + 0.05 * sin(uWTime * 5.0 + aSlot * 2.0) * step(aRoot.x, 0.0) * (1.0 - legs);
  lp *= 1.45;
} else if (pB.w > 5.5) {
  // a flame leans and gutters; it and its glow keep facing the eye
  float off = distance(cameraPosition, pA.xyz);
  if (aRoot.w > 0.5) {
    // it is for whoever is a way off, and is gone by the time they stand at the stones
    float calls = pB.z * smoothstep(5.0, 10.0, off), big = clamp(off * 0.09, 1.0, 2.4);
    float k = fract(uWTime * 0.14 + aRoot.x), h = 1.0 - (1.0 - k) * (1.0 - k);
    lp = position * 0.13 * aRoot.z * big * smoothstep(1.0, 0.75, k) * smoothstep(0.0, 0.05, k) * calls;
    lp += vec3(aRoot.y * (0.1 + 0.5 * k) + 0.18 * sin(uWTime * 1.9 + aRoot.x * 40.0) * k, 0.2 + h * ${MAST.toFixed(1)}, 0.0);
    if (calls < 0.01) lp = vec3(0.0);
  } else {
    float up = max(lp.y, 0.0);
    lp.x += up * up * (sin(uWTime * 7.3 + aSlot) + 0.6 * sin(uWTime * 17.0)) * 0.7;
    lp.y *= 1.0 + 0.1 * sin(uWTime * 12.7 + aSlot * 2.0);
    // and it is a mark to walk to: from further off it is drawn larger, so that it is no smaller than can be seen
    lp *= clamp(off * 0.13, 1.0, 2.8);
  }
  pB.x = atan(cameraPosition.x - pA.x, cameraPosition.z - pA.z);
  vFilm.z = 2.0;
} else if (pB.w > 4.5) {
  // a stone or a leaf: as it is
} else if (pB.w > 3.5) {${HERON_POSE}
} else if (pB.w > 2.5) {
  // a moorhen: wings folded along its back till it needs them, and a nod to every stroke of its feet
  float out_ = max(abs(position.x) - 0.075, 0.0);
  lp.x = sign(position.x) * (min(abs(position.x), 0.075) + out_ * mix(0.03, 1.0, pB.z));
  lp.y += out_ * sin(uWTime * 44.0 + aSlot) * pB.z * 1.1;
  lp.z += smoothstep(0.1, 0.15, position.y) * sin(uWTime * 6.5 + aSlot) * 0.016 * (1.0 - pB.z);
} else {
  // settled, it holds its wings out, forward and a little down
  float still = clamp((pB.w - 2.0) * 2.5, 0.0, 1.0), wide = abs(position.x);
  lp *= 2.5;
  lp.y += wide * mix(sin(uWTime * 95.0 + aSlot + step(0.02, position.z) * 2.0) * 0.55, -0.12, still);
  lp.z += wide * 0.6 * still;
  // verdigris, copper or old gold
  if (color.a > 0.95) vColor.rgb *= pB.z < 0.5 ? vec3(0.035, 0.27, 0.235) : pB.z < 1.5 ? vec3(0.4, 0.115, 0.035) : vec3(0.42, 0.27, 0.05);
}
lp *= pA.w;
float cp = cos(pB.y), sp = sin(pB.y);
lp.yz = vec2(lp.y * cp + lp.z * sp, lp.z * cp - lp.y * sp);
objectNormal.yz = vec2(objectNormal.y * cp + objectNormal.z * sp, objectNormal.z * cp - objectNormal.y * sp);
float cy = cos(pB.x), sy = sin(pB.x);
lp.xz = vec2(lp.x * cy + lp.z * sy, lp.z * cy - lp.x * sy);
objectNormal.xz = vec2(objectNormal.x * cy + objectNormal.z * sy, objectNormal.z * cy - objectNormal.x * sy);
lp += pA.xyz;
vShow = vec2(pB.w < 0.5 || (pB.w > 6.5 && pB.z < -0.5) ? 1.0 : 0.0, clamp(normalize(cameraPosition - lp).y, 0.0, 1.0));
}
vAt = lp;
`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
varying vec2 vShow; varying vec3 vFilm; varying vec3 vAt;
uniform vec3 uWSun; uniform vec3 uWSunCol; uniform vec3 uWZenith;`;

/** What of a reed is under the water is lost in it. (`color.a` is spent on its depth: see `sprout`.) */
const FRAGMENT_REED = /* glsl */ `#include <color_fragment>
if (vFilm.z < -0.5) diffuseColor.a = mix(1.0, 0.16, smoothstep(0.0, 0.22, vFilm.x));`;
/** A leaf is lit alike on either side. */
const FRAGMENT_LEAF = /* glsl */ `#include <normal_fragment_begin>
if (vFilm.z < -0.5) normal = normalize(vNormal);`;

/** Under water only a dark shape shows, and only to someone looking down on it. */
const FRAGMENT_SUNK = /* glsl */ `if (vShow.x > 0.5) { outgoingLight *= vec3(0.3, 0.36, 0.3); diffuseColor.a *= 0.72 * smoothstep(0.14, 0.5, vShow.y); }
if (vFilm.z > 1.5) outgoingLight = vColor.rgb * 1.5;
else if (vFilm.z > 0.5) {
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
