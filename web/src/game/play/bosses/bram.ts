import { rng } from "../../engine/rng.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ADV, ADV_ANIMS, ModelActor, loadModel } from "../../engine/models.ts";
import { lowTier } from "../../engine/lowTier.ts";
import { cullOutOfView, mergeSkinnedParts } from "../../engine/partmerge.ts";
import { selectDisposable, type DisposeLater } from "../../engine/dispose.ts";
import { Poser, buildHuman, characterMaterial, poseHuman, type HumanAction, type HumanLook, type Rig } from "../../engine/rig.ts";
import { BOSSES, type BossDef } from "../../data/bosses.ts";
import { BossPoise, Pressure, fightersOf } from "../../data/bosstune.ts";
import { Flinch } from "../../systems/combat/react.ts";
import { ff } from "../../../ui/flags.ts";
import { ZONES } from "../../data/zones.ts";
import type { Boss, BossEnv } from "../bossapi.ts";
import { SILENT, type HurtOpts, type PlayerState } from "../env.ts";
import { Mob, MOB_KINDS, type MobSnap } from "../mobs.ts";
import { weaponModel } from "../weapons.ts";
import { tag } from "../../engine/tag.ts";
import { DOOR, FOOT, GROVE, TRAIL, WAKE_S, toShrine } from "../../world/warden-line.ts";
import { makeWay } from "../../world/make-way.ts";
import { CASTLE_DOOR, GATE, PATH_EAST, PATH_MAIN } from "../../world/layout.ts";
import { LIFT } from "../../systems/shift-lift.ts";
import { BLOW, BramArc, BramLane, BramToll, FIXED, HUNG, LEAP, OPENS, RUN, TOLL, opened, tolled } from "./bram-toll.ts";
import { BramBonds, WAKES, holdOf } from "./bram-bonds.ts";

/**
 * Bram, Warden of the Giant Forest (the first memorable boss: the ruined shrine
 * clearing in Hearthfen's Giant Forest).
 * He sleeps bound in roots while Cookie's music plays. Once Cookie is beaten his bell answers from the forest and he pulls at them;
 * step onto his ground and he tears loose, and always opens with one slow slam of the bell.
 *  1. The warden wakes: slow, heavy two-hit maul combos with clear arc tells, and a
 *     charge across the clearing when his foe keeps its distance.
 *  2. The forest rages: faster, three-hit combos, and a leap slam onto whoever stands
 *     farthest off — while the roots answer under whoever crowds him.
 * Death: one knee, maul planted, head bowed. The trees lean back, and let go: the roots flower round him, and his bell hangs over
 * the road he held, there and at every later visit.
 */

type St =
  | "dormant" | "intro" | "stalk" | "tell" | "swing" | "chargetell" | "charge"
  | "leaptell" | "leap" | "slam" | "recover" | "enrage" | "stagger" | "hurt" | "dying" | "dead";

/** Network order of Bram.st. */
const STATES: St[] = [
  "dormant", "intro", "stalk", "tell", "swing", "chargetell", "charge",
  "leaptell", "leap", "slam", "recover", "enrage", "stagger", "hurt", "dying", "dead",
];
/** States with a telegraph on the ground (the leap keeps its landing ring while airborne: bram-toll.ts draws that one). */
const TELLS: St[] = ["tell", "chargetell", "leaptell", "leap"];
const LEAPS: St[] = ["leaptell", "leap"];
/** States a blow cannot interrupt. */
const COMMITTED: St[] = ["intro", "enrage", "leap", "slam", "charge", "dying", "dead", "dormant"];


export type BramSnap = {
  s: number; t: number; d: number; x: number; z: number; y: number; yw: number; hp: number; ph: number;
  eg: number; tx: number; tz: number; mv: number; cb: number; sd: number;
  /** the party size the runner is fighting at, so a new runner carries it on; absent from older clients */
  pp?: number;
  adds?: MobSnap[];
};

const LOOK: HumanLook = {
  skin: 0x8a6a48,
  hair: 0x4a3a28,
  hairStyle: "long",
  shirt: 0x4a3d28,
  coat: 0x3a4a2a,
  coatLong: true,
  trousers: 0x2e2a22,
  boots: 0x241c14,
  belt: 0x3a2a1a,
  frame: 1.35,
  height: 2.05,
  beard: true,
};

export class Bram implements Boss {
  readonly def: BossDef;
  readonly phaseNames: string[];
  readonly adds: Mob[] = [];
  readonly cx: number;
  readonly cz: number;
  rig: Rig;
  poser: Poser;
  mat: THREE.MeshStandardMaterial;
  holder = new THREE.Group();
  actor: ModelActor | null = null;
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
  /** phase two has begun (the enrage fires exactly once) */
  enraged = false;
  /** veyrmarch.ff.poise: a heavy blow chips this bar; broken, he staggers (then shrugs it off for a while) */
  private poise = new BossPoise("bram");
  /** veyrmarch.ff.reacts: the lean away from a blow */
  private flinch = new Flinch();
  puppet = false;
  /** combo: which blow of how many */
  comboI = 0;
  comboN = 2;
  cd = 1.2;
  mv = 0;
  /** sideways step while circling (sign) */
  side = 1;
  gait = 0;
  flash = 0;
  kx = 0;
  kz = 0;
  tx = 0;
  tz = 0;
  sx = 0;
  sz = 0;
  deadT = 0;
  hitDone = false;
  private toll: BramToll;
  private lane: BramLane;
  private arc: BramArc;
  private onward: Onward;
  private road: RoadSigns;
  /** seconds he has lain there, for the words that follow; and which of them were said since the world loaded */
  private laidT = 0;
  private saidFree = false;
  private saidWay = false;
  /** how far through the leap's warning it was, for the stroke as the ring is fixed; and the leaps told in words in this fight */
  private tolledTo = 0;
  private told = 0;
  /** where the lane was laid when he set off, for as long as he runs it; whether he now stands winded at the end of one; and how often that was told in words */
  private runs = { x: NaN, z: NaN, yaw: 0 };
  private winded = false;
  private toldWinded = 0;
  private bonds: BramBonds;
  /** how far through his waking he was */
  private woke = 0;
  /** the slam he opens with is under way */
  private opening = false;
  /** his bell over the road: whether the arch still stands there, seconds since it was set swinging, and whether you were under it */
  private arch: () => boolean;
  private rung = -1;
  private under = false;
  /** what was said of him on the way since the world loaded, how long you have stood there, and when he last pulled at his roots */
  private call = { castle: false, near: false, bell: false, stood: 0, heave: 0, said: -99 };
  /** seconds until the roots he has called have struck */
  private rootsT = 0;
  /** how hard he fights for this many fighters, and his pressure attack (data/bosstune.ts) */
  private tide: Pressure<PlayerState>;
  private net: { x: number; z: number; y: number; yaw: number } | null = null;
  private hitSet = new Set<PlayerState>();
  private target: PlayerState | null = null;
  private retargetT = 0;
  private lastHit = new Map<PlayerState, number>();
  private disposed = false;

  /** Bram's body and fight. */
  private env: BossEnv;
  private parent: THREE.Object3D;
  private greeting: string;
  constructor(env: BossEnv, parent: THREE.Object3D, def: BossDef = BOSSES.bram, o: { weapon?: string; phases?: string[]; greeting?: string } = {}) {
    this.env = env;
    this.parent = parent;
    this.def = def;
    this.tide = new Pressure<PlayerState>(def.id);
    this.greeting = o.greeting ?? "You cut the old wood. Now the old wood cuts back.";
    this.phaseNames = o.phases ?? ["", "The Warden wakes", "The forest rages", "The heartwood splits"];
    this.cx = ZONES[this.def.zone].ox + this.def.x;
    this.cz = this.def.z;
    this.x = this.cx;
    this.z = this.cz + 2.5;
    this.hp = this.def.hp;
    this.max = this.def.hp;
    this.rig = buildHuman(LOOK);
    this.mat = characterMaterial.clone() as THREE.MeshStandardMaterial;
    this.rig.mesh.material = this.mat;
    this.rig.group.updateMatrixWorld(true);
    this.holder.add(weaponModel(o.weapon ?? "wpn_bram_maul"));
    this.rig.sockets.gripR.add(this.holder);
    this.poser = new Poser(this.rig);
    parent.add(this.rig.group);
    this.toll = new BramToll(parent, this.holder);
    this.lane = new BramLane(parent);
    this.arc = new BramArc(parent);
    this.bonds = new BramBonds(parent);
    this.arch = makeWay(parent).solid([{ x: DOOR.x, z: DOOR.z, r: FOOT + 1 }]);
    this.onward = new Onward(parent);
    this.road = new RoadSigns(parent, env);
    this.place();
    this.pose(1, "none", 0);
  }

  // ------------------------------------------------------------ the Boss surface

