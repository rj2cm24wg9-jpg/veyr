import * as THREE from "three";
import { BOSSES } from "../../data/bosses.ts";
import { BossPoise } from "../../data/bosstune.ts";
import { ZONES } from "../../data/zones.ts";
import { type DisposeLater } from "../../engine/dispose";
import type { Decal } from "../../engine/fx";
import { loadModel, ModelActor } from "../../engine/models";
import { buildHuman, characterMaterial, poseHuman, Poser, type HumanAction } from "../../engine/rig";
import { ff } from "../../../ui/flags";
import type { Boss, BossEnv } from "../bossapi";
import type { PlayerState } from "../env";
import { Mob, type MobSnap } from "../mobs";
import { weaponModel } from "../weapons";
import {
  GRAVE_KING_ATTACKS, GRAVE_KING_BODY, GRAVE_KING_ENRAGE, GRAVE_KING_HAZARD, GRAVE_KING_PHASES,
  graveAttackClip, graveAttackFor, graveDamage, graveDefence, graveEnrages, graveParty, gravePhase, graveRecovery,
  type GraveAttack, type GravePhase,
} from "./graveKingMechanics";

const REGALIA = "/models/shared_boss_graveking_regalia.glb";
const DEF = BOSSES.grave_king;
const CX = ZONES.citadel.ox + DEF.x;
const CZ = DEF.z;
const TAU = 2 * Math.PI;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const fallbackAttack: Record<GraveAttack, HumanAction> = { cleave: "light1", thrust: "thrust", chop: "heavy" };
const summonKey = (i: number) => `grave_king_court_${i}`;
type State = "dormant" | "intro" | "stalk" | "tell" | "swing" | "recover" | "rite" | "court" | "enrage" | "stagger" | "dying" | "dead";
type Snap = { st: State; time: number; dur: number; x: number; z: number; yaw: number; hp: number; phase: GravePhase; move: GraveAttack; seq: number; elapsed: number; enraged: boolean; speed: number; hx: number; hz: number; adds: MobSnap[] };

export class GraveKing implements Boss {
  readonly def = DEF;
  readonly phaseNames = ["", ...GRAVE_KING_PHASES.map((p) => p.name), "Last Oath"];
  readonly adds: Mob[] = [];
  x = CX;
  z = CZ + 2.5;
  y = 0;
  yaw = Math.PI;
  hp = DEF.hp;
  max = DEF.hp;
  st: State = "dormant";
  puppet = false;
  private phase: GravePhase = 1;
  private enraged = false;
  private elapsed = 0;
  private time = 0;
  private duration = 1;
  private seq = 0;
  private speed = 0;
  private walk = 0;
  private move: GraveAttack = "cleave";
  private hx = CX;
  private hz = CZ;
  private decal: Decal | null = null;
  private net: { x: number; z: number; yaw: number } | null = null;
  private actor: ModelActor | null = null;
  private disposed = false;
  private poise = new BossPoise(DEF.id);
  private root = new THREE.Group();
  private rig = buildHuman({ skin: 0xb8c8a8, hair: 0x8a876c, hairStyle: "bald", shirt: 0x374639, coat: 0x2b392d, coatLong: true, trousers: 0x343833, boots: 0x212522, height: 2.25, face: "skull" });
  private poser = new Poser(this.rig);
  private holder = weaponModel(DEF.rewards[0][0]);
  private playingClip: string | null = null;

