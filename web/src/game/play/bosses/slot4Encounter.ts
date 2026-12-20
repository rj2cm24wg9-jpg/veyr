import type { Object3D } from "three";
import { toWorld } from "../../data/zones";
import type { DisposeLater } from "../../engine/dispose";
import type { Decal } from "../../engine/fx";
import { ADV_ANIMS, ModelActor, loadModel, type ModelTemplate } from "../../engine/models";
import type { Boss, BossEnv } from "../bossapi";
import type { Mob } from "../mobs";
import {
  SLOT4_ATTACKS, SLOT4_ENRAGE, SLOT4_IDLE, SLOT4_MODEL, SLOT4_PHASES, SLOT4_PROPOSAL,
  slot4AttackAt, slot4Clip, slot4LaneHits, slot4Orders, slot4PoolHits, slot4VictoryNotice, type Slot4Attack,
} from "./slot4Proposal";

type State = "dormant" | "intro" | "approach" | "tell" | "recover" | "stagger" | "dying" | "dead";

export class Slot4Encounter implements Boss {
  readonly def = SLOT4_PROPOSAL;
  readonly adds: Mob[] = [];
  readonly phaseNames = [...SLOT4_PHASES];
  private readonly home = toWorld(this.def.zone, this.def.x, this.def.z);
  readonly actor: ModelActor;
  x = this.home.x;
  z = this.home.z;
  y = 0;
  yaw = Math.PI;
  hp = this.def.hp;
  max = this.hp;
  phaseN = 1;
  puppet = false;
  st: State = "dormant";
  private elapsed = 0;
  private left = 0;
  private index = 0;
  private enraged = false;
  private attack: Slot4Attack = "sweep";
  private impact: Slot4Attack | null = null;
  private tx = 0;
  private tz = 0;
  private decal: Decal | null = null;
  private style = { w: 1, color: 0xffffff, alpha: 1.7 };
  private clip = SLOT4_IDLE;
  private progress = 0;

  constructor(private env: BossEnv, parent: Object3D, model: ModelTemplate, private clips: ModelTemplate, private party: number, private announce: (s: string) => void) {
    for (const attack of ["sweep", "thrust", "pool"] as const) slot4Clip(attack, clips.clips);
    this.actor = new ModelActor(model, 1.35, 1, 0xa3a183, clips);
    parent.add(this.actor.root);
    this.reset();
  }

  get active() { return this.st !== "dormant" && this.st !== "dead"; }
  get fighting() { return this.active && this.st !== "dying"; }
  canTakeHit() { return this.fighting && this.st !== "intro"; }
  hitFlags() { return { behind: false, perched: false, dizzy: this.st === "stagger" }; }
  setPuppet(on: boolean) { this.puppet = on; }
  snap() { return null; }
  applySnap() {}

  inspect() {
    const hand = this.actor.handR;
    hand?.updateWorldMatrix(true, false);
    return { st: this.st, hp: this.hp, max: this.max, phase: this.phaseN, enraged: this.enraged,
      attack: this.attack, clip: this.clip, progress: this.progress, left: this.left,
      hand: hand?.matrixWorld.toArray(), decal: !!this.decal };
  }

  private enter(st: State, left = 0) {
    this.env.decals.release(this.decal);
    this.decal = null;
    this.st = st;
    this.left = left;
    if (st !== "recover") this.impact = null;
  }

  reset() {
    this.enter("dormant");
    this.max = this.hp = slot4Orders(this.def.hp, this.def.hp, 0, this.party).maxHp;
    this.elapsed = this.index = 0;
    this.phaseN = 1;
    this.enraged = false;
    this.x = this.home.x;
    this.z = this.home.z;
    this.yaw = Math.PI;
    this.phaseNames.splice(0, this.phaseNames.length, ...SLOT4_PHASES);
  }

  startIntro() { this.enter("intro", 1.15); }
  setMax(max: number) {
    if (!Number.isFinite(max) || max <= 0) return;
    this.hp = Math.round(this.hp * max / this.max);
    this.max = max;
  }
  setDead() {
    this.hp = 0;
    this.enter("dead");
  }
  netHit(hp: number) {
    if (!this.canTakeHit()) return;
    this.hp = Math.max(0, Math.min(hp, this.max));
    if (!this.hp) this.enter("dying", 1.05);
  }
  parry(t: number) {
    if (this.st === "tell" && this.attack === "sweep") this.enter("stagger", t);
  }
  dispose(defer?: DisposeLater) {
    this.env.decals.release(this.decal);
    this.decal = null;
    this.actor.root.removeFromParent();
    this.actor.dispose(defer);
  }

