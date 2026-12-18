import { rng } from "../../engine/rng.ts";
import * as THREE from "three";
import { ModelActor, loadModel } from "../../engine/models.ts";
import type { DisposeLater } from "../../engine/dispose.ts";
import type { Decal } from "../../engine/fx.ts";
import type { BossDef } from "../../data/bosses.ts";
import { Pressure } from "../../data/bosstune.ts";
import { ZONES } from "../../data/zones.ts";
import type { Boss, BossEnv } from "../bossapi.ts";
import { SILENT, type HurtOpts, type PlayerState } from "../env.ts";
import { MOB_KINDS, Mob, type MobKind, type MobSnap } from "../mobs.ts";

/**
 * PROG-02: the creature bosses (the Hollow Bear, the Broodmother, Tuskgrave, the Sump Mother, the
 * Ash Wyrm and the Hydra). One fight loop, driven by a spec per beast: its own model and clips, its
 * own moves, its own phases and adds. Each move is told on the ground before it lands.
 *
 *  cone   a bite, swipe or lash in front (a wedge on the ground)
 *  ring   a stomp, slam or tail sweep around it (a circle around it)
 *  line   a charge along a lane (a lane on the ground)
 *  breath fire or bile in a long narrow wedge, burning for the whole act
 *  spit   circles under up to `n` fighters, struck where they stood when it lands
 *  dive   it burrows or takes off, circles follow its target, it comes down on the first one
 *  summon it calls `count` of its brood into the ring
 *
 * Like Bram: one runner simulates the fight and sends snapshots; everyone else shows a puppet.
 */

type St = "dormant" | "intro" | "stalk" | "tell" | "act" | "hidden" | "recover" | "enrage" | "stagger" | "hurt" | "dying" | "dead";
/** Network order of Beast.st. */
const STATES: St[] = ["dormant", "intro", "stalk", "tell", "act", "hidden", "recover", "enrage", "stagger", "hurt", "dying", "dead"];
const COMMITTED: St[] = ["intro", "enrage", "act", "hidden", "dying", "dead", "dormant"];

export type MoveKind = "cone" | "ring" | "line" | "breath" | "spit" | "dive" | "summon";

export type Move = {
  kind: MoveKind;
  /** clip held through the tell and played through the act */
  clip: string;
  /** clip for the tell when it differs (a rear before the slam, a takeoff before the flight) */
  tellClip?: string;
  /** first phase it is used in */
  from?: number;
  /** chosen only with the target between these distances (m) */
  min?: number;
  max: number;
  tell: number;
  act: number;
  recover: number;
  /** reach (m): cone and breath length, ring radius, lane length, circle radius for spit and dive */
  r: number;
  half?: number;
  w?: number;
  dmg: number;
  knock?: number;
  parry?: boolean;
  /** relative chance among the moves that fit */
  weight?: number;
  /** spit and dive: circles at once (grows by one each phase after its first, to 3) */
  n?: number;
  /** played again this many times, quicker, before it recovers (a triple bite, a second charge) */
  repeat?: number;
  /** dive: "fly" stays in sight overhead, "burrow" sinks out of sight */
  air?: "fly" | "burrow";
  /** summon */
  add?: MobKind;
  count?: number;
  /** said once as it starts */
  text?: string;
};

export type BeastSpec = {
  url: string;
  /** standing height (m) */
  height: number;
  tint: number;
  /** body radius for walls and reach (m) */
  body: number;
  speed: [walk: number, run: number];
  color: number;
  greeting: string;
  phases: string[];
  /** fraction of health at which phase 2 and phase 3 start */
  at: [number, number];
  enrage: [string, string];
  clips: { idle: string; walk: string; run: string; hit: string; death: string; roar: string; sleep?: string; wake?: string; fly?: string };
  moves: Move[];
  /** at most this many of its adds alive at once */
  maxAdds?: number;
  /** emissive glow per phase (0 none) */
  glow?: [number, number, number];
};

export type BeastSnap = {
  s: number; t: number; d: number; x: number; z: number; y: number; yw: number; hp: number; ph: number;
  mi: number; rp: number; p: number[]; mv: number; pp?: number; ty: MobSnap[];
};

