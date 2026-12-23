import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { rng } from "../../engine/rng.ts";
import { ModelActor, loadMeshyPlayer, type ModelTemplate } from "../../engine/models.ts";
import { retargetClip } from "../../engine/retarget.ts";
import type { DisposeLater } from "../../engine/dispose.ts";
import type { Decal } from "../../engine/fx.ts";
import { Poser, buildHuman, characterMaterial, poseHuman, type HumanAction, type HumanLook, type Rig } from "../../engine/rig.ts";
import type { BossDef } from "../../data/bosses.ts";
import { ZONES } from "../../data/zones.ts";
import type { Boss, BossEnv } from "../bossapi.ts";
import { SILENT, type HurtOpts, type PlayerState } from "../env.ts";
import { groundActor, loadGobkit } from "../gobkit.ts";
import type { Mob } from "../mobs.ts";
import { weaponModel } from "../weapons.ts";
import { PAN_X, SCALE_Z, SQUARE_HALF, TollScale, type Side } from "./keeper-scale.ts";

/**
 * The Keeper of Tolls (campaign chapter 4): the bricked-up customs yard on the Kingsroad.
 *  1. The scales: he fights with whatever lies in the pan that fell last. The sword (west) is blocked or parried;
 *     the mace (east) is dodged. When the beam falls it crushes that half of the yard: change sides.
 *  2. The pans are loaded, and throw their weights at you. Only his own blow is heavy enough to break one: stand by
 *     the pan that is down and let him strike it. Each one broken leaves him reeling.
 *  3. The final charge: the whole yard, unless somebody stands on the empty passenger square and tips the platform.
 *
 * Colour is the rule: amber can be guarded, red-orange must be left or rolled through, pale blue is safe. The weights use
 * the ring every boss hazard has (green).
 *
 * NOT WIRED YET. `KEEPER` belongs in data/bosses.ts, but that table seeds the realm's vm_bosses, so it lands with an
 * approved migration. The draughts stand in for his own rewards (Counterweight Hammer, public toll seal), which are not
 * items yet; the list must never be empty, or no world can be entered (Game.ts reads every boss's first reward).
 * See scripts/keeper-wiring.patch.
 */
export const KEEPER: BossDef = {
  id: "keeper_tolls", name: "The Keeper of Tolls", title: "One crossing, two receipts. He has kept both.", zone: "kingdom", x: -113, z: 16, r: 12, reach: 31,
  hp: 690, scale: 0.6, xp: 850, crowns: 185, rewards: [["cons_greater_draught", 2]], flag: "keeper_tolls", music: "boss_boe",
};

type St =
  | "dormant" | "intro" | "stalk" | "tell" | "swing" | "thrusttell" | "thrust" | "maultell" | "maul"
  | "weigh" | "fall" | "levy" | "levied" | "recover" | "turn" | "stagger" | "hurt" | "dying" | "dead";

/** Network order of Keeper.st. */
const STATES: St[] = [
  "dormant", "intro", "stalk", "tell", "swing", "thrusttell", "thrust", "maultell", "maul",
  "weigh", "fall", "levy", "levied", "recover", "turn", "stagger", "hurt", "dying", "dead",
];
/** States that draw a ground decal (the beam and the final charge use the yard itself). */
const TELLS: St[] = ["tell", "thrusttell", "maultell"];
/** States a blow, a parry or a new phase cannot interrupt. */
const COMMITTED: St[] = ["dormant", "intro", "thrust", "maul", "weigh", "fall", "levy", "levied", "turn", "dying", "dead"];

/** Seconds of warning. They never shorten with the phase: only his pauses do. */
export const TELL = { blow: 0.65, next: 0.5, thrust: 0.85, maul: 1.0, weigh: 2.2, levy: 3.8 } as const;
export const SHAPE = {
  cone: { r: 3.2, half: 1.0 },
  thrust: { len: 7.5, w: 1.0, dash: 6 },
  maul: { r: 2.7, reach: 3.4 },
  weight: { r: 2.2, t: 1.6 },
} as const;
const DMG = { blow: [15, 17, 20], thrust: 20, maul: 26, fall: 24, weight: 14, levy: 42 } as const;
const AMBER = 0xe8b04a;
const RED = 0xf0562a;
/** How near his blow must land to a pan to break it. */
const PAN_REACH = 1.2;
/** Where the passenger square can open (from the yard's centre): the road side, clear of the scale. */
export const SQUARES = [[-6.5, -4.5], [6.5, -4.5], [0, -8.5]] as const;

/** The phase his health puts him in. */
export const keeperPhase = (hp: number, max: number) => (hp <= max * 0.33 ? 3 : hp <= max * 0.66 ? 2 : 1);
/** Seconds between the weights the loaded pans throw; none loaded, none thrown. */
export const weightEvery = (loaded: number) => (loaded >= 2 ? 6 : loaded === 1 ? 9 : Infinity);