  get heard() {
    return this.env.heard(this.x, this.z, this.def.zone, 70);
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

  setMax(max: number) {
    if (!(max > 0)) return;
    const k = this.max > 0 ? this.hp / this.max : 1;
    this.max = max;
    this.hp = this.fighting ? Math.round(max * k) : this.st === "dead" ? 0 : max;
  }

  private clearFight() {
    this.toll.hide();
    this.lane.hide();
    this.arc.hide();
    this.told = this.toldWinded = this.tolledTo = this.rootsT = 0;
    this.winded = false;
    this.lastHit.clear();
  }

  private clearAdds(defer?: DisposeLater) {
    for (const add of this.adds) add.dispose(defer);
    this.adds.length = 0;
  }

  private makeAdd(key: string, x: number, z: number) {
    const add = new Mob("goblin", x, z, this.def.zone, this.env, false);
    add.key = key;
    add.summoned = true;
    this.adds.push(add);
    return add;
  }

  private summon() {
    const fighters = fightersOf(Math.max(this.env.party?.(this.def.id) ?? 1, this.foes().filter((q) => this.inRing(q)).length));
    const offsets = fighters >= 3 ? [-4, 4] : [4];
    for (const [i, offset] of offsets.entries()) {
      const spot = this.env.col.resolve(this.cx + offset, this.cz + 1, 0.45);
      const add = this.makeAdd(`${this.def.id}-add-${i}`, spot.x, spot.z);
      add.state = "chase";
      add.aggro = true;
      add.cd = 1.5;
      this.env.dust.burst(16, add.x, add.y + 0.4, add.z, 3, 0x8aa040, 0.65, 0.3);
    }
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    this.clearAdds(defer);
    this.clearFight();
    this.toll.dispose();
    this.lane.dispose();
    this.arc.dispose();
    this.bonds.dispose();
    this.onward.dispose();
    this.road.dispose();
    const actor = this.actor;
    actor?.dispose(defer);
    this.actor = null;
    const actorObjects = new Set<THREE.Object3D>();
    actor?.root.traverse((o) => actorObjects.add(o));
    const geometries = new Set<THREE.BufferGeometry>();
    this.rig.group.traverse((o) => {
      if (actorObjects.has(o)) return;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) geometries.add(mesh.geometry);
    });
    this.rig.group.parent?.remove(this.rig.group);
    const dispose = (resource: { dispose: () => void }) => defer ? defer(resource) : resource.dispose();
    for (const geometry of selectDisposable(geometries, new Set())) dispose(geometry);
    dispose(this.rig.mesh.skeleton);
    dispose(this.mat);
  }

  reset() {
    this.clearFight();
    this.clearAdds();
    this.tide.reset();
    this.hp = this.max;
    this.st = "dormant";
    this.phaseN = 1;
    this.enraged = false;
    this.poise.reset();
    this.flinch.clear();
    this.x = this.cx;
    this.z = this.cz + 2.5;
    this.y = this.ground(this.x, this.z);
    this.yaw = Math.PI;
    this.kx = this.kz = 0;
    this.mv = 0;
    this.deadT = 0;
    this.place();
  }

  setDead() {
    this.clearFight();
    this.clearAdds();
    this.st = "dead";
    this.hp = 0;
    this.phaseN = 2;
    this.enraged = true;
    this.x = this.cx;
    this.z = this.cz + 1.5;
    this.y = this.ground(this.x, this.z);
    this.yaw = Math.PI;
    this.deadT = 10;
    this.place();
    this.poseKneel(1, 1);
  }

  startIntro() {
    if (this.st !== "dormant") return;
    this.go("intro", WAKES.long);
    this.env.speak(this.stirred ? "You stopped the music. I was told to close this road." : this.greeting);
  }

  canTakeHit() {
    if (!this.fighting) return false;
    return this.st !== "intro" && this.st !== "enrage";
  }

  hitFlags(fromX: number, fromZ: number) {
    const ang = Math.atan2(fromX - this.x, fromZ - this.z);
    const behind = Math.abs(wrap(ang - this.yaw)) > 2.1;
    const grounded = this.st !== "leap" && this.st !== "leaptell";
    return { behind: behind && grounded, perched: false, dizzy: this.st === "stagger" };
  }

  netHit(hp: number, fromX: number, fromZ: number, heavy: boolean, fire: boolean) {
    if (!this.alive) return;
    const f = this.hitFlags(fromX, fromZ);
    // who struck: the standing player nearest the blow's origin
    let who: PlayerState | null = null;
    let bd = 4;
    for (const q of this.foes()) {
      const d = Math.hypot(q.x - fromX, q.z - fromZ);
      if (d < bd) {
        bd = d;
        who = q;
      }
    }
    if (who) this.lastHit.set(who, this.env.time);
    if (!this.puppet) {
      if (heavy && !fire && f.behind && !COMMITTED.includes(this.st) && this.st !== "stagger") {
        this.env.floater("Staggered!", this.x, this.y + 2.6, this.z, "crit");
        this.go("hurt", 0.75);
      } else if (ff("poise") && this.poise.hit(heavy && !fire, this.phaseN) && !COMMITTED.includes(this.st) && this.st !== "stagger" && this.st !== "hurt") {
        this.env.floater("Poise broken!", this.x, this.y + 2.6, this.z, "crit");
        this.go("stagger", this.poise.stagger);
      }
    }
    if (ff("reacts")) this.flinch.hit(this, { x: fromX, z: fromZ }, heavy);
    this.hp = Math.max(0, Math.min(this.hp, hp));
    this.flash = 0.12;
    this.env.sparks.burst(fire ? 6 : 10, this.x + (fromX - this.x) * 0.3, this.y + 1.3, this.z + (fromZ - this.z) * 0.3, 4, 0xffe6b8, 0.35, 0.14, { up: 1, grav: 6 });
    if (this.hp <= 0 && !this.puppet) this.beginDeath();
  }

  parry(s: number) {
    if (!this.fighting) return;
    if (this.st === "leap" || this.st === "slam" || this.st === "charge" || this.st === "enrage" || this.st === "intro") return;
    this.env.floater("Parried!", this.x, this.y + 2.6, this.z, "crit");
    this.go("stagger", s + 0.4);
  }

  setPuppet(on: boolean) {
    if (this.puppet === on) return;
    this.puppet = on;
    this.clearAdds();
    this.net = null;
    this.target = null;
    if (!on && this.fighting && !["intro", "stalk", "enrage", "stagger", "hurt", "recover"].includes(this.st)) {
      // took over mid-attack: settle and decide afresh
      this.recover(0.5);
      this.y = this.ground(this.x, this.z);
    }
  }

  snap(): BramSnap {
    const r = (v: number) => Math.round(v * 100) / 100;
    return {
      s: STATES.indexOf(this.st), t: r(Math.max(0, this.t)), d: r(this.dur), x: r(this.x), z: r(this.z), y: r(this.y), yw: r(this.yaw),
      hp: this.hp, ph: this.phaseN, eg: this.enraged ? 1 : 0, tx: r(this.tx), tz: r(this.tz), mv: r(this.mv), cb: this.comboI, sd: this.side,
      pp: this.tide.party,
      adds: this.adds.map((add) => add.snap()),
    };
  }

  applySnap(raw: unknown) {
    const sn = raw as BramSnap;
    if (!sn || typeof sn.s !== "number") return;
    if (sn.pp) this.tide.party = sn.pp;
    const st = STATES[sn.s] ?? "dormant";
    if (!this.net || Math.hypot(sn.x - this.x, sn.z - this.z) > 12) {
      this.x = sn.x;
      this.z = sn.z;
      this.y = sn.y;
      this.yaw = sn.yw;
    }
    this.net = { x: sn.x, z: sn.z, y: sn.y, yaw: sn.yw };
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
    this.enraged = !!sn.eg;
    this.tx = sn.tx;
    this.tz = sn.tz;
    this.mv = sn.mv;
    this.comboI = sn.cb;
    this.comboN = sn.ph >= 3 ? 4 : sn.ph === 2 ? 3 : 2;
    this.side = sn.sd || 1;
    if (this.puppet) {
      // Older runners omit adds. Only mirror the two reserved goblin slots,
      // never arbitrary mob keys from a stale or malformed zone packet.
      const incoming = this.fighting && sn.eg && Array.isArray(sn.adds)
        ? sn.adds.slice(0, 2).filter((a) => Array.isArray(a) &&
            (a[0] === `${this.def.id}-add-0` || a[0] === `${this.def.id}-add-1`) &&
            a.length >= 9 && a.slice(1, 9).every(Number.isFinite) && MOB_KINDS[a[8]] === "goblin")
        : [];
      for (let i = this.adds.length - 1; i >= 0; i--) {
        if (incoming.some(([key]) => key === this.adds[i].key)) continue;
        this.adds[i].dispose();
        this.adds.splice(i, 1);
      }
      for (const snap of incoming) {
        const add = this.adds.find((m) => m.key === snap[0]) ?? this.makeAdd(snap[0], snap[1], snap[2]);
        add.setPuppet(true);
        add.applySnap(snap);
      }
    }
  }