  constructor(private env: BossEnv, parent: THREE.Object3D) {
    this.root.name = "Grave King";
    this.rig.mesh.material = characterMaterial;
    this.rig.sockets.gripR.add(this.holder);
    this.root.add(this.rig.group);
    parent.add(this.root);
    this.present(1);
    void Promise.all([loadModel(GRAVE_KING_BODY), loadModel(REGALIA).catch(() => null)]).then(([body, kit]) => {
      if (this.disposed || Object.keys(GRAVE_KING_ATTACKS).some((m) => !graveAttackClip(m as GraveAttack, body.clips))) return;
      const actor = new ModelActor(body, 2.35 / 1.72, 0.62, 0xb8c8a8).emptyHands();
      if (kit) actor.regalia(kit, /_(Helmet|Cloak)$/);
      else actor.crown(0xe0b84a, 0x6a4a10);
      if (actor.handR) {
        this.holder.scale.multiplyScalar(1.72 / 2.35);
        actor.handR.add(this.holder);
        actor.ownGeometry(this.holder);
      }
      this.rig.group.visible = false;
      this.actor = actor;
      this.root.add(actor.root);
      this.present(1 / 60);
    }, () => {});
  }

  get phaseN() { return this.enraged && this.st !== "enrage" ? 4 : this.phase; }
  get fighting() { return !["dormant", "dead", "dying"].includes(this.st); }
  get active() { return this.fighting || this.st === "dying"; }

  setMax(max: number) {
    if (!(max > 0)) return;
    if (this.fighting) this.hp = Math.round(max * this.hp / this.max);
    else if (this.st === "dormant") this.hp = max;
    this.max = max;
  }

  private clearAdds(defer?: DisposeLater) {
    for (const m of this.adds) m.dispose(defer);
    this.adds.length = 0;
  }

  reset() {
    this.clearAdds();
    this.poise.reset();
    this.hp = this.max;
    this.x = CX;
    this.z = CZ + 2.5;
    this.yaw = Math.PI;
    this.phase = 1;
    this.enraged = false;
    this.elapsed = this.seq = this.speed = this.walk = 0;
    this.net = null;
    this.go("dormant");
    this.present(1);
  }

  setDead() {
    this.hp = 0;
    this.clearAdds();
    this.go("dead");
    this.present(1);
  }