export type KeeperSnap = {
  s: number; t: number; d: number; x: number; z: number; y: number; yw: number; hp: number; ph: number;
  tx: number; tz: number; mv: number; cb: number; sd: number;
  /** pans: loaded (1 west, 2 east) and broken (4 west, 8 east) */
  pn: number;
  /** which passenger square is open */
  sq: number;
  /** the party size the runner is fighting at */
  pp: number;
};

const LOOK: HumanLook = {
  skin: 0xa08468, hair: 0x5a5148, hairStyle: "long", shirt: 0x4b4437, coat: 0x4a4636, coatLong: true,
  trousers: 0x2c2822, boots: 0x221a14, belt: 0xa9843a, frame: 1.25, height: 2.1, beard: true,
};
const TALL = 2.3;

export class Keeper implements Boss {
  readonly def: BossDef;
  readonly phaseNames = ["", "The scales", "The loaded pans", "The final charge"];
  readonly adds: Mob[] = [];
  readonly cx: number;
  readonly cz: number;
  x: number;
  z: number;
  y = 0;
  yaw = Math.PI;
  hp: number;
  max: number;
  st: St = "dormant";
  phaseN = 1;
  puppet = false;
  /** the pan that is down: he holds what lies in it (-1 sword, 1 mace) */
  side: Side = -1;
  loaded = { [-1]: false, 1: false } as Record<Side, boolean>;
  broken = { [-1]: false, 1: false } as Record<Side, boolean>;
  squareI = 0;
  private t = 0;
  private dur = 1;
  private tx = 0;
  private tz = 0;
  private mv = 0;
  private strafe = 1;
  private gait = 0;
  private flash = 0;
  private cd = 1;
  private comboI = 0;
  private weighIn = 9;
  private levyIn = 0;
  private weightIn = 4;
  private slams = 0;
  private party = 1;
  private beamAt = -1;
  private hitSet = new Set<PlayerState>();
  private lastHit = new Map<PlayerState, number>();
  private target: PlayerState | null = null;
  private retargetT = 0;
  /** how often each lesson has been shown this fight */
  private taught = new Map<string, number>();
  private net: { x: number; z: number; y: number; yaw: number } | null = null;
  private decal: Decal | null = null;
  private rig: Rig;
  private poser: Poser;
  private mat: THREE.MeshLambertMaterial;
  private holder = new THREE.Group();
  private held: Record<Side, THREE.Group>;
  private actor: ModelActor | null = null;
  private yard: TollScale;
  private disposed = false;
  private env: BossEnv;

  constructor(env: BossEnv, parent: THREE.Object3D, def: BossDef = KEEPER) {
    this.env = env;
    this.def = def;
    this.cx = ZONES[def.zone].ox + def.x;
    this.cz = def.z;
    this.x = this.cx;
    this.z = this.cz + 3;
    this.hp = this.max = def.hp;
    this.yard = new TollScale(parent, this.cx, this.cz, def.r);
    this.rig = buildHuman(LOOK);
    this.mat = characterMaterial.clone() as THREE.MeshLambertMaterial;
    this.rig.mesh.material = this.mat;
    this.rig.group.updateMatrixWorld(true);
    const sword = weaponModel("wpn_steel_sword"), mace = weaponModel("wpn_iron_mace");
    sword.scale.setScalar(1.25);
    mace.scale.setScalar(1.6);
    this.held = { [-1]: sword, 1: mace } as Record<Side, THREE.Group>;
    this.holder.add(sword, mace);
    this.rig.sockets.gripR.add(this.holder);
    this.poser = new Poser(this.rig);
    parent.add(this.rig.group);
    this.place();
    this.pose(1, "none", 0);
  }

  // ------------------------------------------------------------ the Boss surface

  private get sfx() {
    return this.heard ? this.env.audio : SILENT;
  }
  get heard() {
    return this.env.heard(this.x, this.z, this.def.zone, 70);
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
    this.env.decals.release(this.decal);
    this.decal = null;
    this.yard.warnHalf(0, 0);
    this.yard.showSquare(null);
    this.lastHit.clear();
    this.hitSet.clear();
    this.taught.clear();
    this.target = null;
    this.net = null;
  }

  reset() {
    this.clearFight();
    this.hp = this.max;
    this.st = "dormant";
    this.phaseN = 1;
    this.party = 1;
    this.side = this.beamAt = -1;
    for (const s of [-1, 1] as Side[]) this.loaded[s] = this.broken[s] = false;
    this.weighIn = 9;
    this.weightIn = 4;
    this.levyIn = 0;
    this.slams = this.comboI = this.mv = 0;
    this.x = this.cx;
    this.z = this.cz + 3;
    this.y = this.ground(this.x, this.z);
    this.yaw = Math.PI;
    this.place();
  }

