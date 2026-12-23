import * as THREE from "three";
import type { BossDef } from "../../data/bosses.ts";
import { SEAMS } from "../../data/mining.ts";
import { ZONES } from "../../data/zones.ts";
import type { DisposeLater } from "../../engine/dispose.ts";
import type { Decal } from "../../engine/fx.ts";
import { loadModel } from "../../engine/models.ts";
import { rng } from "../../engine/rng.ts";
import type { Boss, BossEnv, BossFactory } from "../bossapi.ts";
import { SILENT, type HurtOpts, type PlayerState } from "../env.ts";
import type { Mob } from "../mobs.ts";
import { mineFloor } from "../../world/mineLayout.ts";
import { KIT, pieces } from "./shift-kit.ts";
import { RACK, STORY_PARTS, ShiftStory, type StoryParts } from "./shift-story.ts";

/**
 * The Shift Below (campaign boss 3, "One cage too many"): a mass of chained cages that climbs out of the abandoned
 * landing in the Lanternvein Mine. It is a machine, so it fights to an order you can learn.
 *  1. One cage too many: the hook sways (block, parry or dodge it), the chain lashes out along the floor (block it or
 *     step aside), and the cage is hauled up and dropped on whoever stands farthest off (get out of the ring). A
 *     dropped cage jams, and its axle is open for a moment: that is the time to strike.
 *  2. The second cage: every drop is followed by another. Turn either hand crank (stand at it) to pin that cage.
 *  3. The drum will not stop: hook, hook, drop, over and over with hardly a pause. Turn a crank to stop the drum and
 *     open the axle for good long seconds. Left alone, the drum slips by itself in the end, for less.
 *
 * It does not wake by itself: it is `sealed` until the errand in shift-story.ts calls the lift up twice, and that errand
 * opens only once Bram has fallen. What steel, silver and Bram's Maul do here is in shift-kit.ts.
 *
 * Cranks are worked by standing in their ring, so the runner sees any player do it from their position alone.
 */

/**
 * PROPOSED data, not in BOSSES and not in the realm: registering the boss is a separate change (seed, realm row,
 * solo upgrade). The unique drop in the spec, the Shift Hook, needs an item of its own; until then this pays silver,
 * one of the chapter's own deposits.
 */
export const SHIFT_BELOW: BossDef = {
  id: "shift_below", name: "The Shift Below", title: "Eighteen on the board. Nineteen came up.", zone: "mine", x: -2.5, z: 61.4, r: 7.5, reach: 24,
  hp: 660, scale: 0.6, xp: 800, crowns: 170, rewards: [["mat_silver", 3]], flag: "shift_below", music: "boss_boe",
};

/** The tall ore round the landing, as world/mining.ts draws it (its size and turn go by its place in the list), with
 *  room for the camera's step to the right shoulder. A rock already mined out still counts: the camera is only nearer. */
const ORE = SEAMS.filter((s) => s.zone === SHIFT_BELOW.zone && s.face)
  .map((s, i) => ({ x: s.x, y: mineFloor(s.x, s.z) + 0.95, z: s.z, size: 1.75 * (1 + (i % 5) * 0.035), c: Math.cos(0.18 * i), s: Math.sin(0.18 * i) }))
  .filter((o) => Math.hypot(o.x - SHIFT_BELOW.x, o.z - SHIFT_BELOW.z) < 18);
const ORE_PAD = 0.5;
/** Is this point in one of those rocks? x is from the zone's own middle. */
export function oreHides(x: number, y: number, z: number) {
  return ORE.some((o) => {
    const dx = x - o.x, dz = z - o.z;
    const u = (dx * o.c - dz * o.s) / (o.size * 1.1 + ORE_PAD);
    const v = (y - o.y) / (o.size * 2.1 * 0.8 + ORE_PAD);
    const w = (dx * o.s + dz * o.c) / (o.size * 0.75 * 1.1 + ORE_PAD);
    return u * u + v * v + w * w < 1;
  });
}
/** The same for the tag rack, a board as wide as a cart. */
export function rackHides(x: number, y: number, z: number) {
  return Math.abs(x - RACK.x) < 1.45 && Math.abs(z - RACK.z - 0.15) < 0.65 && y < mineFloor(RACK.x, RACK.z) + 2.5;
}

type St =
  | "dormant" | "intro" | "haul" | "swaytell" | "sway" | "lashtell" | "lash" | "hoist" | "fall"
  | "jam" | "stopped" | "stagger" | "rest" | "surge" | "dying" | "dead" | "sealed";

/** Network order of ShiftBelow.st. */
const STATES: St[] = [
  "dormant", "intro", "haul", "swaytell", "sway", "lashtell", "lash", "hoist", "fall",
  "jam", "stopped", "stagger", "rest", "surge", "dying", "dead", "sealed",
];
/** The axle is open: blows count for more. */
const OPEN: St[] = ["jam", "stopped", "stagger"];
/** An attack under way. It always plays out, so the dodge or block its tell asks for still counts. */
const BUSY: St[] = ["swaytell", "sway", "lashtell", "lash", "hoist", "fall"];

/** Every number a player has to learn, in one place. Times in seconds, lengths in metres. */
export const SHIFT = {
  // the thirds the health bar is marked in
  phase2: 0.66,
  phase3: 0.33,
  sway: { tell: 0.85, back: 0.65, swing: 0.3, r: 3.7, half: 1.1, dmg: 20 },
  lash: { tell: 0.85, lock: 0.35, out: 0.24, len: 8.4, w: 0.85, dmg: 18 },
  drop: { hoist: 1.3, lock: 0.5, fall: 0.2, r: 2.5, dmg: 28 },
  /** the second cage: how long its own ring shows, and how long it stops following you before it lands */
  second: { tell: 1.25, lock: 0.55, r: 2.1, dmg: 24 },
  jam: 2.6,
  /** phase three: the pause after a drop, the seconds a stopped drum gives, how many rounds until it slips by itself */
  beatJam: 0.8,
  stopped: 4.5,
  rounds: 3,
  crank: { r: 1.35, hold: 1, cool: 9, pin: 14 },
} as const;