  dispose(defer?: DisposeLater) {
    this.disposed = true;
    this.clearAdds(defer);
    this.env.decals.release(this.decal);
    this.actor?.dispose(defer);
    this.root.removeFromParent();
    const geometries = new Set<THREE.BufferGeometry>();
    this.rig.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) geometries.add(mesh.geometry);
    });
    for (const res of [...geometries, this.rig.mesh.skeleton]) defer ? defer(res) : res.dispose();
  }

  startIntro() {
    if (this.st !== "dormant") return;
    this.go("intro", 3);
    this.env.speak(GRAVE_KING_PHASES[0].line);
  }

  canTakeHit() { return this.fighting && this.st !== "intro"; }

  hitFlags(fromX: number, fromZ: number) {
    return { behind: Math.abs(wrap(Math.atan2(fromX - this.x, fromZ - this.z) - this.yaw)) > 2.1, perched: false, dizzy: this.st === "stagger" };
  }

  netHit(hp: number, fromX: number, fromZ: number, heavy: boolean, fire: boolean) {
    if (!this.fighting) return;
    this.hp = Math.max(0, Math.min(hp, this.hp));
    if (this.puppet) return;
    if (this.hp === 0) {
      this.clearAdds();
      this.go("dying", 2.7);
      if (this.env.heard(this.x, this.z, DEF.zone)) this.env.audio.death();
    } else if (ff("poise") && this.poise.hit(heavy && !fire, this.phase) && (this.st === "stalk" || this.st === "recover")) {
      this.go("stagger", this.poise.stagger);
    }
    this.env.sparks.burst(5, this.x + (fromX - this.x) * 0.18, this.y + 1.3, this.z + (fromZ - this.z) * 0.18, 3, 0xffe6b8, 0.28, 0.12);
  }

  parry(t: number) {
    if (this.st !== "swing" && this.st !== "recover") return;
    this.go("stagger", t + 0.4);
  }

  setPuppet(on: boolean) {
    if (this.puppet === on) return;
    this.puppet = on;
    this.net = null;
    for (const m of this.adds) m.setPuppet(on);
    if (!on && this.st === "swing") this.go("recover", graveRecovery(this.phase, this.enraged));
  }

  snap(): Snap {
    const r = (n: number) => Math.round(100 * n) / 100;
    return { st: this.st, time: r(this.time), dur: r(this.duration), x: r(this.x), z: r(this.z), yaw: r(this.yaw), hp: this.hp,
      phase: this.phase, move: this.move, seq: this.seq, elapsed: r(this.elapsed), enraged: this.enraged, speed: r(this.speed),
      hx: r(this.hx), hz: r(this.hz), adds: this.adds.map((m) => m.snap()) };
  }

  applySnap(raw: unknown) {
    const s = raw as Snap | null;
    if (!s || !Number.isFinite(s.time) || !Number.isFinite(s.x) || !Number.isFinite(s.z)) return;
    if (!this.net || Math.hypot(s.x - this.x, s.z - this.z) > 10) {
      this.x = s.x;
      this.z = s.z;
      this.yaw = s.yaw;
    }
    this.net = { x: s.x, z: s.z, yaw: s.yaw };
    if (this.st !== s.st) this.go(s.st, s.dur);
    if (Math.abs(this.time - s.time) > 0.15) this.time = s.time;
    this.hp = s.hp;
    this.phase = s.phase;
    this.move = s.move;
    this.seq = s.seq;
    this.elapsed = s.elapsed;
    this.enraged = s.enraged;
    this.speed = s.speed;
    this.hx = s.hx;
    this.hz = s.hz;
    const adds = s.adds ?? [];
    for (const [i, m] of this.adds.entries()) if (i >= adds.length) m.dispose();
    this.adds.length = Math.min(this.adds.length, adds.length);
    for (const [i, a] of adds.slice(0, 2).entries()) {
      const m = this.adds[i] ?? this.makeAdd(i, a[1], a[2]);
      m.applySnap(a);
    }
  }

  inspect() {
    const hand = this.actor?.handR?.getWorldPosition(new THREE.Vector3()).toArray();
    return { clip: this.playingClip, hand, adds: this.adds.filter((m) => m.alive).length, enraged: this.enraged, telegraph: this.decal?.mesh.visible ?? false };
  }

  private go(st: State, duration = 0) {
    this.st = st;
    this.time = this.duration = duration;
    const tells = st === "tell" || st === "rite" || st === "enrage";
    if (tells && !this.decal) this.decal = this.env.decals.get();
    else if (!tells && this.decal) {
      this.env.decals.release(this.decal);
      this.decal = null;
    }
  }

  private foes() {
    return this.env.players().filter((q) => !q.dead && q.zone === DEF.zone && Math.hypot(q.x - CX, q.z - CZ) <= DEF.r + 1);
  }

  private makeAdd(i: number, x: number, z: number) {
    const m = new Mob("skeleton", x, z, DEF.zone, this.env, false);
    m.key = summonKey(i);
    m.cfg = { ...m.cfg, hp: 28, aggro: 15, run: 2.1, loot: [], attacks: m.cfg.attacks.map((a) => ({ ...a, dmg: 4, tell: 1, recover: 1.2, lunge: 0, cooldown: 2.2 })) };
    m.hp = m.cfg.hp;
    m.setPuppet(this.puppet);
    this.adds.push(m);
    return m;
  }

  private rise(count: number) {
    for (let i = 0; i < count; i++) {
      const s = (this.phase === 2 ? -1 : 1) * (i === 0 ? 1 : -1);
      this.makeAdd(i, CX + s * 5, CZ - 4 - i * 2);
    }
  }

  private hurt(q: PlayerState, dmg: number, x: number, z: number, move?: GraveAttack) {
    const parryable = move !== undefined && graveDefence(move, 0, false, true) === "parry";
    this.env.hurt(q, graveDamage(dmg, this.enraged), x, z, { src: DEF.id, knock: 0.8,
      unblockable: !move || !GRAVE_KING_ATTACKS[move].block, parryable, source: parryable ? { stagger: (t) => this.parry(t) } : undefined });
  }

  private think(dt: number) {
    this.speed = 0;
    if (this.fighting && this.hp <= 0) {
      this.clearAdds();
      this.go("dying", 2.7);
    }
    if (this.st === "dying" && this.time <= 0) return this.setDead();
    if (!this.fighting) return;
    this.elapsed += dt;
    if (ff("poise")) this.poise.tick(dt, this.phase);
    const foes = this.foes();
    const range = (q: PlayerState) => Math.hypot(q.x - this.x, q.z - this.z);
    const target = foes.sort((a, b) => range(a) - range(b))[0];
    if (this.st === "stalk" || this.st === "recover") {
      if (!target) return;
      if (gravePhase(this.hp, this.max) > this.phase) {
        this.phase = this.phase === 1 ? 2 : 3;
        this.hx = target.x;
        this.hz = target.z;
        this.yaw = Math.atan2(target.x - this.x, target.z - this.z);
        this.go("rite", GRAVE_KING_HAZARD.warning);
        this.env.speak(GRAVE_KING_PHASES[this.phase - 1].line);
        return;
      }
      if (!this.enraged && graveEnrages(this.hp, this.max, this.elapsed)) {
        this.go("enrage", GRAVE_KING_ENRAGE.warning);
        this.env.speak(GRAVE_KING_ENRAGE.line);
        return;
      }
    }
    switch (this.st) {
      case "intro": if (this.time <= 0) this.go("stalk"); break;
      case "stalk": {
        if (!target) break;
        const aim = wrap(Math.atan2(target.x - this.x, target.z - this.z) - this.yaw);
        this.yaw += Math.max(-dt * 3.7, Math.min(dt * 3.7, aim));
        const move = graveAttackFor(this.phase, this.seq);
        if (range(target) <= GRAVE_KING_ATTACKS[move].reach - 0.15 && Math.abs(aim) < 0.45) {
          this.seq++;
          this.move = move;
          this.go("tell", GRAVE_KING_ATTACKS[move].tell);
          this.env.speak(move === "chop" ? "Royal execution — dodge!" : move === "thrust" ? "Royal thrust — guard or parry." : "Grave cleave — guard or parry.");
        } else if (range(target) > 2.25) {
          this.speed = GRAVE_KING_PHASES[this.phase - 1].chase;
          const step = this.speed * dt;
          const next = this.env.col.resolve(this.x + Math.sin(this.yaw) * step, this.z + Math.cos(this.yaw) * step, 0.7);
          const d = Math.max(1, Math.hypot(next.x - CX, next.z - CZ) / (DEF.r - 1.3));
          this.x = CX + (next.x - CX) / d;
          this.z = CZ + (next.z - CZ) / d;
        }
        break;
      }
      case "tell": {
        if (this.time > 0) break;
        const move = GRAVE_KING_ATTACKS[this.move];
        this.go("swing", 0.4);
        if (this.env.heard(this.x, this.z, DEF.zone)) this.env.audio.swing(this.move === "chop");
        for (const q of foes) {
          const a = wrap(Math.atan2(q.x - this.x, q.z - this.z) - this.yaw);
          if (range(q) <= move.reach && Math.abs(a) <= move.half) this.hurt(q, move.damage, this.x, this.z, this.move);
          if ((this.st as State) === "stagger") break;
        }
        break;
      }
      case "rite":
        if (this.time <= 0) {
          for (const q of foes) if (Math.hypot(q.x - this.hx, q.z - this.hz) <= GRAVE_KING_HAZARD.radius) this.hurt(q, GRAVE_KING_HAZARD.damage, this.hx, this.hz);
          this.rise(graveParty(Math.max(foes.length, this.env.party?.(DEF.id) ?? 1)).adds);
          this.go("court", 7);
        }
        break;
      case "court":
        if (this.time <= 0 || !this.adds.some((m) => m.alive)) {
          this.clearAdds();
          this.go("recover", graveRecovery(this.phase, this.enraged));
        }
        break;
      case "enrage":
        if (this.time <= 0) {
          this.enraged = true;
          this.go("recover", graveRecovery(this.phase, true));
        }
        break;
      case "swing":
      case "stagger": if (this.time <= 0) this.go("recover", graveRecovery(this.phase, this.enraged)); break;
      case "recover": if (this.time <= 0) this.go("stalk"); break;
    }
  }

  update(dt: number, inArena: boolean) {
    void inArena;
    this.time = Math.max(0, this.time - dt);
    if (!this.puppet) this.think(dt);
    else if (this.net) {
      const f = Math.min(1, dt * 10);
      this.x += (this.net.x - this.x) * f;
      this.z += (this.net.z - this.z) * f;
      this.yaw += wrap(this.net.yaw - this.yaw) * f;
    }
    for (const m of this.adds) m.update(dt);
    this.present(dt);
  }

  private present(dt: number) {
    this.y = this.env.groundAt(this.x, this.z);
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw;
    const k = this.duration ? 1 - this.time / this.duration : 0;
    const attack = this.st === "tell" || this.st === "swing";
    const move = GRAVE_KING_ATTACKS[this.move];
    const at = this.st === "tell" ? 0.06 + 0.28 * k : 0.34 + 0.62 * k;
    if (this.st === "tell") this.decal?.show(1, this.x, this.y, this.z, this.yaw, move.reach, k, { half: move.half, color: move.color });
    if (this.st === "rite") this.decal?.show(0, this.hx, this.env.groundAt(this.hx, this.hz), this.hz, 0, GRAVE_KING_HAZARD.radius, k, { color: GRAVE_KING_HAZARD.color });
    if (this.st === "enrage") this.decal?.show(0, this.x, this.y, this.z, 0, 1.6, k, { color: 0xff864b });
    this.playingClip = null;
    if (this.actor) {
      this.actor.flash(this.enraged && this.fighting && Math.sin(this.env.time * TAU / 1.8) > 0.64);
      const clip = attack ? graveAttackClip(this.move, this.actor)
        : this.st === "rite" || this.st === "enrage" ? "Spellcast_Raise"
          : this.st === "court" ? "Spellcast_Shoot" : this.st === "stagger" ? "Hit_A"
            : this.st === "dying" || this.st === "dead" ? "Death_A"
              : this.speed > 0 ? "Walking_D_Skeletons" : this.fighting ? "Idle_Combat" : "Idle";
      if (clip) {
        const poseAt = attack ? at : clip === "Death_A" ? (this.st === "dead" ? 0.95 : k * 0.95)
          : clip === "Spellcast_Raise" ? k * 0.8 : clip === "Spellcast_Shoot" ? 0.72 : clip === "Hit_A" ? k * 0.8 : undefined;
        this.actor.pose(clip, dt, poseAt, 1, attack ? 25 : 10);
        this.playingClip = clip;
      }
    } else {
      this.walk += dt * this.speed * 3;
      const action: HumanAction = attack ? fallbackAttack[this.move] : this.st === "rite" || this.st === "enrage" ? "cast" : this.st === "stagger" ? "hurt" : "none";
      poseHuman(this.poser, { t: this.env.time, move: this.speed / 2.6, phase: this.walk, action, at: attack ? at : k, block: false, armed: true }, dt);
      if (this.st === "dying" || this.st === "dead") {
        const down = this.st === "dead" ? 1 : k;
        this.poser.begin(dt, 10).set("chest", down * 0.45).set("thighL", -down * 1.4).offset("hips", 0, -down * 0.42, 0);
      }
    }
  }
}

export function createGraveKing(env: BossEnv, parent: THREE.Object3D): Boss {
  return new GraveKing(env, parent);
}