  setDead() {
    this.clearFight();
    this.st = "dead";
    this.hp = 0;
    this.phaseN = 3;
    for (const s of [-1, 1] as Side[]) {
      this.loaded[s] = false;
      this.broken[s] = true;
    }
    this.x = this.cx;
    this.z = this.cz + 3;
    this.y = this.ground(this.x, this.z);
    this.yaw = Math.PI;
    this.place();
  }

  startIntro() {
    if (this.st !== "dormant") return;
    this.go("intro", 3);
    this.env.speak("You have crossed once already. I have the receipt.");
  }

  canTakeHit() {
    return this.fighting && this.st !== "intro" && this.st !== "turn";
  }

  hitFlags(fromX: number, fromZ: number) {
    const behind = Math.abs(wrap(Math.atan2(fromX - this.x, fromZ - this.z) - this.yaw)) > 2.1;
    return { behind, perched: false, dizzy: this.st === "stagger" };
  }

  netHit(hp: number, fromX: number, fromZ: number, heavy: boolean, fire: boolean) {
    if (!this.fighting) return;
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
    if (!this.puppet && heavy && !fire && this.hitFlags(fromX, fromZ).behind && !COMMITTED.includes(this.st) && this.st !== "stagger") {
      this.env.floater("Staggered!", this.x, this.y + 2.8, this.z, "crit");
      this.go("hurt", 0.75);
    }
    this.hp = Math.max(0, Math.min(this.hp, hp));
    this.flash = 0.12;
    this.env.sparks.burst(fire ? 6 : 10, this.x + (fromX - this.x) * 0.3, this.y + 1.3, this.z + (fromZ - this.z) * 0.3, 4, 0xffe6b8, 0.35, 0.14, { up: 1, grav: 6 });
    if (this.hp <= 0 && !this.puppet) this.beginDeath();
  }

  parry(s: number) {
    if (!this.fighting || COMMITTED.includes(this.st)) return;
    this.env.floater("Parried!", this.x, this.y + 2.8, this.z, "crit");
    this.go("stagger", s + 0.4);
  }

  setPuppet(on: boolean) {
    if (this.puppet === on) return;
    this.puppet = on;
    this.net = null;
    this.target = null;
    // took over mid-attack: settle and decide afresh
    if (!on && this.fighting && !["intro", "stalk", "turn", "stagger", "hurt", "recover"].includes(this.st)) this.decide(0.5);
  }

  snap(): KeeperSnap {
    const r = (v: number) => Math.round(v * 100) / 100;
    return {
      s: STATES.indexOf(this.st), t: r(Math.max(0, this.t)), d: r(this.dur), x: r(this.x), z: r(this.z), y: r(this.y), yw: r(this.yaw),
      hp: this.hp, ph: this.phaseN, tx: r(this.tx), tz: r(this.tz), mv: r(this.mv), cb: this.comboI, sd: this.side, sq: this.squareI, pp: this.party,
      pn: (this.loaded[-1] ? 1 : 0) | (this.loaded[1] ? 2 : 0) | (this.broken[-1] ? 4 : 0) | (this.broken[1] ? 8 : 0),
    };
  }

  applySnap(raw: unknown) {
    const sn = raw as KeeperSnap;
    if (!sn || typeof sn.s !== "number") return;
    const st = STATES[sn.s] ?? "dormant";
    if (!this.net || Math.hypot(sn.x - this.x, sn.z - this.z) > 12) {
      this.x = sn.x;
      this.z = sn.z;
      this.y = sn.y;
      this.yaw = sn.yw;
    }
    this.net = { x: sn.x, z: sn.z, y: sn.y, yaw: sn.yw };
    // what the new state shows (which half, which square, where he aims) has to be in before the state is entered
    this.phaseN = sn.ph;
    this.tx = sn.tx;
    this.tz = sn.tz;
    this.mv = sn.mv;
    this.comboI = sn.cb;
    this.side = sn.sd > 0 ? 1 : -1;
    this.squareI = sn.sq;
    this.party = sn.pp || 1;
    this.loaded[-1] = !!(sn.pn & 1);
    this.loaded[1] = !!(sn.pn & 2);
    this.broken[-1] = !!(sn.pn & 4);
    this.broken[1] = !!(sn.pn & 8);
    const prev = this.st;
    if (st !== prev || Math.abs(this.t - sn.t) > 0.25) {
      this.t = sn.t;
      this.dur = Math.max(0.001, sn.d);
    }
    this.st = st;
    if (st !== prev) this.enter(st, prev);
    if (st === "dormant" && prev !== "dormant") this.clearFight();
    this.hp = sn.hp > this.hp + 40 ? sn.hp : Math.min(this.hp, sn.hp);
  }

  update(dt: number, inArena: boolean) {
    void inArena;
    this.yard.settle((x, z) => this.ground(x, z), this.env.col);
    if (this.flash > 0) this.flash -= dt;
    this.mat.emissive.setHex(this.flash > 0 ? 0xff9966 : 0x000000);
    this.actor?.flash(this.flash > 0);
    if (this.puppet) this.follow(dt);
    else if (this.active) this.think(dt);
    else this.y = this.ground(this.x, this.z);
    this.present(dt);
  }