  /** Cookie's music has stopped, and he has not been beaten since. */
  private get stirred() {
    return !!this.env.flag?.("cookie") && !this.env.flag?.("bram");
  }

  /** Why he comes, told on the way to him: at the castle's step his bell answers the silence, and by the watch-post he pulls at his roots. */
  private calls(dt: number) {
    const me = this.env.player, c = this.call;
    if (this.st !== "dormant" || me.zone !== this.def.zone || me.dead || !this.stirred) return void (c.stood = 0);
    const off = Math.hypot(me.x - GROVE.x, me.z - GROVE.z), castle = Math.hypot(me.x - CASTLE_DOOR.x, me.z - CASTLE_DOOR.z);
    // each pull of his is a stroke of the bell on his maul
    const heave = Math.floor(this.env.time / 5);
    if (heave !== c.heave && off < 46) this.stroke(247);
    c.heave = heave;
    const at = !c.near && off < 27 ? "near" : !c.castle && castle < 24 ? "castle" : null;
    if (!at) return void (c.stood = 0);
    // (a moment there first: the way out of the castle opens on a dark screen)
    const was = c.stood;
    c.stood += dt;
    if (at === "castle" && was < 1.4 && c.stood >= 1.4) this.env.audio.bell(0.16, 247);
    if (c.stood < (at === "castle" ? 1.6 : 0.3)) return;
    c[at] = true;
    c.stood = 0;
    this.env.say?.(at === "castle" ? "Cookie's music has stopped. Deep in the forest, a bell answers." : "The music kept the Warden asleep. Now he pulls at his roots.");
  }

  /** Beaten: his bell over the road, which swings once for whoever comes in under it. */
  private hung(dt: number) {
    const me = this.env.player, d = me.zone === this.def.zone ? Math.hypot(me.x - DOOR.x, me.z - DOOR.z) : Infinity, c = this.call;
    if (this.rung >= 0) this.rung += dt;
    const under = d < 4.2, first = this.laidT >= BELL.after && this.laidT - dt < BELL.after && this.laidT < 90;
    if (first || under && !this.under) {
      this.rung = 0;
      if (d < 40) this.env.audio.bell(first ? 0.24 : 0.2, 294);
      if (first && d < 40) this.env.sparks.burst(22, DOOR.x, this.ground(DOOR.x, DOOR.z) + HUNG.up - 0.6, DOOR.z, 2.2, 0xffb04a, 1.1, 0.16, { up: 0.6, grav: 1.5 });
    }
    this.under = under;
    // on a later visit, and not on top of what the miners' sign says
    if (!c.bell && d < 6 && !me.dead && this.laidT > 30 && this.env.time - c.said > 4) {
      c.bell = true;
      this.env.say?.("Bram's bell. He held this road open, and it is open still.");
    }
    this.toll.keep({ x: DOOR.x, y: this.ground(DOOR.x, DOOR.z) + HUNG.up, z: DOOR.z, yaw: DOOR.yaw }, d < HUNG.seen && this.arch(), this.rung, this.env.time);
  }

  update(dt: number, inArena: boolean) {
    void inArena;
    const stood = this.st !== "dead";
    this.run(dt);
    this.lead(dt, stood);
    this.road.update(dt, this.st === "dead");
    const at = LEAPS.includes(this.st) ? this.tolls(this.st === "leap") : 0;
    const me = this.env.player, far = Math.hypot(me.x - this.x, me.z - this.z);
    // the second stroke: from here the ring stays where it is
    if (at >= FIXED && this.tolledTo > 0 && this.tolledTo < FIXED) {
      this.stroke(392);
      this.env.sparks.burst(12, this.x, this.y + 2.2, this.z, 2.5, 0xffb04a, 0.6, 0.14, { up: 1.5, grav: 2 });
    }
    this.tolledTo = at;
    this.calls(dt);
    const down = this.st === "dead", awake = this.st === "dormant" ? -1 : this.st === "intro" ? this.dur - this.t : 99;
    // bound where he stands on his mark, though he has begun to turn; in flower where he lies
    this.bonds.show(this.x, this.z, (x, z) => this.ground(x, z), awake > WAKES.long || this.st === "dying" ? (down ? holdOf(99, this.laidT, false, 0) : null) : holdOf(awake, -1, this.stirred, this.env.time), me.zone === this.def.zone ? far : Infinity, this.env.time);
    if (down && this.laidT >= BELL.after) return this.hung(dt);
    this.rung = -1;
    this.toll.hang(dt, me.zone === this.def.zone && far < 34, this.yaw, this.y, at, Math.sin(this.gait) * Math.min(0.3, this.mv * 0.12));
  }

  /** 0..1 through the warning of the slam he is on. */
  private tolls(flying: boolean) {
    return (this.opening ? opened : tolled)(flying, this.t);
  }

  /** Once he is down: lamplight from where he lies to the miners' sign outside the door, and what it is for in words. His roots held the
   *  lift in their mine (shift-approach.ts). Every client does this for itself, from nothing but his lying there. */
  private lead(dt: number, stood: boolean) {
    if (this.st !== "dead") return this.onward.hide();
    if (stood) this.laidT = 0; // seen falling
    else if (!this.onward.laid) this.laidT = 99; // come upon later
    this.laidT += dt;
    const me = this.env.player, here = me.zone === this.def.zone, sign = Math.hypot(me.x - TRAIL.x, me.z - TRAIL.z);
    this.onward.show(this.x, this.z, (x, z) => this.ground(x, z), Math.min(1, this.laidT / LEAD.runs), here && sign < LEAD.seen, this.env.time);
    if (!here || me.dead) return;
    if (!this.saidFree && this.laidT > LEAD.words && this.laidT < 30 && sign < LEAD.seen) {
      this.saidFree = true;
      this.call.said = this.env.time;
      this.env.say?.("The roots let go. Far off, down in the Lanternvein, a lift begins to run.");
    } else if (!this.saidWay && sign < LEAD.near) {
      this.saidWay = true;
      this.call.said = this.env.time;
      this.env.say?.("A miners' lamp. Lanternvein Mine: through the Green Gate, and down by the quarry.");
    }
  }

  /** One stroke of the bell on his maul, fainter from further off. */
  private stroke(base: number) {
    const me = this.env.player;
    this.sfx.bell(0.26 * Math.max(0.15, 1 - Math.hypot(me.x - this.x, me.z - this.z) / 60), base);
  }

  private run(dt: number) {
    if (this.flash > 0) this.flash -= dt;
    const glow = this.phaseN >= 3 && this.fighting ? 0x2a3a0c : this.phaseN === 2 && this.fighting ? 0x1a2408 : 0x000000;
    this.mat.emissive.setHex(this.flash > 0 ? 0xff9966 : glow);
    this.mat.emissiveIntensity = this.flash > 0 ? 0.9 : 0.6;
    if (this.puppet) {
      for (const add of this.adds) add.update(dt);
      return this.puppetUpdate(dt);
    }
    // the roots answer under whoever crowds him, from phase two on; never under the bell's ring, nor the ring over them: one circle at a time
    if (this.rootsT > 0) this.rootsT -= dt;
    if (this.fighting && this.st !== "intro" && this.st !== "enrage" && !LEAPS.includes(this.st)) {
      for (const h of this.tide.step(dt, this.phaseN, this.foes().filter((q) => Math.hypot(q.x - this.cx, q.z - this.cz) <= this.def.reach), this.x, this.z)) {
        this.rootsT = Math.max(this.rootsT, h.t);
        this.env.hazard(h.target, { kind: "rite", x: h.target.x, z: h.target.z, r: h.r, t: h.t, dmg: h.dmg, text: h.text });
      }
    }
    if (this.fighting) this.poise.tick(dt, this.phaseN);
    // took over a fight whose last blow landed while this client was a puppet
    if (this.fighting && this.hp <= 0) this.beginDeath();
    if (this.st === "dormant") {
      this.y = this.ground(this.x, this.z);
      this.place();
      this.pose(dt, "none", 0);
      return;
    }
    if (this.st === "dead") {
      this.place();
      this.poseKneel(dt, 1);
      return;
    }
    this.think(dt);
    for (const add of this.adds) add.update(dt);
  }

  // ------------------------------------------------------------ helpers

  private ground(x: number, z: number) {
    const g = this.env.groundAt(x, z);
    return Number.isFinite(g) ? g : 0;
  }