export class Beast implements Boss {
  readonly def: BossDef;
  readonly phaseNames: string[];
  readonly adds: Mob[] = [];
  readonly stageLight = true;
  readonly cx: number;
  readonly cz: number;
  root = new THREE.Group();
  actor: ModelActor | null = null;
  private stand: THREE.Mesh;
  x: number;
  z: number;
  y = 0;
  yaw = Math.PI;
  hp: number;
  max: number;
  st: St = "dormant";
  t = 0;
  dur = 1;
  phaseN = 1;
  puppet = false;
  mv = 0;
  /** the move in hand (index into spec.moves), and how many repeats are left */
  mi = 0;
  rp = 0;
  /** the move's aim points: [x, z, x, z, ...] (spit and dive circles; a lane's far end) */
  pts: number[] = [];
  private cd = 1.4;
  private side = 1;
  private flash = 0;
  private hitSet = new Set<PlayerState>();
  private marks: Decal[] = [];
  private tide: Pressure<PlayerState>;
  private net: { x: number; z: number; y: number; yaw: number } | null = null;
  private target: PlayerState | null = null;
  private retargetT = 0;
  private lastHit = new Map<PlayerState, number>();
  private turn = 0;
  private spoke = new Set<number>();
  private disposed = false;
  private deadT = 0;
  /** a spit has landed this act */
  private landed = false;
  private readonly spec: BeastSpec;
  private env: BossEnv;