  dispose(defer?: DisposeLater) {
    if (this.disposed) return;
    this.disposed = true;
    this.clearFight();
    this.yard.dispose(defer);
    this.actor?.dispose(defer);
    const worn = new Set<THREE.Object3D>();
    this.actor?.root.traverse((o) => worn.add(o));
    this.actor = null;
    const gone = new Set<{ dispose: () => void }>([this.rig.mesh.skeleton, this.mat]);
    this.rig.group.traverse((o) => { if (!worn.has(o) && (o as THREE.Mesh).isMesh) gone.add((o as THREE.Mesh).geometry); });
    this.rig.group.removeFromParent();
    for (const g of gone) if (defer) defer(g); else g.dispose();
  }

  // ------------------------------------------------------------ helpers

  private ground(x: number, z: number) {
    const g = this.env.groundAt(x, z);
    return Number.isFinite(g) ? g : 0;
  }
  /** The pan on `s`, in the world. */
  panAt(s: Side) {
    return { x: this.cx + PAN_X * s, z: this.cz + SCALE_Z + 0.75 };
  }
  squareAt() {
    const [x, z] = SQUARES[this.squareI] ?? SQUARES[0];
    return { x: this.cx + x, z: this.cz + z };
  }
  /** Players he can hurt: in this land and standing. */
  private foes() {
    return this.env.players().filter((q) => q.zone === this.def.zone && !q.dead);
  }
  private inYard(q: PlayerState) {
    return Math.hypot(q.x - this.cx, q.z - this.cz) < this.def.r + 1;
  }

  /** The nearest player among those who struck him lately (else the nearest), re-picked every 5 s. */
  private choose(dt: number): PlayerState | null {
    const foes = this.foes().filter((q) => this.inYard(q));
    this.party = Math.max(this.party, Math.min(4, foes.length));
    if (this.target && !foes.includes(this.target)) this.target = null;
    this.retargetT -= dt;
    if (!this.target || this.retargetT <= 0) {
      this.retargetT = 5;
      const recent = foes.filter((q) => this.env.time - (this.lastHit.get(q) ?? -1e9) < 12);
      const far = (q: PlayerState) => Math.hypot(q.x - this.x, q.z - this.z);
      this.target = (recent.length ? recent : foes).reduce<PlayerState | null>((a, q) => (!a || far(q) < far(a) ? q : a), null);
    }
    return this.target;
  }

  /** Hurts everyone `test` holds for, once per attack. Under a locked party the realm scales his blows, not he (MP-31). */
  private strike(test: (q: PlayerState) => boolean, dmg: number, o: HurtOpts) {
    const realm = (this.env.party?.(this.def.id) ?? 1) >= 2;
    for (const q of this.foes()) {
      if (this.hitSet.has(q) || !test(q)) continue;
      this.hitSet.add(q);
      this.env.hurt(q, Math.round(dmg * 1.15 * (realm ? 1 : 1 + 0.08 * (this.party - 1))), this.x, this.z, { ...o, src: this.def.id });
    }
  }

  private faceTo(x: number, z: number, rate: number, dt: number) {
    const d = wrap(Math.atan2(x - this.x, z - this.z) - this.yaw);
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }

  private go(st: St, dur: number) {
    const prev = this.st;
    this.st = st;
    this.t = dur;
    this.dur = Math.max(0.001, dur);
    this.hitSet.clear();
    this.enter(st, prev);
  }

  /** Back to stalking, with a pause that shortens as he loses. */
  private decide(extra = 0) {
    this.cd = extra + (this.phaseN === 1 ? 0.8 : this.phaseN === 2 ? 0.6 : 0.45) + rng() * 0.35;
    this.go("stalk", 0);
  }

  private beginDeath() {
    if (this.st === "dying" || this.st === "dead") return;
    this.mv = 0;
    this.go("dying", 3);
  }

  /** Says what a warning asks for, the first two times it is seen in a fight. */
  private teach(what: string, x = this.x, z = this.z, up = 3) {
    const n = this.taught.get(what) ?? 0;
    if (n >= 2) return;
    this.taught.set(what, n + 1);
    this.env.floater(what, x, this.ground(x, z) + up, z, "info");
  }