  private think(dt: number, inArena: boolean) {
    if (this.st === "dying" && this.left <= 0) {
      this.setDead();
      this.announce(slot4VictoryNotice());
    }
    if (this.st === "intro" && this.left <= 0) this.enter("approach");
    if (!this.canTakeHit()) return;
    if (inArena) this.elapsed += dt;
    const o = slot4Orders(this.hp, this.max, this.elapsed, this.party);
    const p = this.env.player;
    if (this.st === "tell") {
      if (this.left > 0) return;
      const a = SLOT4_ATTACKS[this.attack];
      const sx = this.attack === "pool" ? this.tx : this.x;
      const sz = this.attack === "pool" ? this.tz : this.z;
      const dx = p.x - sx, dz = p.z - sz;
      if (inArena && (this.attack === "pool" ? slot4PoolHits(dx, dz) : slot4LaneHits(this.attack, dx, dz, this.yaw))) {
        this.env.hurtPlayer(Math.round(a.damage * (this.enraged ? o.damage : 1)), sx, sz, {
          src: this.def.id, unblockable: a.defense === "dodge", parryable: a.defense === "parry",
          source: { stagger: (t) => this.parry(t) },
        });
      }
      if (this.st === "tell") {
        this.impact = this.attack;
        this.enter("recover", o.rest);
      }
      return;
    }
    if (this.st === "recover" || this.st === "stagger") {
      if (this.left <= 0) this.enter("approach");
      return;
    }
    if (!inArena) return;
    if (o.phase !== this.phaseN || o.enraged !== this.enraged) {
      if (o.phase !== this.phaseN) this.index = 0;
      this.phaseN = o.phase;
      this.enraged = o.enraged;
      const callout = o.enraged ? SLOT4_ENRAGE : SLOT4_PHASES[o.phase];
      this.phaseNames[o.phase] = callout;
      this.announce(callout);
      this.enter("recover", 0.65);
      return;
    }
    const dx = p.x - this.x, dz = p.z - this.z, dist = Math.hypot(dx, dz);
    this.yaw = Math.atan2(dx, dz);
    const next = slot4AttackAt(this.phaseN, this.index);
    if (next === "pool" || dist <= 4) {
      this.index++;
      this.attack = next;
      this.tx = p.x;
      this.tz = p.z;
      this.enter("tell", SLOT4_ATTACKS[next].tell);
      this.announce(SLOT4_ATTACKS[next].text);
    } else {
      const x = this.x + Math.sin(this.yaw) * 2.35 * dt;
      const z = this.z + Math.cos(this.yaw) * 2.35 * dt;
      if (!this.env.blocked(x, z) && Math.hypot(x - this.home.x, z - this.home.z) < this.def.r - 1) {
        this.x = x;
        this.z = z;
      }
    }
  }

  update(dt: number, inArena: boolean) {
    this.left = Math.max(0, this.left - dt);
    if (!this.puppet) this.think(dt, inArena);
    this.y = this.env.groundAt(this.x, this.z);
    this.actor.root.position.set(this.x, this.y, this.z);
    this.actor.root.rotation.y = this.yaw;
    let clip = SLOT4_IDLE, at: number | undefined;
    if (this.st === "tell") {
      const a = SLOT4_ATTACKS[this.attack];
      const f = 1 - this.left / a.tell;
      this.style.color = a.color;
      this.decal ??= this.env.decals.get();
      if ("radius" in a) {
        this.decal.show(0, this.tx, this.env.groundAt(this.tx, this.tz), this.tz, 0, a.radius, f, this.style);
      } else {
        this.style.w = a.width;
        this.decal.show(2, this.x, this.y, this.z, this.yaw, a.reach, f, this.style);
      }
      clip = slot4Clip(this.attack, this.clips.clips);
      at = f * 0.58;
    } else if (this.st === "recover" && this.impact) {
      clip = slot4Clip(this.impact, this.clips.clips);
      at = Math.min(0.97, this.progress + dt * 1.5);
    } else if (this.st === "dying" || this.st === "dead") {
      clip = "Death_A";
      at = Math.min(0.999, 1 - this.left / 1.05);
    } else if (this.st === "stagger") clip = "Hit_A";
    else if (this.st === "approach" && inArena) clip = "Walking_A";
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.pose(clip, dt, at);
  }
}

export async function loadSlot4() {
  const [model, clips] = await Promise.all([loadModel(SLOT4_MODEL), loadModel(ADV_ANIMS)]);
  return (env: BossEnv, root: Object3D, party: number, announce: (s: string) => void) =>
    new Slot4Encounter(env, root, model, clips, party, announce);
}