/** Where the hand cranks stand (local to the mine): one each side of the landing, clear of the ore. */
export const CRANKS = [{ x: -7.6, z: 63 }, { x: 0.2, z: 59.7 }] as const;

const ORDER: Record<1 | 2 | 3, readonly ("sway" | "lash" | "drop")[]> = {
  1: ["sway", "lash", "sway", "drop"],
  2: ["sway", "drop", "lash", "drop"],
  3: ["sway", "sway", "drop"],
};

const LIFT = 4;
const DANGER = 0xd8452a; // the coach teaches "red on the ground is a blow coming"
const HELP = 0x4fbf9a; // verdigris: a ring you want to stand in
const MODEL = "/models/shared_shift_cage_a.glb";
const STORY_MODEL = "/models/shared_shift_story_a.glb";
const PARTS = ["frame", "lamps", "drum", "hook", "chain", "cage_b", "crank_post", "crank_wheel"] as const;
type PartName = (typeof PARTS)[number];
export type ShiftParts = Record<PartName, { geo: THREE.BufferGeometry; at: THREE.Vector3 }>;

type Second = { t: number; x: number; z: number };

export type ShiftSnap = {
  s: number; t: number; d: number; x: number; z: number; yw: number; hp: number; ph: number;
  tx: number; tz: number; sd: number; bt: number;
  /** the second cage (seconds until it lands, where), or 0 */
  b: [number, number, number] | 0;
  /** seconds the second cage stays pinned */
  pin: number;
  /** each crank: how far turned (0..1), seconds until it can be turned again */
  c: [number, number, number, number];
  /** the errand: what is done, how far the ring is turned, seconds left of the empty cage's trip */
  q?: [number, number, number];
};

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export class ShiftBelow implements Boss {
  readonly def = SHIFT_BELOW;
  readonly phaseNames = ["", "One cage too many", "The second cage", "The drum will not stop"];
  readonly adds: Mob[] = [];
  readonly stageLight = true;
  readonly cx = ZONES[SHIFT_BELOW.zone].ox + SHIFT_BELOW.x;
  readonly cz = SHIFT_BELOW.z;
  readonly cranks = CRANKS.map((c) => ({ x: ZONES[SHIFT_BELOW.zone].ox + c.x, z: c.z, turned: 0, cool: 0 }));
  x = this.cx;
  z = this.cz;
  y = 0;
  yaw = Math.PI;
  hp = SHIFT_BELOW.hp;
  max = SHIFT_BELOW.hp;
  st: St = "sealed";
  /** the ore round this landing is taller than a man and has no collider, nor has the tag rack: the camera has to be told */
  hides(x: number, y: number, z: number) {
    const lx = x - ZONES[SHIFT_BELOW.zone].ox;
    return oreHides(lx, y, z) || rackHides(lx, y, z);
  }
  readonly story: ShiftStory;
  t = 0;
  dur = 1;
  phaseN = 1;
  puppet = false;
  second: Second | null = null;
  pinned = 0;

  private tx = 0;
  private tz = 0;
  private sx = 0;
  private sz = 0;
  /** which way the hook comes from */
  private side = 1;
  /** this blow is the hook's return, or part of the drum's beat */
  private follow = false;
  private step = 0;
  private rounds = 0;
  private haulT = 0;
  private stopDue = false;
  private target: PlayerState | null = null;
  private struck = new Set<PlayerState>();
  private net: { x: number; z: number; yaw: number } | null = null;
  private lastHit = new Map<PlayerState, number>();

  private decal: Decal | null = null;
  private decalB: Decal | null = null;
  private crankDecals: (Decal | null)[] = [null, null];
  private group = new THREE.Group();
  private extras = new THREE.Group();
  private iron: THREE.MeshLambertMaterial;
  private prop: THREE.MeshLambertMaterial;
  private axle: THREE.MeshLambertMaterial;
  private lampMat = new THREE.MeshBasicMaterial({ color: 0xffa55a });
  private cableGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, 0.5, 0);
  private hook: THREE.Mesh;
  private drum: THREE.Mesh;
  private chain: THREE.Mesh;
  private cageB: THREE.Mesh;
  private cable: THREE.Mesh;
  private wheels: THREE.Mesh[] = [];
  private flash = 0;
  private shudder = 0;
  private tilt = 0;
  private lift = 0;
  private maulCool = 0;
  private plate = new Map<PlayerState, number>();
  private quickT = 0;
  private quickBy = 1;
  private streak = 0;
  private disposed = false;
  private env: BossEnv;

  constructor(env: BossEnv, parent: THREE.Object3D, parts: ShiftParts, story: StoryParts) {
    this.env = env;
    this.story = new ShiftStory(env, parent, story);
    const lambert = () => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 });
    this.iron = lambert();
    this.prop = lambert();
    this.axle = lambert();
    const mesh = (n: PartName, mat: THREE.Material, to: THREE.Object3D) => {
      const m = new THREE.Mesh(parts[n].geo, mat);
      m.name = "shift-" + n;
      m.position.copy(parts[n].at);
      m.castShadow = m.receiveShadow = true;
      m.userData.cat = "actor";
      to.add(m);
      return m;
    };
    this.group.name = "shift-below";
    mesh("frame", this.iron, this.group);
    mesh("lamps", this.lampMat, this.group).castShadow = false;
    this.drum = mesh("drum", this.axle, this.group);
    this.hook = mesh("hook", this.iron, this.group);
    this.chain = mesh("chain", this.iron, this.group);
    this.chain.visible = false;
    this.cageB = mesh("cage_b", this.prop, this.extras);
    this.cable = new THREE.Mesh(this.cableGeo, this.prop.clone());
    (this.cable.material as THREE.MeshLambertMaterial).vertexColors = false;
    (this.cable.material as THREE.MeshLambertMaterial).color.setHex(0x3a3634);
    this.cable.userData.cat = "actor";
    this.extras.add(this.cable);
    for (const c of this.cranks) {
      const y = this.ground(c.x, c.z);
      const post = new THREE.Group();
      post.position.set(c.x, y, c.z);
      post.rotation.y = Math.atan2(this.cx - c.x, this.cz - c.z);
      mesh("crank_post", this.prop, post);
      this.wheels.push(mesh("crank_wheel", this.prop, post));
      this.extras.add(post);
    }
    parent.add(this.group, this.extras);
    this.present(0);
  }

  // ------------------------------------------------------------ the Boss surface

  get active() {
    return this.st !== "sealed" && this.st !== "dormant" && this.st !== "dead";
  }
  get fighting() {
    return this.active && this.st !== "dying";
  }
  private get sfx() {
    return this.env.heard(this.x, this.z, this.def.zone, 60) ? this.env.audio : SILENT;
  }

  canTakeHit() {
    // up in the shaft there is nothing to reach
    return this.fighting && !["intro", "surge", "hoist", "fall"].includes(this.st);
  }

  hitFlags() {
    return { behind: false, perched: false, dizzy: OPEN.includes(this.st) };
  }

  setMax(max: number) {
    if (!(max > 0)) return;
    const k = this.max > 0 ? this.hp / this.max : 1;
    this.max = max;
    this.hp = this.fighting ? Math.round(max * k) : this.st === "dead" ? 0 : max;
  }

  netHit(hp: number, fromX: number, fromZ: number, heavy: boolean, fire: boolean) {
    if (!this.fighting) return;
    let who: PlayerState | null = null;
    let best = 4;
    for (const q of this.foes()) {
      const d = Math.hypot(q.x - fromX, q.z - fromZ);
      if (d < best) {
        best = d;
        who = q;
      }
    }
    if (who) this.lastHit.set(who, this.env.time);
    this.hp = Math.max(0, Math.min(this.hp, hp));
    this.flash = 0.12;
    this.shudder = heavy ? 0.3 : 0.16;
    this.env.sparks.burst(fire ? 6 : OPEN.includes(this.st) ? 16 : 8, this.x + (fromX - this.x) * 0.4, this.y + 1.2, this.z + (fromZ - this.z) * 0.4, 4, 0xffc070, 0.4, 0.14, { up: 1, grav: 6 });
    if (this.puppet) return;
    if (this.hp <= 0) return this.beginDeath();
    // Bram's Maul was made to move heavier things than this
    if (heavy && !fire && who?.main === KIT.maul.id && this.maulCool <= 0 && !OPEN.includes(this.st) && this.canTakeHit()) {
      this.maulCool = KIT.maul.cool;
      this.env.floater("The maul staggers the cage!", this.x, this.y + 3.4, this.z, "crit");
      this.rounds = 0;
      this.go("stagger", KIT.maul.stagger);
    }
  }

  /** Silver favours footwork: how fast this client's own player moves just now. */
  footing(): number {
    return this.fighting && this.quickT > 0 ? this.quickBy : 1;
  }

  private footwork(dt: number) {
    this.quickT = Math.max(0, this.quickT - dt);
    const me = this.env.player;
    const n = pieces(me, "v");
    if (!n || !this.fighting || me.action !== "dodge") return;
    const w = n === 5 ? KIT.silver.five : KIT.silver.two;
    if (this.quickT < w.t * 0.5) this.env.floater("Silver-footed", me.x, me.y + 2.4, me.z, "info");
    this.quickT = w.t;
    this.quickBy = w.pace;
    this.env.sparks.burst(2, me.x, me.y + 0.2, me.z, 1.2, 0xdfe8ff, 0.5, 0.1, { up: 0.6 });
  }

  /** Steel takes the chain on the plate. Returns what is left of the blow. */
  private onPlate(q: PlayerState, dmg: number): number {
    const n = pieces(q, "s");
    if (!n) return dmg;
    if (n === 5 && this.env.time >= (this.plate.get(q) ?? -1)) {
      this.plate.set(q, this.env.time + KIT.steel.cool);
      this.env.floater("Steel holds!", q.x, q.y + 2.4, q.z, "crit");
      this.env.sparks.burst(18, q.x, q.y + 1.1, q.z, 5, 0xffe0a0, 0.4, 0.14, { up: 1, grav: 6 });
      this.sfx.parry();
      return 0;
    }
    return Math.round(dmg * KIT.steel.cut);
  }

  /** Only the hook can be turned aside; a falling cage cannot. */
  parry(s: number) {
    if (this.st !== "sway" && this.st !== "swaytell") return;
    this.env.floater("Hook turned!", this.x, this.y + 3, this.z, "crit");
    this.go("stagger", s + 0.4);
  }

  startIntro() {
    if (this.st !== "dormant") return;
    this.go("intro", 2.6);
    this.env.speak("Eighteen on the board. Nineteen tins. Send the cage down.");
  }

  reset() {
    this.clearTells();
    // a lost fight costs no second summoning, nor does calling it back once it has fallen; another world starts over
    const again = this.story.ready || this.env.flag?.(this.def.flag) === true;
    if (!again) this.story.forget();
    this.st = again ? "dormant" : "sealed";
    this.maulCool = this.quickT = 0;
    this.plate.clear();
    this.t = 0;
    this.hp = this.max;
    this.phaseN = 1;
    this.x = this.cx;
    this.z = this.cz;
    this.yaw = Math.PI;
    this.second = null;
    this.pinned = this.step = this.rounds = this.haulT = 0;
    this.stopDue = this.follow = false;
    this.target = null;
    this.lastHit.clear();
    for (const c of this.cranks) c.turned = c.cool = 0;
    this.present(0);
  }

  setDead() {
    this.clearTells();
    this.st = "dead";
    this.t = 0;
    this.hp = 0;
    this.phaseN = 3;
    this.x = this.cx;
    this.z = this.cz;
    this.second = null;
    this.pinned = 0;
    this.present(0);
  }

  setPuppet(on: boolean) {
    if (this.puppet === on) return;
    this.puppet = on;
    this.net = null;
    this.target = null;
    if (!on && this.fighting && BUSY.includes(this.st)) {
      // took over mid-attack: set it down and begin the order afresh, so nobody is hit by a tell they never saw
      this.second = null;
      this.go("rest", 0.8);
    }
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTells();
    this.group.removeFromParent();
    this.extras.removeFromParent();
    const kept = this.story.dispose();
    // the model's geometry is the loader's, shared by every visit; only what was made here is let go
    for (const r of [this.iron, this.prop, this.axle, this.lampMat, this.cable.material as THREE.Material, this.cableGeo, ...kept] as (THREE.Material | THREE.BufferGeometry)[]) {
      if (defer) defer(r);
      else r.dispose();
    }
  }

  snap(): ShiftSnap {
    const r = (v: number) => Math.round(v * 100) / 100;
    const [a, b] = this.cranks;
    return {
      s: STATES.indexOf(this.st), t: r(Math.max(0, this.t)), d: r(this.dur), x: r(this.x), z: r(this.z), yw: r(this.yaw), hp: this.hp, ph: this.phaseN,
      tx: r(this.tx), tz: r(this.tz), sd: this.side, bt: this.step,
      b: this.second ? [r(this.second.t), r(this.second.x), r(this.second.z)] : 0,
      pin: r(this.pinned), c: [r(a.turned), r(a.cool), r(b.turned), r(b.cool)], q: this.story.snap(),
    };
  }

  applySnap(raw: unknown) {
    const sn = raw as ShiftSnap;
    if (!sn || ![sn.s, sn.t, sn.d, sn.x, sn.z, sn.yw, sn.hp, sn.ph, sn.tx, sn.tz].every(Number.isFinite)) return;
    const st = STATES[sn.s] ?? "dormant";
    if (!this.net || Math.hypot(sn.x - this.x, sn.z - this.z) > 9) {
      this.x = sn.x;
      this.z = sn.z;
      this.yaw = sn.yw;
    }
    this.net = { x: sn.x, z: sn.z, yaw: sn.yw };
    const changed = st !== this.st;
    this.side = sn.sd < 0 ? -1 : 1;
    this.tx = sn.tx;
    this.tz = sn.tz;
    this.step = sn.bt || 0;
    this.phaseN = Math.max(1, Math.min(3, sn.ph));
    if (changed) {
      const prev = this.st;
      this.st = st;
      this.enter(st, prev);
    }
    if (changed || Math.abs(this.t - sn.t) > 0.25) {
      this.t = sn.t;
      this.dur = Math.max(0.001, sn.d);
    }
    this.hp = Math.min(this.hp, sn.hp);
    if (sn.hp > this.hp + 40) this.hp = sn.hp;
    if (Array.isArray(sn.b) && sn.b.length === 3 && sn.b.every(Number.isFinite)) {
      if (!this.second || Math.abs(this.second.t - sn.b[0]) > 0.25) this.second = { t: sn.b[0], x: sn.b[1], z: sn.b[2] };
      else [this.second.x, this.second.z] = [sn.b[1], sn.b[2]];
    } else if (this.second) {
      if (this.second.t < 0.3) this.crash(this.second.x, this.second.z);
      this.second = null;
    }
    this.story.applySnap(sn.q);
    this.pinned = Number.isFinite(sn.pin) ? sn.pin : 0;
    if (Array.isArray(sn.c) && sn.c.length === 4 && sn.c.every(Number.isFinite)) {
      this.cranks.forEach((c, i) => {
        c.turned = clamp01(sn.c[i * 2]);
        c.cool = Math.max(0, sn.c[i * 2 + 1]);
      });
    }
  }

  update(dt: number, inArena: boolean) {
    void inArena;
    this.flash = Math.max(0, this.flash - dt);
    this.shudder = Math.max(0, this.shudder - dt);
    this.maulCool = Math.max(0, this.maulCool - dt);
    this.footwork(dt);
    if (this.st === "sealed" && !this.puppet) {
      this.story.think(dt);
      // the game wakes a dormant boss as soon as someone stands on its landing
      if (this.story.ready) this.st = "dormant";
    }
    if (this.puppet) this.puppetUpdate(dt);
    else {
      // took over a fight whose last blow landed while this client was a puppet
      if (this.fighting && this.hp <= 0) this.beginDeath();
      if (this.active) this.think(dt);
    }
    this.present(dt);
  }

  // ------------------------------------------------------------ helpers

  private ground(x: number, z: number) {
    const g = this.env.groundAt(x, z);
    return Number.isFinite(g) ? g : 0;
  }

  private foes() {
    return this.env.players().filter((q) => q.zone === this.def.zone && !q.dead);
  }
  private inRing(q: { x: number; z: number }) {
    return Math.hypot(q.x - this.cx, q.z - this.cz) < this.def.r + 1.5;
  }

  /** Whoever struck it last, else the nearest; `far` picks the one hanging back. */
  private choose(far = false): PlayerState | null {
    const foes = this.foes().filter((q) => this.inRing(q));
    const now = this.env.time;
    const recent = foes.filter((q) => now - (this.lastHit.get(q) ?? -1e9) < 8);
    const pool = !far && recent.length ? recent : foes;
    const d = (q: PlayerState) => Math.hypot(q.x - this.x, q.z - this.z) * (far ? -1 : 1);
    return pool.reduce<PlayerState | null>((a, q) => (!a || d(q) < d(a) ? q : a), null);
  }

  private go(st: St, dur: number) {
    const prev = this.st;
    this.st = st;
    this.t = dur;
    this.dur = Math.max(0.001, dur);
    this.struck.clear();
    this.enter(st, prev);
  }

  private clearTells() {
    this.story.clear();
    for (const d of [this.decal, this.decalB, ...this.crankDecals]) this.env.decals.release(d);
    this.decal = this.decalB = null;
    this.crankDecals = [null, null];
  }

  /** What every client does when the state changes: sounds, words, dust. */
  private enter(st: St, prev: St) {
    // the drop keeps its ring until it lands
    if (!(prev === "hoist" && st === "fall")) {
      this.env.decals.release(this.decal);
      this.decal = null;
    }
    const word = (t: string, kind: "info" | "crit") => this.env.floater(t, this.x, this.ground(this.x, this.z) + 3.2, this.z, kind);
    switch (st) {
      case "swaytell":
        this.sfx.clack();
        break;
      case "sway":
        this.sfx.swing(true);
        break;
      case "lashtell":
        this.sfx.charge();
        word("The chain!", "info");
        break;
      case "hoist":
        this.sfx.charge();
        break;
      case "lash":
        this.sfx.swing(false);
        break;
      case "jam":
        if (prev === "fall") this.crash(this.x, this.z);
        if (this.phaseN < 3) word("Axle exposed!", "crit");
        break;
      case "stopped":
        if (prev === "fall") this.crash(this.x, this.z);
        this.sfx.parry();
        word("The drum stops!", "crit");
        break;
      case "stagger":
        this.sfx.parry();
        break;
      case "surge":
        this.sfx.growl();
        word(this.phaseNames[this.phaseN] + "!", "info");
        break;
      case "dying":
        this.sfx.death();
        break;
    }
  }

  private crash(x: number, z: number) {
    const y = this.ground(x, z);
    this.env.flashes.ring(x, y + 0.1, z, 2.6, 0xffb070, 0.4);
    this.env.dust.burst(26, x, y + 0.3, z, 6, 0x4a4438, 0.9, 0.35, { up: 1.5 });
    this.env.sparks.burst(14, x, y + 0.4, z, 5, 0xffc070, 0.5, 0.14, { up: 2, grav: 7 });
    this.sfx.thud();
    if (this.env.heard(x, z, this.def.zone, 30)) this.env.shake(0.45);
  }

  private strike(test: (q: PlayerState) => boolean, dmg: number, x: number, z: number, o: HurtOpts, plate = false) {
    for (const q of this.foes()) {
      if (this.struck.has(q) || !test(q)) continue;
      this.struck.add(q);
      const left = plate && q.iframe <= 0 ? this.onPlate(q, dmg) : dmg;
      if (left > 0) this.env.hurt(q, left, x, z, { ...o, src: this.def.id });
    }
  }

  private faceTo(x: number, z: number, rate: number, dt: number) {
    const d = wrap(Math.atan2(x - this.x, z - this.z) - this.yaw);
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }

  /** The nearest spot to x, z that the cage can come down on: on the landing, clear of the walls and the ore. */
  private onLanding(x: number, z: number, inset = 1.2) {
    const dx = x - this.cx;
    const dz = z - this.cz;
    const d = Math.hypot(dx, dz) || 1;
    let k = Math.min(1, (this.def.r - inset) / d);
    const clear = (px: number, pz: number) => {
      const s = this.env.col.resolve(px, pz, 0.8);
      return !this.env.blocked(px, pz) && Math.hypot(s.x - px, s.z - pz) < 0.05;
    };
    while (k > 0.05 && !clear(this.cx + dx * k, this.cz + dz * k)) k -= 0.08;
    return { x: this.cx + dx * k, z: this.cz + dz * k };
  }

  private beginDeath() {
    if (this.st === "dying" || this.st === "dead") return;
    this.clearTells();
    this.second = null;
    this.pinned = 0;
    this.go("dying", 2.4);
    this.env.speak("That one was for the dog. He used to bring the last man out.");
  }

  // ------------------------------------------------------------ the fight (runs where the zone runs)

  private think(dt: number) {
    this.t -= dt;
    if (this.st === "dying") {
      if (this.t <= 0) this.go("dead", 0);
      return;
    }
    this.turnCranks(dt);
    this.dropSecond(dt);

    // a phase never begins in the middle of a blow, nor while the second cage is still coming down
    const phase = this.hp <= this.max * SHIFT.phase3 ? 3 : this.hp <= this.max * SHIFT.phase2 ? 2 : 1;
    if (phase > this.phaseN && this.st !== "intro" && this.st !== "surge" && !BUSY.includes(this.st) && !this.second) {
      // one at a time: a great blow through both thresholds still shows the second cage
      this.phaseN++;
      this.step = this.rounds = this.pinned = 0;
      this.stopDue = false;
      for (const c of this.cranks) c.turned = c.cool = 0;
      this.go("surge", 1.5);
      return;
    }

    const p = this.target && !this.target.dead && this.inRing(this.target) ? this.target : (this.target = this.choose());
    const k = 1 - Math.max(0, this.t) / this.dur;
    switch (this.st) {
      case "intro":
      case "surge":
      case "rest":
      case "jam":
      case "stopped":
      case "stagger":
        if (this.t <= 0) this.go("haul", 0);
        else if (this.st === "intro" && p) this.faceTo(p.x, p.z, 1.2, dt);
        break;
      case "haul":
        this.haul(dt);
        break;
      case "swaytell":
        // the last third holds still: what the ring shows is what it hits
        if (p && k < 0.65) this.faceTo(p.x, p.z, 3.4, dt);
        if (this.t <= 0) this.go("sway", SHIFT.sway.swing);
        break;
      case "sway": {
        const w = SHIFT.sway;
        if (k < 0.75) {
          this.strike((q) => this.inArc(q, w.r, w.half), w.dmg, this.x, this.z, { knock: 2, parryable: true, source: { stagger: (s) => this.parry(s) } });
          if (this.st !== "sway") break; // parried inside the strike
        }
        if (this.t > 0) break;
        this.side = -this.side;
        // from phase two the hook swings back the way it came
        if (this.phaseN === 2 && !this.follow) {
          this.follow = true;
          this.go("swaytell", w.back);
        } else this.go("rest", this.phaseN === 1 ? 0.9 : this.phaseN === 2 ? 0.7 : 0.3);
        break;
      }
      case "lashtell":
        if (p && this.t > SHIFT.lash.lock) this.faceTo(p.x, p.z, 3.4, dt);
        if (this.t <= 0) this.go("lash", SHIFT.lash.out);
        break;
      case "lash": {
        const w = SHIFT.lash;
        const reach = w.len * Math.min(1, k * 1.6);
        this.strike((q) => {
          const a = q.x - this.x;
          const b = q.z - this.z;
          const along = a * Math.sin(this.yaw) + b * Math.cos(this.yaw);
          return along > 0 && along <= reach && Math.abs(a * Math.cos(this.yaw) - b * Math.sin(this.yaw)) <= w.w + 0.2;
        }, w.dmg, this.x, this.z, { knock: 1.4 }, true);
        if (this.t <= 0) this.go("rest", 0.9);
        break;
      }
      case "hoist": {
        const w = SHIFT.drop;
        if (p && this.t > w.lock) {
          const s = this.onLanding(p.x, p.z);
          this.tx = s.x;
          this.tz = s.z;
        } else if (this.phaseN === 2 && !this.follow) {
          // the first ring has settled: the second cage shows its own
          this.follow = true;
          if (this.pinned > 0) this.env.floater("The second cage strains.", this.x, this.y + 1, this.z, "info");
          else this.second = { t: SHIFT.second.tell, x: this.tx, z: this.tz };
        }
        this.x = this.sx + (this.tx - this.sx) * ease(clamp01(k * 1.15));
        this.z = this.sz + (this.tz - this.sz) * ease(clamp01(k * 1.15));
        if (this.t <= 0) this.go("fall", w.fall);
        break;
      }
      case "fall":
        this.x = this.tx;
        this.z = this.tz;
        if (this.t > 0) break;
        this.strike((q) => Math.hypot(q.x - this.x, q.z - this.z) <= SHIFT.drop.r, SHIFT.drop.dmg, this.x, this.z, { knock: 3, unblockable: true });
        this.landed();
        break;
    }
  }

  private inArc(q: PlayerState, r: number, half: number) {
    const dx = q.x - this.x;
    const dz = q.z - this.z;
    return Math.hypot(dx, dz) <= r && Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) < half;
  }

  /** The cage is down: jammed for a while, unless the drum is running. */
  private landed() {
    if (this.phaseN < 3) return this.go("jam", SHIFT.jam);
    this.rounds++;
    if (this.stopDue) {
      this.stopDue = false;
      this.rounds = 0;
      return this.go("stopped", SHIFT.stopped);
    }
    if (this.rounds < SHIFT.rounds) return this.go("jam", SHIFT.beatJam);
    this.rounds = 0;
    this.go("jam", SHIFT.jam);
    this.env.floater("The drum slips!", this.x, this.ground(this.x, this.z) + 3.2, this.z, "crit");
  }

  /** Between blows: the cable drags it towards its foe until the next blow in the order fits. */
  private haul(dt: number) {
    this.target = this.choose();
    const p = this.target;
    if (!p) {
      this.haulT = 0;
      this.drag(this.cx, this.cz, 1.4, dt);
      return;
    }
    this.haulT += dt;
    this.faceTo(p.x, p.z, 3, dt);
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    const order = ORDER[this.phaseN as 1 | 2 | 3];
    let next = order[this.step % order.length];
    // it closes in for the hook, but not for ever: someone who stays away gets the chain instead
    if (next === "sway" && d > SHIFT.sway.r - 0.5) {
      if (this.haulT < (this.phaseN === 3 ? 0.7 : 1.6)) return this.drag(p.x, p.z, this.phaseN === 3 ? 3 : 2.2, dt);
      next = "lash";
    }
    this.haulT = 0;
    this.step++;
    this.follow = false;
    if (next === "sway") this.go("swaytell", this.phaseN === 3 ? SHIFT.sway.back : SHIFT.sway.tell);
    else if (next === "lash") this.go("lashtell", SHIFT.lash.tell);
    else {
      // nobody waits it out at the back
      this.target = this.choose(true) ?? p;
      this.sx = this.x;
      this.sz = this.z;
      const s = this.onLanding(this.target.x, this.target.z);
      this.tx = s.x;
      this.tz = s.z;
      this.go("hoist", SHIFT.drop.hoist);
    }
  }

  private drag(x: number, z: number, speed: number, dt: number) {
    const d = Math.hypot(x - this.x, z - this.z);
    if (d < 0.2) return;
    const m = Math.min(d, speed * dt);
    const s = this.env.col.resolve(this.x + ((x - this.x) / d) * m, this.z + ((z - this.z) / d) * m, 0.9);
    if (this.env.blocked(s.x, s.z) || Math.hypot(s.x - this.cx, s.z - this.cz) > this.def.r - 1.2) return;
    this.x = s.x;
    this.z = s.z;
  }

  private dropSecond(dt: number) {
    this.pinned = Math.max(0, this.pinned - dt);
    const b = this.second;
    if (!b) return;
    b.t -= dt;
    const w = SHIFT.second;
    if (b.t > w.lock) {
      const p = this.target && !this.target.dead ? this.target : this.choose();
      if (p) {
        const s = this.onLanding(p.x, p.z);
        b.x += (s.x - b.x) * Math.min(1, dt * 7);
        b.z += (s.z - b.z) * Math.min(1, dt * 7);
      }
    }
    if (b.t > 0) return;
    this.second = null;
    this.crash(b.x, b.z);
    for (const q of this.foes()) {
      if (Math.hypot(q.x - b.x, q.z - b.z) <= w.r) this.env.hurt(q, w.dmg, b.x, b.z, { knock: 2.4, unblockable: true, src: this.def.id });
    }
  }

  /** Whether a crank does anything now: from phase two, once it has wound back, while there is something to stop. */
  crankReady(i: number) {
    const c = this.cranks[i];
    if (!this.fighting || c.cool > 0 || this.st === "surge") return false;
    return this.phaseN === 2 ? this.pinned <= 0 : this.phaseN === 3 && this.st !== "stopped" && !this.stopDue;
  }

  private turnCranks(dt: number) {
    this.cranks.forEach((c, i) => {
      c.cool = Math.max(0, c.cool - dt);
      const held = this.crankReady(i) && this.foes().some((q) => Math.hypot(q.x - c.x, q.z - c.z) <= SHIFT.crank.r);
      c.turned = clamp01(c.turned + (held ? dt / SHIFT.crank.hold : -dt * 0.5));
      if (!held || c.turned < 1) return;
      c.turned = 0;
      c.cool = SHIFT.crank.cool;
      const y = this.ground(c.x, c.z) + 2;
      if (this.phaseN === 2) {
        this.pinned = SHIFT.crank.pin;
        this.second = null; // caught on its way down
        this.env.floater("Second cage pinned!", c.x, y, c.z, "crit");
        this.sfx.parry();
      } else {
        // in the air it has to come down first
        this.env.floater("Drum brake on!", c.x, y, c.z, "crit");
        if (this.st === "hoist" || this.st === "fall") this.stopDue = true;
        else {
          this.rounds = 0;
          this.go("stopped", SHIFT.stopped);
        }
      }
    });
  }

  // ------------------------------------------------------------ puppets

  private puppetUpdate(dt: number) {
    if (!this.active) return;
    this.t -= dt;
    if (this.second) this.second.t = Math.max(0, this.second.t - dt);
    if (this.net) {
      const k = Math.min(1, dt * (this.st === "hoist" || this.st === "fall" ? 14 : 9));
      this.x += (this.net.x - this.x) * k;
      this.z += (this.net.z - this.z) * k;
      this.yaw += wrap(this.net.yaw - this.yaw) * k;
    }
    if (this.st === "dying" && this.t <= 0) this.st = "dead";
  }

  // ------------------------------------------------------------ what everyone sees (runner and puppets alike)

  private present(dt: number) {
    const env = this.env;
    const st = this.st;
    const k = clamp01(1 - Math.max(0, this.t) / this.dur);
    const g = this.ground(this.x, this.z);
    const soft = (rate: number) => (dt ? Math.min(1, dt * rate) : 1);

    const asleep = st === "dormant" || st === "sealed";
    this.lift = st === "hoist" ? LIFT * ease(Math.min(1, k * 1.25)) : st === "fall" ? LIFT * (1 - k * k) : asleep ? -2.6 : st === "intro" ? -2.6 * (1 - ease(k)) : 0;
    this.y = g + Math.max(0, this.lift);
    const open = OPEN.includes(st);
    const down = st === "dying" || st === "dead";
    const lean = down ? 0.34 * (st === "dead" ? 1 : ease(k)) : open ? 0.13 : 0;
    this.tilt += (lean - this.tilt) * soft(10);
    const shake = this.shudder > 0 || st === "surge" || st === "intro" ? 0.035 : 0;
    this.group.position.set(this.x + (rng() - 0.5) * shake, g + this.lift, this.z + (rng() - 0.5) * shake);
    this.group.rotation.set(this.tilt, this.yaw, this.tilt * 0.6 + (st === "haul" ? Math.sin(env.time * 3.1) * 0.03 : 0), "YXZ");
    // down in the shaft it is not there at all
    this.group.visible = !asleep;

    // the drum tells you what the machine is doing: turning, racing, or stopped with its axle glowing
    const spin = open || down || asleep ? 0 : st === "hoist" ? -11 : st === "fall" ? 26 : this.phaseN === 3 ? 9 : 2.5;
    this.drum.rotation.x += spin * dt;
    const glow = open ? 0.75 + 0.25 * Math.sin(env.time * 9) : 0;
    this.axle.emissive.setRGB(1 * glow, 0.36 * glow, 0.07 * glow);
    const hot = this.flash > 0 ? 0.22 : 0;
    // a little of the lamps' own warmth, so the ironwork never sinks into the dark behind it
    this.iron.emissive.setRGB(hot + 0.03, hot * 0.6 + 0.02, hot * 0.35 + 0.014);
    this.lampMat.color.setHex(down ? 0x1a1512 : this.phaseN === 3 ? 0xff5a30 : this.phaseN === 2 ? 0xff8a3c : 0xffb46a);

    // the hook: drawn back to one side, then through
    let swing = Math.sin(env.time * 1.7) * 0.12;
    let reach = 0;
    if (st === "swaytell") {
      swing = this.side * 1.25 * ease(clamp01(k * 1.5));
      reach = 0.25;
    } else if (st === "sway") {
      swing = this.side * (1.25 - 2.5 * ease(k));
      reach = 1.05;
    }
    this.hook.rotation.set(-reach, 0, swing, "YXZ");
    this.hook.scale.setScalar(st === "sway" ? 1.3 : 1);

    this.chain.visible = st === "lash" || (st === "lashtell" && k > 0.15);
    // it pays out along its line before it whips: the floor shows where, and so does the iron
    this.chain.scale.z = st === "lash" ? Math.min(1, 0.4 + k * 1.4) : 0.12 + 0.28 * k;
    this.chain.position.y = st === "lash" ? 0.35 : 0;

    // red: get out, or guard
    if (st === "swaytell") {
      // the cone decal points along local -Z; the hook swings toward +Z
      (this.decal ??= env.decals.get()).show(1, this.x, g, this.z, this.yaw + Math.PI, SHIFT.sway.r, k, { half: SHIFT.sway.half, color: DANGER });
    } else if (st === "lashtell") {
      (this.decal ??= env.decals.get()).show(2, this.x, g, this.z, this.yaw, SHIFT.lash.len, Math.max(0.3, k), { w: SHIFT.lash.w, color: DANGER });
      // sparks run down both edges, so the line reads from behind a boulder or your own back
      this.streak -= dt;
      if (this.streak <= 0 && dt > 0) {
        this.streak = 0.05;
        const along = SHIFT.lash.len * ((k * 2.4) % 1);
        for (const s of [-1, 1]) {
          const px = this.x + Math.sin(this.yaw) * along + Math.cos(this.yaw) * s * SHIFT.lash.w;
          const pz = this.z + Math.cos(this.yaw) * along - Math.sin(this.yaw) * s * SHIFT.lash.w;
          env.sparks.burst(3, px, this.ground(px, pz) + 0.15, pz, 1.1, 0xff5a30, 0.45, 0.16, { up: 1.6, grav: 4 });
        }
      }
    } else if (st === "hoist" || st === "fall") {
      const all = SHIFT.drop.hoist + SHIFT.drop.fall;
      const p = st === "hoist" ? (k * SHIFT.drop.hoist) / all : (SHIFT.drop.hoist + k * SHIFT.drop.fall) / all;
      (this.decal ??= env.decals.get()).show(0, this.tx, this.ground(this.tx, this.tz), this.tz, 0, SHIFT.drop.r, p, { color: DANGER });
    }

    // the second cage: hanging in the roof, coming down, or pinned out of reach
    const b = this.second;
    const rise = this.story.rise;
    this.cageB.visible = !!b || rise > 0 || (this.phaseN >= 2 && this.fighting);
    if (b) {
      const by = this.ground(b.x, b.z);
      this.cageB.position.set(b.x, by + (b.t > 0.2 ? LIFT + 0.4 : (LIFT + 0.4) * (1 - (1 - b.t / 0.2) ** 2)), b.z);
      (this.decalB ??= env.decals.get()).show(0, b.x, by, b.z, 0, SHIFT.second.r, 1 - b.t / SHIFT.second.tell, { color: DANGER });
    } else {
      env.decals.release(this.decalB);
      this.decalB = null;
      if (rise > 0) this.cageB.position.set(this.cx, this.ground(this.cx, this.cz) - 2.6 + 3.4 * Math.min(1, rise * 1.25), this.cz);
      else this.cageB.position.set(this.cx + 1.2, this.ground(this.cx, this.cz) + LIFT + 0.6, this.cz + 2.6);
      this.cageB.rotation.y = this.pinned > 0 ? 0 : Math.sin(env.time * 0.8) * 0.3;
    }

    this.cable.visible = this.group.visible && !down;
    this.cable.position.set(this.x, g + this.lift + 3.4, this.z);
    this.cable.scale.y = Math.max(0.1, 8 - this.lift - 3.4);

    this.story.present(st === "sealed", down, dt);
    this.cranks.forEach((c, i) => {
      this.wheels[i].rotation.z += ((c.turned > 0 ? c.turned * 7 : 0) - this.wheels[i].rotation.z) * soft(8);
      if (this.crankReady(i)) {
        (this.crankDecals[i] ??= env.decals.get()).show(0, c.x, this.ground(c.x, c.z), c.z, 0, SHIFT.crank.r, c.turned, { color: HELP });
      } else if (this.crankDecals[i]) {
        env.decals.release(this.crankDecals[i]);
        this.crankDecals[i] = null;
      }
    });
  }
}

/** Reads the named pieces out of the model; the node positions are the pivots. */
export function shiftParts(scene: THREE.Object3D): ShiftParts {
  const out = {} as ShiftParts;
  for (const n of PARTS) {
    const o = scene.getObjectByName(n) as THREE.Mesh | undefined;
    if (!o?.geometry) throw new Error(`shift cage: missing piece ${n}`);
    out[n] = { geo: o.geometry, at: o.position.clone() };
  }
  return out;
}

export function storyParts(scene: THREE.Object3D): StoryParts {
  const out = {} as StoryParts;
  for (const n of STORY_PARTS) {
    const o = scene.getObjectByName(n) as THREE.Mesh | undefined;
    if (!o?.geometry) throw new Error(`shift story: missing piece ${n}`);
    out[n] = o.geometry;
  }
  return out;
}

/** Called from shift-below.register.ts */
export async function loadShiftBelow(): Promise<BossFactory> {
  const [cage, story] = await Promise.all([loadModel(MODEL), loadModel(STORY_MODEL)]);
  const parts = shiftParts(cage.scene);
  const props = storyParts(story.scene);
  return (env, parent) => new ShiftBelow(env, parent, parts, props);
}