  /** What every client does when the state changes: warnings, sounds, dust. */
  private enter(st: St, prev: St) {
    const env = this.env;
    if (TELLS.includes(prev)) {
      env.decals.release(this.decal);
      this.decal = null;
    }
    if (TELLS.includes(st)) this.decal = env.decals.get();
    switch (st) {
      case "tell":
        if (this.comboI === 0) this.teach("Guard or parry");
        break;
      case "swing":
        this.sfx.swing(this.comboI >= 2);
        break;
      case "thrusttell":
        this.sfx.charge();
        this.teach("Guard");
        break;
      case "thrust":
        this.sfx.swing(true);
        break;
      case "maultell":
        this.sfx.charge();
        this.teach("Dodge");
        break;
      case "maul":
        env.flashes.ring(this.tx, this.ground(this.tx, this.tz) + 0.15, this.tz, SHAPE.maul.r, RED, 0.45);
        env.dust.burst(24, this.tx, this.ground(this.tx, this.tz) + 0.3, this.tz, 5, 0x6a6052, 0.8, 0.35, { up: 1.5 });
        this.sfx.thud();
        if (this.heard) env.shake(0.45);
        break;
      case "weigh":
        this.sfx.bell();
        this.teach("Safe side", this.cx + this.side * 5, this.cz - 2, 2.4);
        break;
      case "fall": {
        // `side` is the pan that has just come down
        for (let i = 0; i < 5; i++) {
          const x = this.cx + this.side * (2 + i * 1.8), z = this.cz - 6 + i * 3;
          env.dust.burst(8, x, this.ground(x, z) + 0.2, z, 4, 0x6a6052, 0.8, 0.35, { up: 1.4 });
        }
        this.sfx.thud();
        if (this.heard) env.shake(0.6);
        break;
      }
      case "levy": {
        this.sfx.bell();
        const s = this.squareAt();
        this.teach("Stand here", s.x, s.z, 2.6);
        break;
      }
      case "levied":
        env.flashes.ring(this.cx, this.ground(this.cx, this.cz) + 0.2, this.cz, this.def.r, RED, 0.6);
        this.sfx.thud();
        if (this.heard) env.shake(0.8);
        break;
      case "stagger":
        this.sfx.parry();
        break;
      case "turn":
        this.sfx.growl();
        env.floater(this.phaseNames[this.phaseN] + "!", this.x, this.y + 2.9, this.z, "crit");
        break;
      case "dying":
        this.sfx.death();
        break;
    }
  }

  // ------------------------------------------------------------ the fight (runs where the world runs)

  /** His blow came down at x, z: does it break the loaded pan beside it? */
  private breakPan(near: (p: { x: number; z: number }) => number) {
    const s = this.side;
    if (!this.loaded[s]) return false;
    const p = this.panAt(s);
    if (near(p) > PAN_REACH) return false;
    this.loaded[s] = false;
    this.broken[s] = true;
    const y = this.ground(p.x, p.z);
    this.env.sparks.burst(30, p.x, y + 1, p.z, 6, 0xffd070, 1, 0.22, { up: 3, grav: 9 });
    this.env.floater("Pan broken!", p.x, y + 2.6, p.z, "crit");
    // it no longer holds that side down: the other pan comes over as soon as he has his feet again
    this.weighIn = 0;
    this.go("stagger", 2.8);
    return true;
  }