  constructor(env: BossEnv, parent: THREE.Object3D, def: BossDef, spec: BeastSpec) {
    this.env = env;
    this.def = def;
    this.spec = spec;
    this.tide = new Pressure<PlayerState>(def.id);
    this.phaseNames = spec.phases;
    this.cx = ZONES[def.zone].ox + def.x;
    this.cz = def.z;
    this.x = this.cx;
    this.z = this.cz + 3;
    this.hp = def.hp;
    this.max = def.hp;
    // a dark hump stands in until the model has loaded (and if it never does)
    this.stand = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshLambertMaterial({ color: 0x2a2622 }));
    this.stand.scale.set(spec.body, spec.height * 0.45, spec.body * 1.4);
    this.stand.position.y = spec.height * 0.4;
    this.root.add(this.stand);
    parent.add(this.root);
    this.y = this.ground(this.x, this.z);
    this.place();
    loadModel(spec.url).then((tpl) => {
      if (this.disposed) return;
      const a = new ModelActor(tpl, 1, 1, spec.tint);
      a.fit(spec.height);
      a.finish({ roughness: 0.9 });
      this.stand.visible = false;
      this.root.add(a.root);
      this.actor = a;
    }, () => {});
  }

  // ------------------------------------------------------------ the Boss surface

  private get heard() {
    return this.env.heard(this.x, this.z, this.def.zone, 80);
  }
  private get sfx() {
    return this.heard ? this.env.audio : SILENT;
  }
  get alive() {
    return this.st !== "dead" && this.st !== "dying";
  }
  get active() {
    return this.st !== "dormant" && this.st !== "dead";
  }
  get fighting() {
    return this.active && this.st !== "dying";
  }
  private get move(): Move {
    return this.spec.moves[this.mi] ?? this.spec.moves[0];
  }

  setMax(max: number) {
    if (!(max > 0)) return;
    const k = this.max > 0 ? this.hp / this.max : 1;
    this.max = max;
    this.hp = this.fighting ? Math.round(max * k) : this.st === "dead" ? 0 : max;
  }

  private clearMarks() {
    for (const d of this.marks) this.env.decals.release(d);
    this.marks = [];
  }

  private clearAdds() {
    for (const m of this.adds) m.remove();
    this.adds.length = 0;
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    this.clearMarks();
    for (const m of this.adds) m.dispose(defer);
    this.adds.length = 0;
    this.actor?.dispose(defer);
    this.actor = null;
    this.root.parent?.remove(this.root);
    const dispose = (r: { dispose: () => void }) => (defer ? defer(r) : r.dispose());
    dispose(this.stand.geometry);
    dispose(this.stand.material as THREE.Material);
  }

  reset() {
    this.clearMarks();
    this.clearAdds();
    this.tide.reset();
    this.hp = this.max;
    this.st = "dormant";
    this.phaseN = 1;
    this.x = this.cx;
    this.z = this.cz + 3;
    this.y = this.ground(this.x, this.z);
    this.yaw = Math.PI;
    this.mv = 0;
    this.deadT = 0;
    this.spoke.clear();
    this.lastHit.clear();
    this.root.visible = true;
    this.place();
  }

  setDead() {
    this.clearMarks();
    this.clearAdds();
    this.st = "dead";
    this.hp = 0;
    this.phaseN = 3;
    this.x = this.cx;
    this.z = this.cz + 2;
    this.y = this.ground(this.x, this.z);
    this.deadT = 10;
    this.root.visible = true;
    this.place();
  }

  startIntro() {
    if (this.st !== "dormant") return;
    this.go("intro", 3);
    this.env.speak(this.spec.greeting);
    this.sfx.growl();
  }

  canTakeHit() {
    return this.fighting && this.st !== "intro" && this.st !== "enrage" && !(this.st === "hidden" && this.move.air === "burrow");
  }

  hitFlags(fromX: number, fromZ: number) {
    const ang = Math.atan2(fromX - this.x, fromZ - this.z);
    const behind = Math.abs(wrap(ang - this.yaw)) > 2.2;
    return { behind, perched: this.st === "hidden", dizzy: this.st === "stagger" };
  }

  netHit(hp: number, fromX: number, fromZ: number, heavy: boolean, fire: boolean) {
    if (!this.alive) return;
    let who: PlayerState | null = null;
    let bd = this.spec.body + 4;
    for (const q of this.foes()) {
      const d = Math.hypot(q.x - fromX, q.z - fromZ);
      if (d < bd) {
        bd = d;
        who = q;
      }
    }
    if (who) this.lastHit.set(who, this.env.time);
    // a heavy blow from behind while it stands between moves makes it reel
    if (!this.puppet && heavy && !fire && this.hitFlags(fromX, fromZ).behind && (this.st === "stalk" || this.st === "recover")) {
      this.env.floater("Staggered!", this.x, this.y + this.spec.height + 0.4, this.z, "crit");
      this.go("hurt", 0.7);
    }
    this.hp = Math.max(0, Math.min(this.hp, hp));
    this.flash = 0.12;
    const k = Math.min(1, this.spec.body / Math.max(0.5, Math.hypot(fromX - this.x, fromZ - this.z)));
    this.env.sparks.burst(fire ? 6 : 10, this.x + (fromX - this.x) * k, this.y + this.spec.height * 0.5, this.z + (fromZ - this.z) * k, 4, 0xffe6b8, 0.35, 0.14, { up: 1, grav: 6 });
    if (this.hp <= 0 && !this.puppet) this.beginDeath();
  }

  parry(s: number) {
    if (!this.fighting || COMMITTED.includes(this.st) || this.st === "stagger") return;
    this.env.floater("Parried!", this.x, this.y + this.spec.height + 0.4, this.z, "crit");
    this.go("stagger", s + 0.3);
  }

  setPuppet(on: boolean) {
    if (this.puppet === on) return;
    this.puppet = on;
    this.net = null;
    this.target = null;
    for (const m of this.adds) m.setPuppet(on);
    if (!on && this.fighting && !["intro", "stalk", "enrage", "stagger", "hurt", "recover"].includes(this.st)) {
      this.root.visible = true;
      this.recover(0.5);
      this.y = this.ground(this.x, this.z);
    }
  }

  snap(): BeastSnap {
    const r = (v: number) => Math.round(v * 100) / 100;
    return {
      s: STATES.indexOf(this.st), t: r(Math.max(0, this.t)), d: r(this.dur), x: r(this.x), z: r(this.z), y: r(this.y), yw: r(this.yaw),
      hp: this.hp, ph: this.phaseN, mi: this.mi, rp: this.rp, p: this.pts.map(r), mv: r(this.mv), pp: this.tide.party,
      ty: this.adds.map((m) => m.snap()),
    };
  }

  applySnap(raw: unknown) {
    const sn = raw as BeastSnap;
    if (!sn || typeof sn.s !== "number") return;
    if (sn.pp) this.tide.party = sn.pp;
    const st = STATES[sn.s] ?? "dormant";
    if (!this.net || Math.hypot(sn.x - this.x, sn.z - this.z) > 14) {
      this.x = sn.x;
      this.z = sn.z;
      this.y = sn.y;
      this.yaw = sn.yw;
    }
    this.net = { x: sn.x, z: sn.z, y: sn.y, yaw: sn.yw };
    this.mi = sn.mi ?? 0;
    this.rp = sn.rp ?? 0;
    this.pts = Array.isArray(sn.p) ? sn.p : [];
    const prev = this.st;
    this.st = st;
    if (st !== prev) this.enter(st, prev);
    if (st !== prev || Math.abs(this.t - sn.t) > 0.25) {
      this.t = sn.t;
      this.dur = Math.max(0.001, sn.d);
    }
    this.hp = Math.min(this.hp, sn.hp);
    if (sn.hp > this.hp + 40) this.hp = sn.hp;
    this.phaseN = sn.ph;
    this.mv = sn.mv;
    // its brood: show the ones we have not seen, forget the ones that are gone
    const ty = Array.isArray(sn.ty) ? sn.ty : [];
    const keys = new Set(ty.map((m) => m[0]));
    for (const m of ty) {
      let add = this.adds.find((a) => a.key === m[0]);
      if (!add) {
        add = new Mob(MOB_KINDS[m[8]] ?? "cave_spider", m[1], m[2], this.def.zone, this.env, false);
        add.key = m[0];
        add.summoned = true;
        add.puppet = true;
        this.adds.push(add);
      }
      add.applySnap(m);
    }
    for (let i = this.adds.length - 1; i >= 0; i--)
      if (!keys.has(this.adds[i].key)) {
        this.adds[i].remove();
        this.adds.splice(i, 1);
      }
  }

  update(dt: number, inArena: boolean) {
    void inArena;
    if (this.flash > 0) this.flash -= dt;
    for (let i = this.adds.length - 1; i >= 0; i--) {
      this.adds[i].update(dt);
      if (!this.puppet && !this.adds[i].alive && this.adds[i].deadT > 5) {
        this.adds[i].remove();
        this.adds.splice(i, 1);
      }
    }
    if (this.puppet) return this.puppetUpdate(dt);
    if (this.fighting && this.st !== "intro" && this.st !== "enrage") {
      for (const h of this.tide.step(dt, this.phaseN, this.foes().filter((q) => Math.hypot(q.x - this.cx, q.z - this.cz) <= this.def.reach), this.x, this.z)) {
        this.env.hazard(h.target, { kind: "rite", x: h.target.x, z: h.target.z, r: h.r, t: h.t, dmg: h.dmg, text: h.text });
      }
    }
    if (this.fighting && this.hp <= 0) this.beginDeath();
    if (this.st === "dormant" || this.st === "dead") {
      if (this.st === "dormant") this.y = this.ground(this.x, this.z);
      this.place();
      this.present(dt);
      return;
    }
    this.think(dt);
  }

  // ------------------------------------------------------------ helpers

  private ground(x: number, z: number) {
    const g = this.env.groundAt(x, z);
    return Number.isFinite(g) ? g : 0;
  }

  private place() {
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw;
  }

  private go(st: St, dur: number) {
    const prev = this.st;
    this.st = st;
    this.t = dur;
    this.dur = Math.max(0.001, dur);
    this.hitSet.clear();
    this.landed = false;
    this.enter(st, prev);
  }

  /** What every client does when the state changes: telegraphs, sounds, dust. */
  private enter(st: St, prev: St) {
    const env = this.env;
    const m = this.move;
    if (prev === "tell" || prev === "hidden" || (prev === "act" && st !== "tell")) this.clearMarks();
    if (st === "tell" || st === "hidden") {
      const need = m.kind === "spit" || m.kind === "dive" ? Math.max(1, this.pts.length / 2) : 1;
      while (this.marks.length < need) this.marks.push(env.decals.get());
    }
    this.root.visible = !(st === "hidden" && m.air === "burrow");
    switch (st) {
      case "tell":
        if (m.kind === "line" || m.kind === "dive") this.sfx.charge();
        else if (m.kind === "summon" || m.kind === "breath") this.sfx.growl();
        break;
      case "act":
        if (m.kind === "ring") {
          env.flashes.ring(this.x, this.y + 0.1, this.z, m.r, this.spec.color, 0.5);
          env.dust.burst(24, this.x, this.y + 0.3, this.z, m.r * 1.5, 0x4a4438, 0.9, 0.35, { up: 1.5 });
          this.sfx.thud();
          if (this.heard) env.shake(0.45);
        } else if (m.kind === "dive") {
          env.dust.burst(30, this.x, this.y + 0.3, this.z, m.r * 1.5, 0x4a4438, 1, 0.4, { up: 2 });
          this.sfx.thud();
          if (this.heard) env.shake(0.6);
        } else this.sfx.swing(true);
        break;
      case "hidden":
        env.dust.burst(20, this.x, this.y + 0.3, this.z, 3, m.air === "fly" ? 0x6a5a4a : 0x2a3a36, 0.8, 0.3, { up: 2 });
        this.sfx.swing(true);
        break;
      case "stagger":
        this.sfx.parry();
        break;
      case "enrage":
        this.sfx.growl();
        if (this.heard) env.shake(0.35);
        env.floater(this.spec.enrage[Math.max(0, Math.min(1, this.phaseN - 2))], this.x, this.y + this.spec.height + 0.6, this.z, "info");
        break;
      case "dying":
        this.deadT = 0;
        this.sfx.death();
        break;
    }
  }

  /** Players it can hurt: in its zone and standing. */
  private foes() {
    return this.env.players().filter((q) => q.zone === this.def.zone && !q.dead);
  }
  private inRing(q: PlayerState) {
    return Math.hypot(q.x - this.cx, q.z - this.cz) < this.def.r + 2;
  }

  /** The nearest player among those who struck it lately (else the nearest), re-picked every ~5 s. */
  private choose(dt: number): PlayerState | null {
    const foes = this.foes().filter((q) => this.inRing(q));
    if (this.target && !foes.includes(this.target)) this.target = null;
    this.retargetT -= dt;
    if (!this.target || this.retargetT <= 0) {
      this.retargetT = 5;
      const now = this.env.time;
      const hitters = foes.filter((q) => now - (this.lastHit.get(q) ?? -1e9) < 12);
      const pool = hitters.length ? hitters : foes;
      let best: PlayerState | null = null;
      let bd = 1e9;
      for (const q of pool) {
        const d = Math.hypot(q.x - this.x, q.z - this.z);
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      this.target = best;
    }
    return this.target;
  }

  private strike(test: (q: PlayerState) => boolean, dmg: number, o: HurtOpts) {
    for (const q of this.foes()) {
      if (this.hitSet.has(q) || !test(q)) continue;
      this.hitSet.add(q);
      this.env.hurt(q, Math.round(dmg * this.tide.dmgMult((this.env.party?.(this.def.id) ?? 1) >= 2, this.phaseN)), this.x, this.z, { ...o, src: this.def.id });
    }
  }

  private inCone(q: PlayerState, r: number, half: number) {
    const dx = q.x - this.x;
    const dz = q.z - this.z;
    if (Math.hypot(dx, dz) > r) return false;
    return Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) < half;
  }

  private inLane(q: PlayerState, len: number, w: number) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const dx = q.x - this.x;
    const dz = q.z - this.z;
    const along = dx * fx + dz * fz;
    const across = Math.abs(dx * fz - dz * fx);
    return along > -this.spec.body && along < len && across < w;
  }

  private faceTo(x: number, z: number, rate: number, dt: number) {
    const d = wrap(Math.atan2(x - this.x, z - this.z) - this.yaw);
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }

  /** Faster every phase, and faster still with a bigger party (data/bosstune.ts). */
  private get pace() {
    return (this.phaseN === 1 ? 1 : this.phaseN === 2 ? 0.85 : 0.72) * (this.tide.tune(this.phaseN)?.pace ?? 1);
  }

  private recover(t: number) {
    this.cd = (t + 0.4 + rng() * 0.4) * this.pace;
    this.go("stalk", 0);
  }

  private beginDeath() {
    if (this.st === "dying" || this.st === "dead") return;
    this.clearMarks();
    for (const m of this.adds) if (m.alive) m.die();
    this.mv = 0;
    this.root.visible = true;
    this.go("dying", 3.5);
  }

  /** Fighters in the ring in turn: spit and dive spread over the party, never the same one twice running. */
  private aimPoints(n: number, p: PlayerState) {
    const foes = this.foes().filter((q) => this.inRing(q));
    const pick: PlayerState[] = [p];
    for (let i = 0; i < foes.length && pick.length < n; i++) {
      const q = foes[(this.turn + i) % foes.length];
      if (!pick.includes(q)) pick.push(q);
    }
    this.turn++;
    this.pts = [];
    for (const q of pick) {
      const c = this.clampToRing(q.x, q.z, 1.6);
      this.pts.push(c.x, c.z);
    }
  }

  private clampToRing(x: number, z: number, inset: number) {
    const dx = x - this.cx;
    const dz = z - this.cz;
    const dd = Math.hypot(dx, dz);
    const lim = this.def.r - inset;
    return dd > lim ? { x: this.cx + (dx / dd) * lim, z: this.cz + (dz / dd) * lim } : { x, z };
  }

  /** Picks the next move: among those of this phase that fit the distance, by weight. */
  private pick(d: number): number {
    const fits: number[] = [];
    let sum = 0;
    this.spec.moves.forEach((m, i) => {
      if ((m.from ?? 1) > this.phaseN || d > m.max || d < (m.min ?? 0)) return;
      if (m.kind === "summon" && this.adds.filter((a) => a.alive).length + (m.count ?? 1) > (this.spec.maxAdds ?? 4)) return;
      fits.push(i);
      sum += m.weight ?? 1;
    });
    if (!fits.length) return -1;
    let r = rng() * sum;
    for (const i of fits) {
      r -= this.spec.moves[i].weight ?? 1;
      if (r <= 0) return i;
    }
    return fits[fits.length - 1];
  }

  private startMove(i: number, p: PlayerState) {
    this.mi = i;
    const m = this.move;
    this.rp = m.repeat ?? 0;
    this.pts = [];
    if (m.kind === "spit" || m.kind === "dive") this.aimPoints(Math.min(3, (m.n ?? 1) + Math.max(0, this.phaseN - (m.from ?? 1))), p);
    if (m.text && !this.spoke.has(i)) {
      this.spoke.add(i);
      this.env.speak(m.text);
    }
    this.go("tell", m.tell * (m.kind === "dive" || m.kind === "spit" ? 1 : Math.max(0.75, this.pace)));
  }

  private spawnAdd(kind: MobKind) {
    const a = rng() * Math.PI * 2;
    const c = this.clampToRing(this.x + Math.cos(a) * (this.spec.body + 2.5), this.z + Math.sin(a) * (this.spec.body + 2.5), 1.5);
    const m = new Mob(kind, c.x, c.z, this.def.zone, this.env, false);
    m.key = "b" + rng().toString(36).slice(2, 7);
    m.summoned = true;
    m.state = "chase";
    m.aggro = true;
    m.cd = 1.2;
    this.adds.push(m);
    this.env.dust.burst(14, c.x, this.ground(c.x, c.z) + 0.3, c.z, 2, 0x3a3430, 0.7, 0.25, { up: 2 });
  }

  // ------------------------------------------------------------ the fight (runs where the world runs)

  private think(dt: number) {
    const env = this.env;
    this.t -= dt;
    const k = 1 - Math.max(0, this.t) / this.dur;
    const p = this.choose(dt);
    const m = this.move;
    this.mv = 0;
    let strafe = 0;

    // phase changes, once each
    const [a2, a3] = this.spec.at;
    if (this.fighting && !COMMITTED.includes(this.st)) {
      if (this.phaseN === 1 && this.hp <= this.max * a2) {
        this.phaseN = 2;
        this.go("enrage", 1.6);
      } else if (this.phaseN === 2 && this.hp <= this.max * a3) {
        this.phaseN = 3;
        this.go("enrage", 1.6);
      }
    }

    const d = p ? Math.hypot(p.x - this.x, p.z - this.z) : 99;
    switch (this.st) {
      case "intro":
      case "enrage":
        if (p) this.faceTo(p.x, p.z, 1.5, dt);
        if (this.t <= 0) this.recover(0.1);
        break;
      case "stalk": {
        if (!p) {
          const hd = Math.hypot(this.cx - this.x, this.cz + 3 - this.z);
          if (hd > 0.8) {
            this.faceTo(this.cx, this.cz + 3, 3, dt);
            this.mv = this.spec.speed[0];
          } else this.faceTo(this.cx, this.cz - 10, 2, dt);
          break;
        }
        this.faceTo(p.x, p.z, 3.5 / this.pace, dt);
        this.cd -= dt;
        if (this.cd <= 0) {
          const i = this.pick(d);
          this.cd = 0.3;
          if (i >= 0) {
            this.startMove(i, p);
            break;
          }
        }
        const close = this.spec.body + 2.2;
        if (d > close + 6) this.mv = this.spec.speed[1];
        else if (d > close) this.mv = this.spec.speed[0];
        else strafe = this.spec.speed[0] * 0.5;
        if (rng() < dt * 0.4) this.side = -this.side;
        break;
      }
      case "tell": {
        if (p && k < 0.7 && m.kind !== "dive") this.faceTo(p.x, p.z, 4 / this.pace, dt);
        if (m.kind === "spit" || m.kind === "dive") {
          // the circles follow their fighters for the first half of the tell, then hold
          if (k < 0.5) this.track(dt);
        }
        if (this.t <= 0) {
          if (m.kind === "dive") {
            this.go("hidden", m.act);
          } else {
            this.go("act", m.act);
            if (m.kind === "summon") for (let n = 0; n < (m.count ?? 1); n++) if (m.add) this.spawnAdd(m.add);
          }
        }
        break;
      }
      case "hidden": {
        // moves under (or over) its target's circle; the circle chases for the first part
        if (k < 0.55) this.track(dt);
        const tx = this.pts[0] ?? this.x;
        const tz = this.pts[1] ?? this.z;
        const sp = Math.max(4, Math.hypot(tx - this.x, tz - this.z) / Math.max(0.1, this.t));
        const dd = Math.hypot(tx - this.x, tz - this.z);
        if (dd > 0.05) {
          const step = Math.min(dd, sp * dt);
          this.x += ((tx - this.x) / dd) * step;
          this.z += ((tz - this.z) / dd) * step;
          this.faceTo(tx, tz, 6, dt);
        }
        if (this.t <= 0) {
          this.x = tx;
          this.z = tz;
          this.go("act", 0.45);
          for (let i = 0; i < this.pts.length; i += 2) {
            const cx = this.pts[i];
            const cz = this.pts[i + 1];
            this.strike((q) => Math.hypot(q.x - cx, q.z - cz) < m.r, m.dmg, { knock: m.knock ?? 3 });
            if (i) env.flashes.ring(cx, this.ground(cx, cz) + 0.1, cz, m.r, this.spec.color, 0.45);
          }
        }
        break;
      }
      case "act": {
        const opts: HurtOpts = { knock: m.knock ?? 1.6, parryable: !!m.parry, source: m.parry ? { stagger: (s) => this.parry(s) } : undefined };
        switch (m.kind) {
          case "cone":
            if (k < 0.7) this.strike((q) => this.inCone(q, m.r, m.half ?? 0.8), m.dmg, opts);
            break;
          case "ring":
            if (k < 0.5) this.strike((q) => Math.hypot(q.x - this.x, q.z - this.z) < m.r, m.dmg, opts);
            break;
          case "breath":
            if (k > 0.15) {
              this.strike((q) => this.inCone(q, m.r, m.half ?? 0.4), m.dmg, opts);
              if (p) this.faceTo(p.x, p.z, 0.6, dt);
            }
            break;
          case "line": {
            const sp = m.r / m.act;
            const nx = this.x + Math.sin(this.yaw) * sp * dt;
            const nz = this.z + Math.cos(this.yaw) * sp * dt;
            const s = env.col.resolve(nx, nz, this.spec.body);
            this.x = s.x;
            this.z = s.z;
            this.mv = sp;
            if (rng() < 0.6) env.dust.emit({ x: this.x, y: this.y + 0.15, z: this.z, vx: rng() - 0.5, vy: 0.8, vz: rng() - 0.5, life: 0.5, size: 0.4, color: 0x4a4438, a: 0.5, grav: 1 });
            this.strike((q) => Math.hypot(q.x - this.x, q.z - this.z) < this.spec.body + 1, m.dmg, { knock: m.knock ?? 3 });
            break;
          }
          case "spit":
            if (k > 0.35 && !this.landed) {
              this.landed = true;
              // lands once, everywhere at once
              for (let i = 0; i < this.pts.length; i += 2) {
                const cx = this.pts[i];
                const cz = this.pts[i + 1];
                this.strike((q) => Math.hypot(q.x - cx, q.z - cz) < m.r, m.dmg, { knock: m.knock ?? 1.2 });
                env.flashes.ring(cx, this.ground(cx, cz) + 0.1, cz, m.r, this.spec.color, 0.4);
              }
            }
            break;
        }
        if (this.t <= 0) {
          if (this.rp > 0 && (m.kind === "cone" || m.kind === "ring" || m.kind === "line")) {
            this.rp--;
            if (p) this.faceTo(p.x, p.z, 99, 1);
            this.go("tell", m.tell * 0.6 * Math.max(0.75, this.pace));
          } else this.go("recover", m.recover * this.pace);
        }
        break;
      }
      case "recover":
        if (p && k > 0.4) this.faceTo(p.x, p.z, 2.5, dt);
        if (this.t <= 0) this.recover(0);
        break;
      case "stagger":
      case "hurt":
        if (this.t <= 0) this.recover(0.2);
        break;
      case "dying":
        this.deadT += dt;
        if (this.t <= 0) {
          this.st = "dead";
          env.dust.burst(30, this.x, this.y + 0.3, this.z, this.spec.body * 2, 0x4a4438, 1.2, 0.3, { up: 1 });
        }
        break;
    }

    if (this.mv > 0 && this.st !== "act") {
      const vx = Math.sin(this.yaw) * this.mv;
      const vz = Math.cos(this.yaw) * this.mv;
      const s = env.col.resolve(this.x + vx * dt, this.z + vz * dt, this.spec.body);
      this.x = s.x;
      this.z = s.z;
    }
    if (strafe) {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const s = env.col.resolve(this.x + fz * strafe * this.side * dt, this.z - fx * strafe * this.side * dt, this.spec.body);
      this.x = s.x;
      this.z = s.z;
      this.mv = Math.max(this.mv, strafe);
    }
    // the ring holds it
    const c = this.clampToRing(this.x, this.z, this.spec.body + 0.5);
    this.x = c.x;
    this.z = c.z;
    if (!Number.isFinite(this.x) || !Number.isFinite(this.z)) {
      this.x = this.cx;
      this.z = this.cz;
    }
    const g = this.ground(this.x, this.z);
    this.y = this.st === "hidden" && m.air === "fly" ? g + 6 * Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) : g;
    this.place();
    this.present(dt);
  }

  /** Spit and dive circles creep after their fighters. */
  private track(dt: number) {
    const foes = this.foes();
    for (let i = 0; i < this.pts.length; i += 2) {
      let best: PlayerState | null = null;
      let bd = 6;
      for (const q of foes) {
        const dd = Math.hypot(q.x - this.pts[i], q.z - this.pts[i + 1]);
        if (dd < bd) {
          bd = dd;
          best = q;
        }
      }
      if (!best) continue;
      const k = Math.min(1, dt * 3);
      const c = this.clampToRing(this.pts[i] + (best.x - this.pts[i]) * k, this.pts[i + 1] + (best.z - this.pts[i + 1]) * k, 1.6);
      this.pts[i] = c.x;
      this.pts[i + 1] = c.z;
    }
  }

  // ------------------------------------------------------------ puppets

  private puppetUpdate(dt: number) {
    if (this.st === "dormant" || this.st === "dead") {
      this.place();
      this.present(dt);
      return;
    }
    this.t -= dt;
    if (this.net) {
      const k = Math.min(1, dt * (this.st === "act" || this.st === "hidden" ? 16 : 9));
      this.x += (this.net.x - this.x) * k;
      this.z += (this.net.z - this.z) * k;
      this.y += (this.net.y - this.y) * k;
      this.yaw += wrap(this.net.yaw - this.yaw) * Math.min(1, dt * 10);
    }
    if (this.st === "dying") {
      this.deadT += dt;
      if (this.t <= 0 && this.deadT > 3.4) this.st = "dead";
    }
    this.place();
    this.present(dt);
  }

  // ------------------------------------------------------------ what everyone sees

  private present(dt: number) {
    const k = 1 - Math.max(0, this.t) / this.dur;
    const m = this.move;
    const col = this.spec.color;
    if (this.st === "tell" || this.st === "hidden") {
      const pk = this.st === "hidden" ? 0.5 + 0.5 * k : this.move.kind === "dive" ? 0.5 * k : k;
      if (m.kind === "cone" || m.kind === "breath") this.marks[0]?.show(1, this.x, this.y, this.z, this.yaw, m.r, pk, { half: m.half ?? (m.kind === "breath" ? 0.4 : 0.8), color: col });
      else if (m.kind === "ring") this.marks[0]?.show(0, this.x, this.y, this.z, 0, m.r, pk, { color: col });
      else if (m.kind === "line") this.marks[0]?.show(2, this.x, this.y, this.z, this.yaw, m.r + this.spec.body, pk, { w: m.w ?? this.spec.body + 0.6, color: col });
      else if (m.kind === "spit" || m.kind === "dive")
        for (let i = 0; i * 2 < this.pts.length && i < this.marks.length; i++) {
          const x = this.pts[i * 2];
          const z = this.pts[i * 2 + 1];
          this.marks[i].show(0, x, this.ground(x, z), z, 0, m.r, pk, { color: col });
        }
      else if (m.kind === "summon") this.marks[0]?.show(0, this.x, this.y, this.z, 0, this.spec.body + 2.5, pk, { color: col, alpha: 0.5 });
    }
    if (this.st === "act" && m.kind === "breath" && this.heard) {
      // a stream of fire (or bile) along the wedge
      for (let i = 0; i < 3; i++) {
        const a = this.yaw + (rng() - 0.5) * (m.half ?? 0.4) * 1.6;
        const s = 2 + rng() * 6;
        this.env.sparks.emit({ x: this.x + Math.sin(this.yaw) * this.spec.body, y: this.y + this.spec.height * 0.55, z: this.z + Math.cos(this.yaw) * this.spec.body, vx: Math.sin(a) * s * 1.6, vy: -0.5, vz: Math.cos(a) * s * 1.6, life: 0.6, size: 0.35, color: col, grav: -0.5 });
      }
    }
    if (this.st === "hidden" && m.air === "burrow" && this.heard && rng() < dt * 20) {
      this.env.dust.emit({ x: this.x + (rng() - 0.5) * 2, y: this.y + 0.1, z: this.z + (rng() - 0.5) * 2, vx: 0, vy: 1, vz: 0, life: 0.6, size: 0.5, color: 0x2a3a36, a: 0.6, grav: 1 });
    }
    const glow = this.spec.glow?.[Math.max(0, this.phaseN - 1)] ?? 0;
    if (this.stand.visible) (this.stand.material as THREE.MeshLambertMaterial).emissive.setHex(this.flash > 0 ? 0x884433 : glow);
    const a = this.actor;
    if (!a) return;
    a.flash(this.flash > 0);
    const c = this.spec.clips;
    const pick = (...n: (string | undefined)[]) => n.find((x) => x && a.has(x)) ?? c.idle;
    switch (this.st) {
      case "dormant":
        return c.sleep && a.has(c.sleep) ? a.pose(c.sleep, dt, undefined, 0.6, 4) : a.pose(c.idle, dt, undefined, 0.5, 4);
      case "intro":
        return a.pose(pick(c.wake, c.roar), dt, Math.min(1, k * 1.2), 1, 6);
      case "enrage":
        return a.pose(pick(c.roar), dt, Math.min(1, k * 1.1), 1, 10);
      case "dying":
        return a.pose(pick(c.death), dt, Math.min(1, k * 1.3) * 0.98, 1, 10);
      case "dead":
        return a.pose(pick(c.death), dt, 0.98, 1, 10);
      case "stagger":
      case "hurt":
        return a.pose(pick(c.hit), dt, Math.min(1, k * 1.4), 1, 20);
      case "tell":
        if (m.tellClip && a.has(m.tellClip)) return a.pose(m.tellClip, dt, k * 0.9, 1, 14);
        return a.pose(pick(m.clip), dt, k * 0.4, 1, 14);
      case "act":
        if (m.kind === "line") return a.pose(pick(m.clip, c.run), dt, undefined, 1.4, 20);
        return a.pose(pick(m.clip), dt, 0.4 + Math.min(1, k) * 0.58, 1, 24);
      case "hidden":
        if (m.air === "fly") return a.pose(pick(c.fly, m.clip), dt, undefined, 1, 8);
        return a.pose(pick(m.clip), dt, 0.99, 1, 8);
    }
    if (this.mv > this.spec.speed[0] * 1.3) a.pose(c.run, dt, undefined, Math.max(0.6, this.mv / this.spec.speed[1]));
    else if (this.mv > 0.2) a.pose(c.walk, dt, undefined, Math.max(0.5, this.mv / this.spec.speed[0]));
    else a.pose(c.idle, dt, undefined, 1, 6);
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
