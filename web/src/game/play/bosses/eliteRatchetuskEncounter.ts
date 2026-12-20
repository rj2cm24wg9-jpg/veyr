import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  RATCHET_RESET, RATCHETUSK, RATCHETUSK_ATTACKS, RATCHETUSK_POSE_BONE, RATCHETUSK_VICTORY,
  ratchetuskDamage, ratchetuskDefense, ratchetuskInArc, ratchetuskJammed, ratchetuskMaxHp, ratchetuskMove,
  ratchetuskOrders, type RatchetuskAttack, type RatchetuskResult,
} from "./eliteRatchetuskProposal";

const SEGMENTS = 24;
const ROWS = 4;
const IMPACT = 0.24;
type Stage = "ready" | "tell" | "impact" | "recover" | "jammed" | "parried" | "dead" | "withdrawn";
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Ground = (x: number, z: number) => number;

function tellArc() {
  const geometry = new BufferGeometry();
  const indices: number[] = [];
  geometry.setAttribute("position", new BufferAttribute(new Float32Array((1 + ROWS * (SEGMENTS + 1)) * 3), 3));
  for (let i = 1; i <= SEGMENTS; i++) indices.push(0, i, i + 1);
  for (let row = 1; row < ROWS; row++) for (let col = 0; col < SEGMENTS; col++) {
    const i = 1 + (row - 1) * (SEGMENTS + 1) + col;
    const j = i + SEGMENTS + 1;
    indices.push(i, j, j + 1, i, j + 1, i + 1);
  }
  geometry.setIndex(indices);
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

export class EliteRatchetuskEncounter {
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.7;
  private clock = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private turn = 0;
  private yaw = 0;
  private attack: RatchetuskAttack = "jab";
  private clip = "Idle";
  private progress = 0;
  private result: RatchetuskResult | null = null;
  private firstBeat: RatchetuskResult | null = null;
  private readonly arc = tellArc();
  private readonly z = RATCHETUSK.arena.z;

  constructor(private actor: ModelActor, parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = ratchetuskMaxHp(party);
    actor.root.position.set(x, ground(x, this.z) + actor.root.position.y, this.z);
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    parent.add(tag(actor.root, "actor"), this.arc);
    this.enter("ready", 0.7);
    announce(RATCHETUSK.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(RATCHETUSK_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      attack: this.attack, firstBeat: this.firstBeat, result: this.result, arc: this.arc.visible, clip: this.clip,
      yaw: this.yaw, progress: this.progress, joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    if (!ratchetuskInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: range + 0.8, angle: heavy ? 1.1 : 0.8 })) return false;
    return this.damage(ratchetuskDamage(heavy ? 24 : 15, this.stage === "jammed"));
  }

  hit(damage: number) {
    return this.damage(ratchetuskDamage(damage, false));
  }

  private damage(damage: number) {
    if (!this.active || !damage) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(RATCHETUSK_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.arc.visible = stage === "tell" || stage === "impact";
  }

  private aim(attack: RatchetuskAttack, p: Readonly<Fighter>) {
    this.attack = attack;
    this.result = null;
    this.yaw = Math.atan2(p.x - this.x, p.z - this.z);
    const { angle, reach, tell, call } = RATCHETUSK_ATTACKS[attack];
    const pos = this.arc.geometry.getAttribute("position");
    pos.setXYZ(0, this.x, this.ground(this.x, this.z) + 0.12, this.z);
    for (let row = 1; row <= ROWS; row++) for (let i = 0; i <= SEGMENTS; i++) {
      const heading = this.yaw + angle * (2 * i / SEGMENTS - 1);
      const r = reach * row / ROWS;
      const x = this.x + r * Math.sin(heading), z = this.z + r * Math.cos(heading);
      pos.setXYZ(1 + (row - 1) * (SEGMENTS + 1) + i, x, this.ground(x, z) + 0.12, z);
    }
    pos.needsUpdate = true;
    this.arc.material.color.setHex(attack === "chain2" ? 0xff975a : 0xffdd77);
    this.enter("tell", tell);
    this.announce(call);
  }

  private impact(p: Readonly<Fighter>, damageScale: number) {
    const attack = RATCHETUSK_ATTACKS[this.attack];
    const dx = p.x - this.x, dz = p.z - this.z;
    this.enter("impact", IMPACT);
    this.result = "miss";
    if (ratchetuskInArc(dx, dz, this.yaw, attack)) {
      const facing = ratchetuskInArc(-dx, -dz, p.yaw, { reach: Infinity, angle: 1.4 });
      const defense = ratchetuskDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
      this.result = defense.result;
      this.vitality = Math.max(0, this.vitality - Math.round(attack.damage * damageScale * defense.multiplier));
    }
    if (this.attack === "chain1") this.firstBeat = this.result;
    if (!this.vitality) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    }
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    if (this.left > 0) return;
    const orders = ratchetuskOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "tell") this.impact(p, orders.damageScale);
    else if (this.stage === "impact") {
      if (this.attack === "chain1") this.aim("chain2", p);
      else if (this.attack === "chain2" && this.result && ratchetuskJammed(this.firstBeat, this.result)) {
        this.enter("jammed", RATCHET_RESET.opening);
        this.announce("Ratchet jammed — 1.5× melee damage!");
      } else if (this.result === "parried") {
        this.enter("parried", 1.45);
        this.announce("Parried — Ratchetusk is open!");
      } else this.enter("recover", orders.recovery);
    } else if (this.phase !== orders.phase || this.enraged !== orders.enraged) {
      if (this.phase !== orders.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Ratchetusk recovers faster." : "Phase 2 — Ratchet Reset comes more often.");
      this.enter("ready", 0.65);
    } else {
      this.firstBeat = null;
      this.aim(ratchetuskMove(this.phase, this.turn++), p);
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact") {
      const warning = this.stage === "tell";
      const attack = RATCHETUSK_ATTACKS[this.attack];
      const f = 1 - this.left / (warning ? attack.tell : IMPACT);
      this.arc.material.opacity = warning ? 0.48 + f * 0.24 : 0.92 - f * 0.4;
      clip = attack.clip;
      at = warning ? 0.05 + f * 0.4 : 0.45 + f * 0.54;
    } else if (this.stage === "jammed" || this.stage === "parried" || this.stage === "dead") {
      clip = this.stage === "dead" ? "Death" : "Hit";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.root.rotation.y = this.yaw;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    this.arc.removeFromParent();
    this.arc.geometry.dispose();
    this.arc.material.dispose();
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadRatchetuskActor() {
  const actor = new ModelActor(await loadGobkit(RATCHETUSK.model), 1);
  groundActor(actor, 2.15);
  return actor;
}