  private think(dt: number) {
    const env = this.env;
    if (this.hp <= 0) this.beginDeath();
    this.t -= dt;
    const p = this.choose(dt);
    const k = 1 - Math.max(0, this.t) / this.dur;
    const d = p ? Math.hypot(p.x - this.x, p.z - this.z) : 99;
    this.mv = 0;
    let strafe = 0;

    const due = keeperPhase(this.hp, this.max);
    if (due > this.phaseN && !COMMITTED.includes(this.st)) {
      this.phaseN = due;
      for (const s of [-1, 1] as Side[]) {
        this.loaded[s] = due === 2;
        if (due === 3) this.broken[s] = true;
      }
      this.levyIn = 0;
      this.weightIn = 5;
      this.go("turn", 1.6);
      env.speak(due === 2 ? "Full pans. Mind you do not make me strike them." : "Final charge. Payable by everyone standing here.");
    }

    // the loaded pans throw their weights
    const loaded = (this.loaded[-1] ? 1 : 0) + (this.loaded[1] ? 1 : 0);
    if (p && loaded && !["turn", "weigh", "fall", "stagger"].includes(this.st) && this.fighting && (this.weightIn -= dt) <= 0) {
      this.weightIn = weightEvery(loaded);
      env.hazard(p, { kind: "rite", x: p.x, z: p.z, r: SHAPE.weight.r, t: SHAPE.weight.t, dmg: DMG.weight });
      const at = this.panAt(this.side);
      this.teach("Make him break it", at.x, at.z, 3.2);
    }

    switch (this.st) {
      case "intro":
        if (p) this.faceTo(p.x, p.z, 1.5, dt);
        if (this.t <= 0) this.decide();
        break;
      case "stalk": {
        if (!p) {
          // nobody in the yard: back to his mark
          if (Math.hypot(this.cx - this.x, this.cz + 3 - this.z) > 0.6) {
            this.faceTo(this.cx, this.cz + 3, 3, dt);
            this.mv = 2.2;
          } else this.faceTo(this.cx, this.cz - 10, 2, dt);
          break;
        }
        this.faceTo(p.x, p.z, 4.5, dt);
        this.cd -= dt;
        this.weighIn -= dt;
        this.levyIn -= dt;
        if (this.cd <= 0) {
          if (this.phaseN === 3 && this.levyIn <= 0) {
            this.startLevy(p);
            break;
          }
          if (this.weighIn <= 0) {
            this.go("weigh", TELL.weigh);
            break;
          }
          if (this.side > 0 ? d < 5 : d < 9) {
            this.attack(p, d);
            break;
          }
        }
        if (d > 2.8) this.mv = this.phaseN === 1 ? 2.6 : 3.2;
        else strafe = 1.1;
        if (rng() < dt * 0.4) this.strafe = -this.strafe;
        break;
      }
      case "tell":
        if (p && k < 0.7) this.faceTo(p.x, p.z, 5, dt);
        if (p && d > 2.4 && k < 0.6) this.mv = 2.2;
        if (this.t <= 0) this.go("swing", 0.3);
        break;
      case "swing": {
        const last = this.comboI >= 2;
        if (k < 0.7)
          this.strike((q) => this.inCone(q), DMG.blow[this.comboI] ?? 15, { knock: last ? 2.6 : 1.4, parryable: true, source: { stagger: (s) => this.parry(s) } });
        // a parry inside the strike has already moved him on
        if (this.st === "swing" && this.t <= 0) {
          if (++this.comboI < (this.phaseN === 1 ? 2 : 3)) this.go("tell", TELL.next);
          else this.go("recover", 0.8);
        }
        break;
      }
      case "thrusttell":
        if (p && k < 0.6) this.faceTo(p.x, p.z, 4, dt);
        if (this.t <= 0) {
          this.tx = this.x;
          this.tz = this.z;
          this.go("thrust", 0.32);
        }
        break;
      case "thrust": {
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const s = env.col.resolve(this.x + (fx * SHAPE.thrust.dash * dt) / this.dur, this.z + (fz * SHAPE.thrust.dash * dt) / this.dur, 0.7);
        this.x = s.x;
        this.z = s.z;
        const lane = (q: { x: number; z: number }, len: number) => {
          const along = (q.x - this.tx) * fx + (q.z - this.tz) * fz;
          return along < 0 || along > len ? 99 : Math.abs((q.x - this.tx) * fz - (q.z - this.tz) * fx);
        };
        this.strike((q) => lane(q, SHAPE.thrust.len) < SHAPE.thrust.w, DMG.thrust, { knock: 2.6 });
        if (this.t <= 0 && !this.breakPan((q) => lane(q, SHAPE.thrust.len + 0.6) - SHAPE.thrust.w)) this.go("recover", 1.0);
        break;
      }
      case "maultell":
        this.faceTo(this.tx, this.tz, 6, dt);
        if (this.t <= 0) {
          this.go("maul", 0.35);
          this.strike((q) => Math.hypot(q.x - this.tx, q.z - this.tz) < SHAPE.maul.r, DMG.maul, { knock: 3, unblockable: true });
          this.breakPan((q) => Math.hypot(q.x - this.tx, q.z - this.tz) - SHAPE.maul.r);
        }
        break;
      case "maul":
        if (this.t <= 0) {
          if (--this.slams > 0 && p && d < 6) this.aimMaul(p);
          else this.go("recover", 1.2);
        }
        break;
      case "weigh":
        if (p) this.faceTo(p.x, p.z, 1.5, dt);
        if (this.t <= 0) {
          this.side = this.side > 0 ? -1 : 1;
          this.weighIn = this.phaseN === 1 ? 13 : 11;
          this.go("fall", 0.5);
          this.strike((q) => this.inYard(q) && (q.x - this.cx) * this.side > 0, DMG.fall, { knock: 2.2, unblockable: true });
        }
        break;
      case "fall":
        if (this.t <= 0) this.decide(0.3);
        break;
      case "levy":
        if (p) this.faceTo(p.x, p.z, 1, dt);
        if (this.t <= 0) {
          const s = this.squareAt();
          const tipped = this.foes().some((q) => Math.abs(q.x - s.x) <= SQUARE_HALF && Math.abs(q.z - s.z) <= SQUARE_HALF);
          this.levyIn = 17;
          if (tipped) {
            env.floater("The platform tips!", this.x, this.y + 2.9, this.z, "crit");
            this.go("stagger", 3.6);
          } else {
            this.go("levied", 0.9);
            this.strike((q) => this.inYard(q), DMG.levy, { knock: 4, unblockable: true });
          }
        }
        break;
      case "levied":
      case "recover":
      case "turn":
      case "stagger":
      case "hurt":
        if (this.t <= 0) this.decide();
        break;
      case "dying":
        if (this.t <= 0) this.st = "dead";
        break;
    }

    if (this.mv > 0 || strafe) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), sd = strafe * this.strafe;
      const s = env.col.resolve(this.x + (fx * this.mv + fz * sd) * dt, this.z + (fz * this.mv - fx * sd) * dt, 0.7);
      this.x = s.x;
      this.z = s.z;
      this.mv = Math.max(this.mv, strafe);
    }
    // the yard holds him
    const dx = this.x - this.cx, dz = this.z - this.cz, dd = Math.hypot(dx, dz), lim = this.def.r - 1.2;
    if (dd > lim) {
      this.x = this.cx + (dx / dd) * lim;
      this.z = this.cz + (dz / dd) * lim;
    }
    this.y = this.ground(this.x, this.z);
  }

  private inCone(q: PlayerState) {
    const dx = q.x - this.x, dz = q.z - this.z;
    return Math.hypot(dx, dz) <= SHAPE.cone.r && Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) < SHAPE.cone.half;
  }

  /** The sword cuts up close and lunges from range (or, with a full pan down, at any range); the mace only slams. */
  private attack(p: PlayerState, d: number) {
    if (this.side > 0) {
      this.slams = this.phaseN === 3 ? 2 : 1;
      this.aimMaul(p);
    } else if (d > 3.4 || (this.loaded[-1] && rng() < 0.5)) this.go("thrusttell", TELL.thrust);
    else {
      this.comboI = 0;
      this.go("tell", TELL.blow);
    }
  }

  /** The slam's circle is fixed as the warning starts: what you see is where it lands. */
  private aimMaul(p: PlayerState) {
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, SHAPE.maul.reach / d);
    this.tx = this.x + dx * k;
    this.tz = this.z + dz * k;
    this.go("maultell", TELL.maul);
  }

  /** Opens the nearest passenger square that still has to be run for. */
  private startLevy(p: PlayerState) {
    const far = (i: number) => Math.hypot(this.cx + SQUARES[i][0] - p.x, this.cz + SQUARES[i][1] - p.z);
    const open = SQUARES.map((_, i) => i).filter((i) => far(i) > 4).sort((a, b) => far(a) - far(b));
    this.squareI = open[0] ?? 0;
    this.go("levy", TELL.levy);
  }

  /** A puppet glides to the runner's last word. */
  private follow(dt: number) {
    this.t -= dt;
    if (!this.net || !this.active) return;
    const k = Math.min(1, dt * (this.st === "thrust" ? 16 : 9));
    this.x += (this.net.x - this.x) * k;
    this.z += (this.net.z - this.z) * k;
    this.y += (this.net.y - this.y) * k;
    this.yaw += wrap(this.net.yaw - this.yaw) * Math.min(1, dt * 10);
    if (this.st === "dying" && this.t <= -0.5) this.st = "dead";
  }

  // ------------------------------------------------------------ what everyone sees

  /** The yard, the warnings and the pose for the current state (runner and puppets alike). */
  private present(dt: number) {
    const k = 1 - Math.max(0, this.t) / this.dur;
    // the beam creaks level through the warning, then drops
    const want = this.st === "weigh" ? this.side * (1 - k) : this.side;
    this.beamAt += (want - this.beamAt) * Math.min(1, dt * (this.st === "fall" ? 14 : 6));
    this.yard.tip(this.beamAt);
    for (const s of [-1, 1] as Side[]) {
      this.yard.stock(s, this.loaded[s], this.broken[s]);
      this.held[s].visible = s === this.side;
    }
    this.yard.warnHalf(this.st === "weigh" ? (-this.side as Side) : this.st === "levy" ? 2 : 0, k);
    const sq = this.squareAt();
    this.yard.showSquare(this.st === "levy" ? sq : null, this.ground(sq.x, sq.z), Math.abs(Math.sin(this.env.time * 5)));

    let action: HumanAction = "none";
    let at = 0;
    switch (this.st) {
      case "tell":
        action = this.comboI === 1 ? "light2" : "light1";
        at = 0.3 * ease(k);
        this.decal?.show(1, this.x, this.y, this.z, this.yaw, SHAPE.cone.r, k, { half: SHAPE.cone.half, color: AMBER, alpha: 1.5 });
        break;
      case "swing":
        action = this.comboI === 1 ? "light2" : "light1";
        at = 0.3 + 0.7 * k;
        break;
      case "thrusttell":
        action = "thrust";
        at = 0.35 * ease(k);
        this.decal?.show(2, this.x, this.y, this.z, this.yaw, SHAPE.thrust.len, k, { w: SHAPE.thrust.w, color: AMBER, alpha: 1.5 });
        break;
      case "thrust":
        action = "thrust";
        at = 0.35 + 0.65 * k;
        break;
      case "maultell":
        action = "heavy";
        at = 0.4 * ease(k);
        this.decal?.show(0, this.tx, this.ground(this.tx, this.tz), this.tz, 0, SHAPE.maul.r, k, { color: RED, alpha: 1.5 });
        break;
      case "maul":
        action = "heavy";
        at = 0.4 + 0.6 * k;
        break;
      case "levy":
        action = "windup";
        at = Math.min(1, k * 3);
        break;
      case "levied":
        action = "heavy";
        at = 0.4 + 0.6 * k;
        break;
      case "stagger":
      case "hurt":
        action = "hurt";
        at = 0.5 + Math.sin(this.env.time * 5) * 0.25;
        break;
    }
    this.gait += this.mv * dt * 3.2;
    this.place();
    this.pose(dt, action, at);
  }

  private place() {
    this.rig.group.position.set(this.x, this.y, this.z);
    this.rig.group.rotation.y = this.yaw;
  }

  private pose(dt: number, action: HumanAction, at: number) {
    const a = this.actor;
    if (a) return this.poseModel(a, dt, action, at);
    if (this.st === "dying" || this.st === "dead") {
      const e = this.st === "dead" ? 1 : ease(Math.min(1, (1 - this.t / this.dur) * 1.6));
      this.poser.begin(dt, 5).offset("hips", 0, -0.47 * e, 0).set("chest", 0.4 * e, 0, 0).set("head", 0.45 * e, 0, 0)
        .set("thighL", -1.5 * e, 0, 0.05).set("shinL", 1.5 * e).set("thighR", 0.15 * e, 0, -0.05).set("shinR", 1.45 * e);
      return;
    }
    poseHuman(this.poser, { t: this.env.time, move: this.mv / 2.6, phase: this.gait, action, at, block: false, armed: true }, dt);
  }

  private poseModel(a: ModelActor, dt: number, action: HumanAction, at: number) {
    if (this.st === "dying" || this.st === "dead") return a.pose("Dead", dt, this.st === "dead" ? 0.98 : Math.min(0.98, (1 - this.t / this.dur) * 1.2), 1, 10);
    // both arms up: he calls the beam down
    if (this.st === "weigh" || this.st === "turn") return a.pose("Double_Combo_Attack", dt, 0.49 + Math.sin(this.env.time * 3) * 0.015, 1, 8);
    switch (action) {
      case "light1": return a.pose("Right_Hand_Sword_Slash", dt, 0.12 + at * 0.4, 1, 26);
      case "light2": return a.pose("Left_Slash", dt, 0.12 + at * 0.4, 1, 26);
      // the point levelled at you, then the arm thrown out
      case "thrust": return a.pose("Double_Combo_Attack", dt, 0.04 + at * 0.22, 1, 26);
      case "windup": return a.pose("Double_Combo_Attack", dt, 0.35 + at * 0.14, 1, 10);
      case "heavy": return a.pose("Double_Combo_Attack", dt, 0.02 + at * 0.25, 1, 26);
      case "hurt": return a.pose("Dead", dt, 0.04 + at * 0.12, 1, 18);
    }
    if (this.mv > 0.2) return a.pose("Walking", dt, undefined, Math.max(0.6, this.mv / 1.9));
    a.pose("Idle_11", dt, undefined, 1, 6);
  }

  /** Swaps the code-built body for the modelled one once it has loaded; if it cannot be fetched the first body stays. */
  wear(body: Promise<ModelTemplate>) {
    body.then((tpl) => {
      if (this.disposed) return;
      for (const c of this.rig.group.children) c.visible = false;
      const a = new ModelActor(tpl, 1, 1, 0xd9c7a6);
      this.rig.group.add(a.root);
      groundActor(a, TALL);
      const hand = a.root.getObjectByName("mixamorigRightHand");
      if (hand) {
        this.holder.scale.setScalar(1.25 / hand.getWorldScale(new THREE.Vector3()).x);
        hand.add(this.holder);
        a.ownGeometry(this.holder);
      }
      this.actor = a;
    }).catch(() => {});
  }
}

const BODY = "/models/shared_npc_exorcist_silent.glb";
const BORROWED = ["Right_Hand_Sword_Slash", "Left_Slash", "Double_Combo_Attack", "Idle_11", "Dead"];
let dressed: Promise<ModelTemplate> | null = null;
/** The robed clerk's body only walks: his blows, his rest and his fall are the hero's own clips, fitted to him once. */
function keeperBody(): Promise<ModelTemplate> {
  dressed ??= Promise.all([loadGobkit(BODY), loadMeshyPlayer()]).then(([body, hero]) => {
    const donor = cloneSkinned(hero.scene), target = cloneSkinned(body.scene), clips = new Map(body.clips);
    for (const name of BORROWED) {
      const clip = hero.clips.get(name);
      if (!clip) throw new Error(`the hero has no clip ${name}`);
      clips.set(name, retargetClip(donor, clip, target, { fps: 20, name }));
    }
    return { scene: body.scene, clips };
  });
  dressed.catch(() => (dressed = null));
  return dressed;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (x: number) => x * x * (3 - 2 * x);

export function createKeeper(env: BossEnv, parent: THREE.Object3D): Boss {
  const b = new Keeper(env, parent);
  b.wear(keeperBody());
  return b;
}