  /** Swap the code-built body for a modelled one once it has loaded; the rig stays as the fallback. */
  wear(url: string, anim: string, height: number, tint: number, dress?: (a: ModelActor) => void) {
    Promise.all([loadModel(url), loadModel(anim)]).then(([tpl, clips]) => {
      if (this.disposed) return;
      const g = this.rig.group;
      for (const c of g.children) c.visible = false;
      const a = new ModelActor(tpl, height / 1.72, 0.62, tint, clips).emptyHands();
      dress?.(a);
      if (lowTier()) {
        mergeSkinnedParts(a);
        cullOutOfView(a, height / 1.72); // his glade is in sight of the village: draw him only when he is
      }
      if (a.handR) {
        this.holder.scale.multiplyScalar(1.72 / height);
        a.handR.add(this.holder);
        a.ownGeometry(this.holder);
      }
      g.add(a.root);
      this.actor = a;
    }, () => {});
  }

  private poseModel(a: ModelActor, dt: number, action: HumanAction, at: number, over: Over) {
    const k = Math.min(1, Math.max(0, at));
    const pick = (...n: string[]) => n.find((x) => a.has(x)) ?? "Idle";
    if (over === "roar") return a.pose(pick("Spellcast_Raise", "Spellcast_Shoot"), dt, 0.5 + Math.sin(this.env.time * 3) * 0.2, 1, 10);
    switch (action) {
      case "light1":
      case "light2": return a.pose(pick("2H_Melee_Attack_Chop", "1H_Melee_Attack_Slice_Diagonal"), dt, 0.12 + k * 0.6, 1, 26);
      case "light3":
      case "thrust": return a.pose(pick("2H_Melee_Attack_Chop", "1H_Melee_Attack_Stab"), dt, 0.1 + k * 0.65, 1, 26);
      case "charge":
      case "windup": return a.pose(pick("2H_Melee_Attack_Chop"), dt, k * 0.3, 1, 14);
      case "heavy": return a.pose(pick("2H_Melee_Attack_Chop"), dt, 0.1 + k * 0.7, 1, 26);
      case "hurt": return a.pose(pick("Hit_A"), dt, k * 0.8, 1, 24);
      case "dodge": return a.pose(pick("Dodge_Forward", "Running_A"), dt, a.has("Dodge_Forward") ? k * 0.9 : undefined, 1, 26);
    }
    if (this.mv > 2.2) return a.pose(pick("Running_A"), dt, undefined, this.mv / 3.6);
    if (this.mv > 0.2) return a.pose(pick("Walking_A"), dt, undefined, Math.max(0.5, this.mv / 1.5));
    a.pose(this.fighting && this.st !== "dormant" ? pick("Idle_Combat", "Idle") : "Idle", dt, undefined, 1, 6);
  }

  private place(dt = 0) {
    const g = this.rig.group;
    g.position.set(this.x, this.y, this.z);
    g.rotation.y = this.yaw;
    const lean = this.flinch.step(dt, this.st === "stagger");
    if (lean) {
      g.rotation.order = "YXZ";
      g.rotation.x = lean.pitch;
      g.rotation.z = lean.roll;
    }
  }

  private go(st: St, dur: number) {
    const prev = this.st;
    this.st = st;
    this.t = dur;
    this.dur = Math.max(0.001, dur);
    this.hitDone = false;
    this.hitSet.clear();
    this.enter(st, prev);
  }

  /** What every client does when the state changes: telegraphs, sounds, dust. */
  private enter(st: St, prev: St) {
    const env = this.env;
    if (LEAPS.includes(prev) && !LEAPS.includes(st)) this.toll.hide();
    if (prev === "chargetell" && st !== "charge" || prev === "charge" && st !== prev) {
      this.lane.hide();
      this.runs.x = NaN;
    }
    if (st === "leaptell") this.opening = prev === "intro";
    else if (st !== "leap" && st !== "slam" && st !== "recover") this.opening = false;
    this.winded = st === "recover" && (prev === "charge" || prev === "slam" && this.opening);
    if (prev === "tell" && st !== prev) this.arc.hide();
    switch (st) {
      case "intro":
        this.stroke(247);
        break;
      case "swing":
        this.sfx.swing(this.comboI >= 2);
        break;
      case "chargetell":
        this.sfx.charge();
        break;
      case "charge":
        this.sfx.swing(true);
        break;
      case "recover":
        if (!this.winded) break;
        // down on his knees: his charge is spent, or the slam he opened with
        env.dust.burst(14, this.x + Math.sin(this.yaw) * 1.1, this.y + 0.2, this.z + Math.cos(this.yaw) * 1.1, 3.5, 0x4a4438, 0.7, 0.32, { up: 1 });
        this.sfx.thud();
        if (this.toldWinded++ < 2) env.floater("Winded!", this.x, this.y + 1.1, this.z, "info");
        break;
      case "leaptell":
        this.sfx.charge();
        this.stroke(294);
        if (this.told++ < 2) env.floater("The bell! Out of the ring!", this.tx, this.y + 2, this.tz, "info");
        break;
      case "slam":
        this.toll.land();
        this.stroke(196);
        env.flashes.ring(this.x, this.y + 0.1, this.z, TOLL.r, 0xffa04a, 0.5);
        env.dust.burst(26, this.x, this.y + 0.3, this.z, 6, 0x4a4438, 0.9, 0.35, { up: 1.5 });
        this.sfx.thud();
        if (this.heard) env.shake(0.5);
        break;
      case "stagger":
        this.sfx.parry();
        break;
      case "enrage":
        this.sfx.growl();
        env.floater("The forest rages!", this.x, this.y + 2.6, this.z, "info");
        break;
      case "dying":
        this.deadT = 0;
        this.sfx.death();
        break;
    }
  }

  /** Players he can hurt: in the Giant Forest and standing. */
  private foes() {
    return this.env.players().filter((q) => q.zone === this.def.zone && !q.dead);
  }
  private inRing(q: PlayerState) {
    return Math.hypot(q.x - this.cx, q.z - this.cz) < this.def.r + 1.5;
  }

  /** The nearest player among those who struck him lately (else the nearest), re-picked every ~5 s. */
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
    let any = false;
    for (const q of this.foes()) {
      if (this.hitSet.has(q) || !test(q)) continue;
      this.hitSet.add(q);
      this.env.hurt(q, Math.round(dmg * this.tide.dmgMult((this.env.party?.(this.def.id) ?? 1) >= 2)), this.x, this.z, { ...o, src: this.def.id });
      any = true;
    }
    return any;
  }

  private inCone(q: PlayerState, r: number, half: number) {
    const dx = q.x - this.x;
    const dz = q.z - this.z;
    if (Math.hypot(dx, dz) > r) return false;
    return Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) < half;
  }

  private faceTo(x: number, z: number, rate: number, dt: number) {
    const d = wrap(Math.atan2(x - this.x, z - this.z) - this.yaw);
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }

  private get pace() {
    return this.phaseN === 1 ? 1 : this.phaseN === 2 ? 1.2 : 1.32;
  }

  private recover(t: number) {
    this.cd = (t + (this.phaseN === 1 ? 0.55 : this.phaseN === 2 ? 0.35 : 0.22) + rng() * 0.35) * (this.tide.tune()?.pace ?? 1);
    this.go("stalk", 0);
  }

  private beginDeath() {
    if (this.st === "dying" || this.st === "dead") return;
    this.toll.hide();
    this.lane.hide();
    this.arc.hide();
    this.clearAdds();
    this.kx = this.kz = 0;
    this.mv = 0;
    this.go("dying", 3.5);
  }

  private startBlow(first: boolean) {
    this.go("tell", first ? 0.8 : 0.65);
  }

  // ------------------------------------------------------------ the fight (runs where the world runs)

  private think(dt: number) {
    const env = this.env;
    this.t -= dt;
    const k = 1 - Math.max(0, this.t) / this.dur;
    const p = this.choose(dt);
    this.mv = 0;
    let strafe = 0;

    // phase change: the forest rages, once
    // never mid-attack: a tell on the ground always plays out, so the dodge or block it asks for still counts
    const free = this.fighting && !COMMITTED.includes(this.st) && !TELLS.includes(this.st) && this.st !== "swing";
    if (free && !this.enraged && this.hp <= this.max * 0.5) {
      this.enraged = true;
      this.phaseN = 2;
      this.go("enrage", 1.5);
      this.summon();
    } else if (free && this.phaseN === 2 && ff("poise") && this.hp <= this.max * 0.2) {
      // the heartwood splits, once: shorter pauses, four-hit combos, more leaps and charges
      this.phaseN = 3;
      this.env.floater("The heartwood splits!", this.x, this.y + 2.8, this.z, "crit");
      this.go("enrage", 1.2);
    }

    const d = p ? Math.hypot(p.x - this.x, p.z - this.z) : 99;
    switch (this.st) {
      case "intro":
        if (p) this.faceTo(p.x, p.z, 1.5, dt);
        if (this.t > 0) break;
        if (!p) { this.recover(0.2); break; }
        // his first move is always the same, and slow: the bell, a ring on the ground, and time to walk out of it
        this.tx = p.x;
        this.tz = p.z;
        this.clampTarget();
        this.sx = this.x;
        this.sz = this.z;
        this.go("leaptell", OPENS.tell);
        break;
      case "stalk": {
        if (!p) {
          // nobody in the ring: walk back to his mark and wait
          const hd = Math.hypot(this.cx - this.x, this.cz + 2.5 - this.z);
          if (hd > 0.6) {
            this.faceTo(this.cx, this.cz + 2.5, 3, dt);
            this.mv = 2.2;
          } else this.faceTo(this.cx, this.cz - 10, 2, dt);
          break;
        }
        this.faceTo(p.x, p.z, 4.5 * this.pace, dt);
        this.cd -= dt;
        if (this.cd <= 0) {
          // one roll per decision; nothing fits yet: look again shortly
          const r = rng();
          this.cd = 0.35;
          if (d > 5 && d < 14 && r < 0.45) {
            this.tx = p.x;
            this.tz = p.z;
            this.go("chargetell", RUN.tell);
            break;
          }
          if (this.phaseN >= 2 && this.rootsT <= 0 && d > 3.5 && d < 13 && r >= 0.45 && r < 0.8) {
            this.tx = p.x;
            this.tz = p.z;
            this.sx = this.x;
            this.sz = this.z;
            this.go("leaptell", LEAP.tell);
            break;
          }
          if (d < 3.4) {
            this.comboI = 0;
            this.comboN = this.phaseN === 3 ? 4 : this.phaseN === 2 ? 3 : 2;
            this.startBlow(true);
            break;
          }
        }
        if (d > 13) this.mv = (this.phaseN === 1 ? 2.4 : 3.2) * 1.15;
        else if (d > 5) strafe = 1.2; // hold the range and circle: the charge and the leap decide from here
        else if (d > 2.6) this.mv = this.phaseN === 1 ? 2.4 : 3.2;
        else strafe = 1.2;
        if (rng() < dt * 0.4) this.side = -this.side;
        break;
      }
      case "tell": {
        if (p && k < BLOW.turn) this.faceTo(p.x, p.z, 5 * this.pace, dt);
        if (p && d > 2.4 && k < 0.6) this.mv = 2.2;
        if (this.t <= 0) {
          this.go("swing", BLOW.swing);
          this.kx += Math.sin(this.yaw) * BLOW.push;
          this.kz += Math.cos(this.yaw) * BLOW.push;
        }
        break;
      }
      case "swing": {
        const last = this.comboI >= this.comboN - 1;
        const reach = last ? BLOW.last : BLOW.first;
        if (k < BLOW.live)
          this.strike((q) => this.inCone(q, reach.r, reach.half), (this.comboI === 2 ? 22 : this.comboI === 1 ? 18 : 16) + (Math.min(this.phaseN, 2) - 1) * 2, { knock: last ? 2.8 : 1.6, parryable: true, source: { stagger: (s) => this.parry(s) } });
        if (k > 0.4 && !this.hitDone) {
          this.hitDone = true;
          env.flashes.arc(this.x + Math.sin(this.yaw) * 0.6, this.y + 1.15, this.z + Math.cos(this.yaw) * 0.6, this.yaw, 2.6, last, 0x8aa040, this.comboI === 1);
        }
        if (this.t <= 0) {
          this.comboI++;
          if (this.comboI < this.comboN) this.startBlow(false);
          else if (this.phaseN >= 2 && rng() < (this.phaseN === 3 ? 0.5 : 0.35) && p && d > 4) {
            this.tx = p.x;
            this.tz = p.z;
            this.go("chargetell", RUN.tell);
          } else this.go("recover", this.phaseN === 3 ? 0.25 : this.phaseN === 2 ? 0.35 : 0.6);
        }
        break;
      }
      case "chargetell":
        if (p && this.t > RUN.lock) {
          this.faceTo(p.x, p.z, 4, dt);
          this.tx = p.x;
          this.tz = p.z;
        }
        if (this.t <= 0) {
          this.sx = this.x;
          this.sz = this.z;
          this.go("charge", RUN.time);
        }
        break;
      case "charge": {
        const sp = RUN.long / RUN.time;
        const nx = this.x + Math.sin(this.yaw) * sp * dt;
        const nz = this.z + Math.cos(this.yaw) * sp * dt;
        const s = env.col.resolve(nx, nz, 0.7);
        const bumped = Math.abs(s.x - nx) + Math.abs(s.z - nz) > 0.05;
        this.x = s.x;
        this.z = s.z;
        if (rng() < 0.6) env.dust.emit({ x: this.x, y: this.y + 0.15, z: this.z, vx: rng() - 0.5, vy: 0.8, vz: rng() - 0.5, life: 0.5, size: 0.35, color: 0x4a4438, a: 0.5, grav: 1 });
        this.strike((q) => Math.hypot(q.x - this.x, q.z - this.z) < RUN.wide, 22 + (Math.min(this.phaseN, 2) - 1) * 2, { knock: 3 });
        // run out, he is winded long enough to run back to him and strike; stopped by a stone, only as much of that as he had run
        if (this.t <= 0) this.go("recover", WINDED.most);
        else if (bumped) this.go("recover", WINDED.least + (WINDED.most - WINDED.least) * Math.min(1, Math.hypot(this.x - this.sx, this.z - this.sz) / RUN.long));
        break;
      }
      case "leaptell":
        this.faceTo(this.tx, this.tz, 6, dt);
        if (p && this.t > (this.opening ? OPENS.lock : LEAP.lock)) {
          this.tx += (p.x - this.tx) * Math.min(1, dt * 4);
          this.tz += (p.z - this.tz) * Math.min(1, dt * 4);
        }
        this.clampTarget();
        if (this.t <= 0) {
          this.sx = this.x;
          this.sz = this.z;
          this.kx = this.kz = 0;
          this.go("leap", LEAP.air);
          this.sfx.swing(true);
        }
        break;
      case "leap": {
        this.x = this.sx + (this.tx - this.sx) * k;
        this.z = this.sz + (this.tz - this.sz) * k;
        this.faceTo(this.tx, this.tz, 8, dt);
        if (this.t <= 0) {
          this.x = this.tx;
          this.z = this.tz;
          this.go("slam", 0.3);
          this.strike((q) => Math.hypot(q.x - this.x, q.z - this.z) < TOLL.r, this.opening ? OPENS.dmg : 28, { knock: 3.2 });
        }
        break;
      }
      case "slam":
        if (this.t <= 0) this.go("recover", this.opening ? OPENS.down : 0.9);
        break;
      case "recover":
        if (p && k > 0.4) this.faceTo(p.x, p.z, 3, dt);
        if (this.t <= 0) this.recover(0);
        break;
      case "enrage":
        if (p) this.faceTo(p.x, p.z, 1.5, dt);
        if (this.t <= 0) this.recover(0.1);
        break;
      case "stagger":
      case "hurt":
        if (this.t <= 0) this.recover(0.2);
        break;
      case "dying":
        this.deadT += dt;
        if (this.t <= 0) {
          this.st = "dead";
          env.dust.burst(30, this.x, this.y + 0.3, this.z, 3, 0x4a4438, 1.2, 0.3, { up: 1 });
        }
        break;
    }

    // motion
    if (this.mv > 0 || strafe) {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const vx = fx * this.mv + fz * strafe * this.side;
      const vz = fz * this.mv - fx * strafe * this.side;
      const s = env.col.resolve(this.x + vx * dt, this.z + vz * dt, 0.7);
      this.x = s.x;
      this.z = s.z;
      if (strafe) this.mv = Math.max(this.mv, strafe);
    }
    if ((this.kx || this.kz) && this.st !== "leap") {
      const s = env.col.resolve(this.x + this.kx * dt, this.z + this.kz * dt, 0.7);
      this.x = s.x;
      this.z = s.z;
      const decay = BLOW.drag;
      this.kx *= Math.exp(-dt * decay);
      this.kz *= Math.exp(-dt * decay);
      if (Math.abs(this.kx) + Math.abs(this.kz) < 0.05) this.kx = this.kz = 0;
    }
    // the ring holds him
    const dx = this.x - this.cx;
    const dz = this.z - this.cz;
    const dd = Math.hypot(dx, dz);
    const lim = this.def.r - 1.2;
    if (dd > lim) {
      this.x = this.cx + (dx / dd) * lim;
      this.z = this.cz + (dz / dd) * lim;
    }
    if (!Number.isFinite(this.x) || !Number.isFinite(this.z)) {
      this.x = this.cx;
      this.z = this.cz;
    }
    const g = this.ground(this.x, this.z);
    this.y = this.st === "leap" ? g + Math.sin(k * Math.PI) * 3.2 : g;
    this.present(dt);
  }

  private clampTarget() {
    const dx = this.tx - this.cx;
    const dz = this.tz - this.cz;
    const dd = Math.hypot(dx, dz);
    const lim = this.def.r - 1.6;
    if (dd > lim) {
      this.tx = this.cx + (dx / dd) * lim;
      this.tz = this.cz + (dz / dd) * lim;
    }
  }

  // ------------------------------------------------------------ puppets

  private puppetUpdate(dt: number) {
    if (this.st === "dormant") {
      this.y = this.ground(this.x, this.z);
      this.place();
      this.pose(dt, "none", 0);
      return;
    }
    if (this.st === "dead") {
      this.place();
      this.poseKneel(dt, 1);
      return;
    }
    this.t -= dt;
    if (this.net) {
      const k = Math.min(1, dt * (this.st === "charge" || this.st === "leap" ? 16 : 9));
      this.x += (this.net.x - this.x) * k;
      this.z += (this.net.z - this.z) * k;
      this.y += (this.net.y - this.y) * k;
      this.yaw += wrap(this.net.yaw - this.yaw) * Math.min(1, dt * 10);
    }
    if (this.st === "dying") {
      this.deadT += dt;
      if (this.t <= 0 && this.deadT > 3.4) this.st = "dead";
    }
    this.present(dt);
  }

  // ------------------------------------------------------------ what everyone sees

  /** His waking, for every client off the same clock: a stroke as he pulls, and the roots torn off him. */
  private wakes(k: number) {
    const env = this.env, was = this.woke;
    this.woke = k;
    if (was > k || was >= WAKES.free || k < WAKES.free) return;
    env.dust.burst(26, this.x, this.y + 0.4, this.z, 5, 0x4a4438, 0.9, 0.35, { up: 1.6 });
    env.sparks.burst(30, this.x, this.y + 1.2, this.z, 5, 0xffa04a, 0.8, 0.16, { up: 2, grav: 5 });
    this.sfx.growl();
    this.sfx.thud();
    this.stroke(196);
    if (this.heard) env.shake(0.35);
  }

  /** Telegraphs, particles and the pose for the current state (runner and puppets alike). */
  private present(dt: number) {
    const env = this.env;
    const k = 1 - Math.max(0, this.t) / this.dur;
    const blow: HumanAction = this.comboI === 0 ? "light1" : this.comboI === 1 ? "light2" : "light3";
    const split = blow === "light3" ? 0.35 : 0.3;
    let action: HumanAction = "none";
    let at = 0;
    let over: Over = null;
    // the coach teaches "red on the ground is a blow coming"; moss green vanished into the grass here
    switch (this.st) {
      case "intro":
        over = k < WAKES.free ? "low" : k < WAKES.roar ? "roar" : null;
        this.wakes(k);
        break;
      case "stalk":
        break;
      case "recover":
        if (!this.winded) break;
        // on his knees with the bell on the ground, heaving for breath: half his height, so it is plain on a phone and from behind
        this.place(dt);
        if (this.actor) this.actor.pose("Death_A", dt, 0.4 + 0.012 * Math.sin(env.time * 9), 1, 16);
        else this.poseKneel(dt, 1);
        return;
      case "tell":
        action = blow;
        at = split * ease(k);
        this.arc.show(this.x, this.z, this.yaw, (x, z) => this.ground(x, z), k, this.comboI === this.comboN - 1, env.time);
        break;
      case "swing":
        action = blow;
        at = split + (1 - split) * k;
        break;
      case "chargetell":
        action = "thrust";
        at = 0.35 * ease(k);
        this.lane.show(this.x, this.z, this.yaw, (x, z) => this.ground(x, z), Math.max(0, this.t), env.time);
        this.runs = { x: this.x, z: this.z, yaw: this.yaw };
        break;
      case "charge":
        // it stays where it lies until he has run it
        if (this.runs.x === this.runs.x) this.lane.show(this.runs.x, this.runs.z, this.runs.yaw, (x, z) => this.ground(x, z), 0, env.time);
        action = "thrust";
        at = 0.35 + 0.65 * Math.min(1, k * 1.5);
        break;
      case "leaptell": {
        action = "charge";
        at = k * 0.5;
        this.toll.show(this.tx, this.tz, (x, z) => this.ground(x, z), this.tolls(false), env.time);
        break;
      }
      case "leap": {
        action = "heavy";
        at = 0.2 * k;
        this.toll.show(this.tx, this.tz, (x, z) => this.ground(x, z), this.tolls(true), env.time);
        break;
      }
      case "slam":
        action = "heavy";
        at = 0.2 + 0.8 * Math.min(1, k * 2);
        break;
      case "enrage":
        over = "roar";
        if (rng() < dt * 14) {
          const hx = this.x + Math.sin(this.yaw) * 0.3 + Math.cos(this.yaw) * 0.2;
          const hz = this.z + Math.cos(this.yaw) * 0.3 - Math.sin(this.yaw) * 0.2;
          env.sparks.emit({ x: hx + (rng() - 0.5) * 0.3, y: this.y + 2.3 + rng() * 0.3, z: hz + (rng() - 0.5) * 0.3, vy: 0.6, life: 0.9, size: 0.16, color: 0x8aa040, grav: -0.4 });
        }
        break;
      case "stagger":
      case "hurt":
        action = "hurt";
        at = 0.5 + Math.sin(env.time * 5) * 0.25;
        break;
      case "dying":
        this.place();
        this.poseKneel(dt, Math.min(1, k * 1.6));
        return;
    }
    this.gait += this.mv * dt * 3.2;
    this.place(dt);
    this.pose(dt, action, at, over);
  }

  private pose(dt: number, action: HumanAction, at: number, over: Over = null) {
    const env = this.env;
    const p = this.poser;
    const fighting = this.fighting && this.st !== "intro";
    if (this.actor) {
      const hold = this.st === "dormant" || (this.st === "intro" && over === "low") ? 1.15 : 0;
      this.holder.rotation.x += (hold - this.holder.rotation.x) * Math.min(1, dt * 6);
      return this.poseModel(this.actor, dt, action, at, over);
    }
    poseHuman(p, { t: env.time, move: this.mv / 2.6, phase: this.gait, action, at, block: false, armed: true }, dt);
    // the maul: point down before the fight, level in it
    const hold = this.st === "dormant" || (this.st === "intro" && over === "low") ? 1.15 : 0;
    this.holder.rotation.x += (hold - this.holder.rotation.x) * Math.min(1, dt * 6);
    if (!fighting && this.st !== "intro" && this.st !== "dormant") return;
    p.begin(dt, 18);
    switch (over) {
      case "low":
        p.set("armR", -0.15, 0, -0.12).set("foreR", -0.25);
        p.set("head", 0.12, 0, 0);
        break;
      case "roar":
        // both arms thrown up, head back: the forest answers
        p.set("armR", -2.7, 0, -0.3).set("foreR", -0.4);
        p.set("armL", -2.7, 0, 0.3).set("foreL", -0.4);
        p.set("head", -0.25, 0, 0).set("chest", -0.12, 0, 0);
        break;
      default:
        if (this.st === "stalk" && this.mv < 0.3) {
          // a warden's ready stance: maul grounded, weight forward
          p.set("armR", -0.5, 0.2, -0.2).set("foreR", -0.6);
        }
        if (this.phaseN >= 2 && this.st === "stalk") p.set("chest", 0.12, 0, 0);
    }
  }

  /** One knee down, maul planted, head bowed. `k` 0..1 how far down. */
  private poseKneel(dt: number, k: number) {
    if (this.actor) return void this.actor.pose("Death_A", dt, Math.min(1, k) * 0.95, 1, 10);
    const p = this.poser.begin(dt, 5);
    const e = ease(Math.min(1, k));
    p.set("root", 0, 0, 0).offset("root", 0, 0, 0);
    p.set("hips", 0.05 * e, 0, 0).offset("hips", 0, -0.47 * e, 0);
    p.set("spine", 0.18 * e, 0, 0);
    p.set("chest", 0.22 * e, 0, 0);
    p.set("neck", 0.3 * e, 0, 0);
    p.set("head", 0.45 * e, 0, 0);
    p.set("thighL", -1.5 * e, 0, 0.05).set("shinL", 1.5 * e).set("footL", 0);
    p.set("thighR", 0.15 * e, 0, -0.05).set("shinR", 1.45 * e).set("footR", 0.6 * e);
    p.set("armR", -1.0 * e, 0, -0.1).set("foreR", -0.45 * e);
    p.set("armL", -0.7 * e, 0, 0.25).set("foreL", -0.7 * e);
    this.holder.rotation.x += (Math.PI * e - this.holder.rotation.x) * Math.min(1, dt * 5);
  }
}

/** The way on: seconds for the light to run out to the sign, and until it is said; metres within which it is drawn, and the sign is read. */
export const LEAD = { runs: 3.5, words: 1.5, seen: 42, near: 4.5 } as const;

/** Seconds after his fall until his bell is over the road. */
export const BELL = { after: 3.2 } as const;

/** From where he lies to the miners' sign: along the shrine path and out under the door, then over to its foot. */
export function wayOut(x: number, z: number) {
  const out = WAKE_S - 5.5;
  let from = out, best = Infinity;
  for (let s = out; s < WAKE_S + 12; s += 0.25) {
    const p = toShrine(s), d = Math.hypot(p.x - x, p.z - z);
    if (d < best) [best, from] = [d, s];
  }
  const via = [{ x, z }];
  for (let s = from; s > out; s -= 1.5) via.push(toShrine(s));
  via.push(toShrine(out), { x: TRAIL.x, z: TRAIL.z });
  // evenly along it, with the corners eased
  const curve = new THREE.CatmullRomCurve3(via.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, "centripetal");
  const long = curve.getLength(), n = Math.ceil(long / 0.75);
  return { long, pts: Array.from({ length: n + 1 }, (_, i) => curve.getPointAt(i / n)) };
}

const onwardVert = /* glsl */ `
  attribute float aDim; // how far it has gone out
  varying float vDim;
  attribute vec3 aWay; // metres along and across; and 0 on the ground, 1 the glow at the lamp, 2 the light that stands over it
  varying vec3 vWay;
  varying vec2 vP;
  void main() {
    vWay = aWay;
    vDim = aDim;
    vP = position.xz;
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    float far = clamp(-p.z / 13.0, 1.0, 3.2); // a lamp far off keeps its size to the eye
    if (aWay.z > 0.5) p.x += aWay.y * far * (aWay.z > 1.5 ? 0.5 : 0.9);
    if (aWay.z > 0.5 && aWay.z < 1.5) p.y += aWay.x * far * 0.9;
    gl_Position = projectionMatrix * p;
  }`;
const onwardFrag = /* glsl */ `
  uniform float uAt, uLong, uTime;
  varying float vDim;
  varying vec3 vWay;
  varying vec2 vP;
  float n2(vec2 p) { return sin(p.x * 3.1 + sin(p.y * 2.3)) * sin(p.y * 3.7 + sin(p.x * 1.9)); }
  void main() {
    vec3 amber = vec3(0.95, 0.42, 0.07), gold = vec3(1.0, 0.8, 0.42);
    float lit = smoothstep(0.86, 1.0, uAt), breath = 0.85 + 0.15 * sin(uTime * 1.7);
    if (vWay.z > 1.5) { // motes going up
      float up = vWay.x, side = 1.0 - abs(vWay.y), mote = smoothstep(0.35, 0.8, n2(vec2(vWay.y * 1.7, up * 5.0 - uTime * 0.8)));
      gl_FragColor = vec4(mix(gold, amber, smoothstep(0.0, 0.3, up)), lit * side * side * smoothstep(0.0, 0.16, up) * (1.0 - up) * (0.35 + 0.45 * mote) * breath);
    } else if (vWay.z > 0.5) {
      float r = length(vWay.xy);
      gl_FragColor = vec4(mix(gold, amber, smoothstep(0.0, 0.45, r)), lit * pow(max(0.0, 1.0 - r), 2.0) * 0.6 * breath);
    } else {
      float s = vWay.x, x = abs(vWay.y), brush = n2(vP * 2.4) * 0.5 + n2(vP * 6.5 + 2.0) * 0.3;
      // dabs of light laid like arrowheads, each pointing on; a brighter one runs along them to the sign
      float f = fract((s + x * 0.75) / 1.7), dab = smoothstep(0.02, 0.14, f + brush * 0.05) * smoothstep(0.62, 0.4, f + brush * 0.12);
      float edge = smoothstep(0.98, 0.72, x + brush * 0.12), run = exp(-pow((mod(uTime * 6.0, uLong + 8.0) - s) * 0.42, 2.0));
      float a = dab * edge * (0.5 + 0.45 * run) + exp(-x * x * 5.0) * (0.16 + 0.3 * run);
      a *= smoothstep(0.0, 1.2, uAt * (uLong + 1.2) - s) * smoothstep(0.4, 2.0, s) * smoothstep(0.0, 0.8, uLong - s);
      gl_FragColor = vec4(mix(amber, gold, clamp(run + brush * 0.25, 0.0, 1.0)), a);
    }
    gl_FragColor.a *= 1.0 - vDim;
    if (gl_FragColor.a < 0.015) discard;
    #include <colorspace_fragment>
  }`;
const onwardMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uAt: { value: 0 }, uLong: { value: 1 }, uTime: { value: 0 } }, vertexShader: onwardVert, fragmentShader: onwardFrag,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4,
});

/** Lamplight along the way on, and over the sign at the end of it: one small mesh. (Amber: red on the ground is only ever a blow.) */
class Onward {
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private from = { x: NaN, z: NaN };
  constructor(parent: THREE.Object3D) {
    this.mesh = tag(new THREE.Mesh(new THREE.BufferGeometry(), onwardMaterial()), "fx");
    this.mesh.name = "bram-onward";
    this.mesh.renderOrder = 4;
    this.mesh.visible = this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  get laid() { return this.from.x === this.from.x; }
  /** `at`: 0..1 how far the light has run. */
  show(x: number, z: number, ground: (x: number, z: number) => number, at: number, near: boolean, time: number) {
    if (!this.laid || Math.hypot(x - this.from.x, z - this.from.z) > 0.5) this.lay(x, z, ground);
    this.mesh.visible = near;
    const u = this.mesh.material.uniforms;
    u.uAt.value = at;
    u.uTime.value = time;
  }
  private lay(x: number, z: number, ground: (x: number, z: number) => number) {
    this.from = { x, z };
    const { long, pts } = wayOut(x, z), pos: number[] = [], way: number[] = [], index: number[] = [];
    const quad = (n: number) => index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      for (const side of [-1, 0, 1]) {
        const px = p.x - ((b.z - a.z) / d) * side * 0.8, pz = p.z + ((b.x - a.x) / d) * side * 0.8;
        pos.push(px, ground(px, pz) + 0.1, pz);
        way.push((i / (pts.length - 1)) * long, side, 0);
      }
      if (i) for (const k of [0, 1]) index.push(i * 3 - 3 + k, i * 3 - 2 + k, i * 3 + k, i * 3 + k, i * 3 - 2 + k, i * 3 + 1 + k);
    });
    const foot = ground(TRAIL.x, TRAIL.z);
    for (const kind of [2, 1]) {
      const n = pos.length / 3;
      for (const up of kind === 2 ? [0, 1] : [-1, 1]) for (const side of [-1, 1]) {
        pos.push(TRAIL.x, foot + (kind === 2 ? 0.6 + up * 5 : 0.85), TRAIL.z);
        way.push(up, side, kind);
      }
      quad(n);
    }
    const g = this.mesh.geometry;
    g.dispose();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aWay", new THREE.Float32BufferAttribute(way, 3));
    g.setAttribute("aDim", new THREE.Float32BufferAttribute(new Float32Array(way.length / 3), 1));
    g.setIndex(index);
    this.mesh.material.uniforms.uLong.value = long;
  }
  hide() {
    this.mesh.visible = false;
    this.from.x = NaN;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** The miners' signs along the road from his glade to the Green Gate: metres to the side of the road, how near counts as passed,
 *  how long the light at the foot of one is, how big it stands, seconds for its light to go out, and how many are drawn ahead of you. */
export const ROAD = { off: 2.5, passed: 7, long: 5.5, size: 1.15, out: 1.2, ahead: 3 } as const;
const SIGN = "/models/shared_shift_sign_a.glb"; // the trail sign by his door, and by the lamps in the mine

/** Where they stand: on the road south to Hearthfen, over the green, and east to the gate; none on a bridge. */
export const roadStops = (() => {
  const from = PATH_MAIN.findIndex(([, z]) => z >= 3), to = PATH_MAIN.findIndex(([, z]) => z >= 106);
  const path = [...PATH_MAIN.slice(from, to + 1).reverse(), ...PATH_EAST.filter(([x]) => x < GATE.x)];
  const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal"), pts = curve.getSpacedPoints(480);
  return [[5, 101], [-3, 86], [-6, 71], [1, 56], [2.5, 36], [0.2, 20], [4.5, 2.5], [21, 1], [38, 0], [55, 1], [67, 0], [94, 0]].map(([x, z]) => {
    let i = 1;
    pts.forEach((p, k) => { if (k && k < 480 && Math.hypot(p.x - x, p.z - z) < Math.hypot(pts[i].x - x, pts[i].z - z)) i = k; });
    const a = pts[i - 1], b = pts[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: pts[i].x, z: pts[i].z, tx: (b.x - a.x) / d, tz: (b.z - a.z) / d };
  });
})();

/** How far this character has followed them: kept on this device beside the lift's own book and never in the save. */
class RoadBook {
  private who = "";
  at: "" | "led" | "there" = "";
  /** Whose it is, by the lift's book (systems/shift-lift.ts); true if that has just changed. */
  bind() {
    const who = LIFT["who"];
    if (who === this.who) return false;
    this.who = who;
    let raw: string | null = null;
    try { raw = who ? localStorage.getItem(this.key) : null; } catch { /* storage is optional */ }
    this.at = raw === "led" || raw === "there" ? raw : "";
    return true;
  }
  reach(to: "led" | "there") {
    if (this.at === to || this.at === "there") return;
    this.at = to;
    try { if (this.who) localStorage.setItem(this.key, to); } catch { /* it lasts for this visit */ }
  }
  private get key() { return "veyrmarch.bramRoad." + this.who; }
}

/**
 * The mine's own trail sign again, every fifteen or twenty metres from his glade to the Green Gate, each with its lamp lit and a
 * few strokes of light on the road that point on. They are for whoever has stood in the glade with him beaten. The light of one
 * goes out as you pass it; all are lit again at the next visit, until you have reached the gate. Two small draws, near ones only.
 */
class RoadSigns {
  private light: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private posts: THREE.Mesh | null = null;
  private book = new RoadBook();
  private out: number[] = roadStops.map(() => 0);
  private passed = -1;
  private laid = false;
  private gone = false;
  private each = { light: 0, post: 0 };
  private parent: THREE.Object3D;
  private env: BossEnv;
  constructor(parent: THREE.Object3D, env: BossEnv) {
    this.parent = parent;
    this.env = env;
    this.light = tag(new THREE.Mesh(new THREE.BufferGeometry(), onwardMaterial()), "fx");
    this.light.name = "bram-road-light";
    this.light.renderOrder = 4;
    this.light.visible = this.light.frustumCulled = false;
    this.light.material.uniforms.uAt.value = 1;
    this.light.material.uniforms.uLong.value = ROAD.long;
    parent.add(this.light);
  }

  update(dt: number, beaten: boolean) {
    const me = this.env.player, here = me.zone === "over", { flag } = this.env;
    if (this.book.bind()) this.fresh();
    if (here && beaten && !me.dead && Math.hypot(me.x - TRAIL.x, me.z - TRAIL.z) < LEAD.seen) this.book.reach("led");
    // whoever has been down to the mine needs no showing; and nobody is sent to a gate that cannot be opened yet
    if (!this.laid && here && this.book.at === "led" && !LIFT.stage && (flag?.("gate") || flag?.("cookie"))) this.lay();
    let near = 0, best = Infinity;
    roadStops.forEach((p, i) => {
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (d < best) [best, near] = [d, i];
    });
    const shown = this.laid && here && best < 60;
    this.light.visible = shown;
    if (this.posts) this.posts.visible = shown;
    if (!shown) return;
    if (best < ROAD.passed && near > this.passed && !me.dead) {
      this.passed = near;
      if (near === roadStops.length - 1) {
        this.book.reach("there");
        this.env.say?.("The miners' signs end at the Green Gate. Lanternvein lies beyond it, by the quarry.");
      }
    }
    const dim = this.light.geometry.getAttribute("aDim") as THREE.BufferAttribute, n = dim.count / roadStops.length;
    for (let i = 0; i <= this.passed; i++) if (this.out[i] < 1) {
      this.out[i] = Math.min(1, this.out[i] + dt / ROAD.out);
      for (let k = 0; k < n; k++) dim.setX(i * n + k, this.out[i]);
      dim.needsUpdate = true;
    }
    const first = Math.max(0, near - 1), last = Math.min(roadStops.length, near + 1 + ROAD.ahead);
    this.light.geometry.setDrawRange(first * this.each.light, (last - first) * this.each.light);
    this.posts?.geometry.setDrawRange(first * this.each.post, (last - first) * this.each.post);
    this.light.material.uniforms.uTime.value = this.env.time;
  }

  /** All lit again. */
  private fresh() {
    this.passed = -1;
    this.out.fill(0);
    this.laid = false;
    this.posts?.removeFromParent();
    this.posts?.geometry.dispose();
    this.posts = null;
  }

  private lay() {
    this.laid = true;
    const ground = (x: number, z: number) => { const y = this.env.groundAt(x, z); return Number.isFinite(y) ? y : 0; };
    const pos: number[] = [], way: number[] = [], index: number[] = [], spots: THREE.Matrix4[] = [];
    for (const p of roadStops) {
      // beside the road, on the first side and stretch of it with room to stand
      let at = { x: p.x, z: p.z };
      search: for (const on of [0, 1.5, -1.5, 3, -3]) for (const side of [1, -1]) for (const off of [ROAD.off, ROAD.off + 0.8]) {
        at = { x: p.x + p.tx * on - p.tz * side * off, z: p.z + p.tz * on + p.tx * side * off };
        if (!this.env.col.hit(at.x, at.z, 0.9) && !this.env.blocked(at.x, at.z)) break search;
      }
      const foot = ground(at.x, at.z), yaw = Math.atan2(-p.tx, -p.tz); // read by whoever comes along it
      spots.push(new THREE.Matrix4().compose(new THREE.Vector3(at.x, foot, at.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3().setScalar(ROAD.size)));
      const strips = 6, base = pos.length / 3;
      for (let i = 0; i <= strips; i++) for (const side of [-1, 0, 1]) {
        const s = (i / strips) * ROAD.long, x = p.x + p.tx * (s - ROAD.long / 2) - p.tz * side * 0.8, z = p.z + p.tz * (s - ROAD.long / 2) + p.tx * side * 0.8;
        pos.push(x, ground(x, z) + 0.1, z);
        way.push(s, side, 0);
        if (i && side < 1) { const k = base + i * 3 + side + 1; index.push(k - 3, k - 2, k, k, k - 2, k + 1); }
      }
      const lamp = new THREE.Vector3(0, 1.82, 0.2).applyMatrix4(spots[spots.length - 1]);
      for (const kind of [2, 1]) {
        const n = pos.length / 3;
        for (const up of kind === 2 ? [0, 1] : [-1, 1]) for (const side of [-1, 1]) {
          pos.push(lamp.x, lamp.y + (kind === 2 ? up * 3.5 : 0), lamp.z);
          way.push(up, side, kind);
        }
        index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
      }
    }
    const g = this.light.geometry;
    g.dispose();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aWay", new THREE.Float32BufferAttribute(way, 3));
    g.setAttribute("aDim", new THREE.Float32BufferAttribute(new Float32Array(way.length / 3), 1));
    g.setIndex(index);
    this.each.light = index.length / roadStops.length;
    loadModel(SIGN).then((t) => {
      if (this.gone || !this.laid || this.posts) return;
      const parts: THREE.BufferGeometry[] = [];
      let mat: THREE.Material | null = null;
      t.scene.updateMatrixWorld(true);
      for (const at of spots) t.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        mat ??= m.material as THREE.Material;
        parts.push(m.geometry.clone().applyMatrix4(m.matrixWorld).applyMatrix4(at));
      });
      const all = mergeGeometries(parts);
      for (const q of parts) q.dispose();
      if (!all || !mat) return;
      this.each.post = (all.index?.count ?? all.getAttribute("position").count) / roadStops.length;
      this.posts = tag(new THREE.Mesh(all, mat), "prop");
      this.posts.name = "bram-road-signs";
      this.posts.castShadow = !lowTier();
      this.posts.receiveShadow = true;
      this.posts.frustumCulled = this.posts.visible = false;
      this.parent.add(this.posts);
    }).catch((err) => console.warn("bram: the road's signs failed to load", err));
  }

  dispose() {
    this.gone = true;
    this.fresh();
    this.light.removeFromParent();
    this.light.geometry.dispose();
    this.light.material.dispose();
  }
}

/** Seconds on his knees after a charge: stopped by a stone as he sets off, and after the whole run. */
export const WINDED = { least: 0.7, most: 1.7 } as const;

type Over = null | "low" | "roar";

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (x: number) => x * x * (3 - 2 * x);

const BRAM_TALL = 2.1;

export function createBram(env: BossEnv, parent: THREE.Object3D): Boss {
  const b = new Bram(env, parent);
  // the warden in moss and bark; the code-built body stays as the fallback
  b.wear(ADV.barbarian, ADV_ANIMS, BRAM_TALL, 0x6a7a52);
  return b;
}
