import { BufferAttribute, BufferGeometry, DoubleSide, IcosahedronGeometry, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  GRAVETITHE, GRAVETITHE_ATTACKS, GRAVETITHE_POSE_BONE, GRAVETITHE_VICTORY, RETURNED_TITHE,
  gravetitheContact, gravetitheDamage, gravetitheDefense, gravetitheInArc, gravetitheMaxHp,
  gravetitheMove, gravetitheOrders, type GravetitheAttack, type GravetitheResult,
} from "./eliteGravetitheProposal";

const SEGMENTS = 20;
const ROWS = 5;
const IMPACT = 0.24;
const LAUNCH = 0.65;
const ASH = 0xffa55c;
const RETURN = 0x98f2ed;
type Stage = "ready" | "tell" | "impact" | "outgoing" | "returning" | "recover" | "staggered" | "parried" | "dead" | "withdrawn";
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Ground = (x: number, z: number) => number;

function tellSurface() {
  const geometry = new BufferGeometry();
  const stride = SEGMENTS + 1;
  const indices: number[] = [];
  geometry.setAttribute("position", new BufferAttribute(new Float32Array((ROWS + 1) * stride * 3), 3));
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < SEGMENTS; col++) {
    const a = row * stride + col, b = a + stride;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
  }
  geometry.setIndex(indices);
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

export class EliteGravetitheEncounter {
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
  private attack: GravetitheAttack = "jab";
  private clip = "Idle";
  private progress = 0;
  private result: GravetitheResult | null = null;
  private travel = LAUNCH;
  private readonly tell = tellSurface();
  private readonly ash = tag(new Mesh(new IcosahedronGeometry(0.37, 0), new MeshBasicMaterial({ color: ASH })), "fx");
  private readonly z = GRAVETITHE.arena.z;

  constructor(private actor: ModelActor, parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = gravetitheMaxHp(party);
    actor.root.position.set(x, ground(x, this.z) + actor.root.position.y, this.z);
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    parent.add(tag(actor.root, "actor"), this.tell, this.ash);
    this.enter("ready", 0.7);
    announce(GRAVETITHE.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(GRAVETITHE_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      attack: this.attack, result: this.result, tell: this.tell.visible, clip: this.clip, yaw: this.yaw, progress: this.progress,
      projectile: this.ash.visible ? { x: this.ash.position.x, z: this.ash.position.z, travel: this.travel } : null,
      joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    if (!gravetitheInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: range + 0.8, angle: heavy ? 1.1 : 0.8 })) return false;
    return this.damage(gravetitheDamage(heavy ? 24 : 15, this.stage === "staggered"));
  }

  hit(damage: number) {
    return this.damage(gravetitheDamage(damage, false));
  }

  private damage(damage: number) {
    if (!this.active || !damage) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(GRAVETITHE_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.tell.visible = stage === "tell" || stage === "impact";
    this.ash.visible = stage === "outgoing" || stage === "returning";
    this.ash.material.color.setHex(stage === "returning" ? RETURN : ASH);
  }

  private aim(attack: GravetitheAttack, p: Readonly<Fighter>) {
    this.attack = attack;
    this.result = null;
    this.yaw = Math.atan2(p.x - this.x, p.z - this.z);
    const { angle, reach, tell, call } = GRAVETITHE_ATTACKS[attack];
    const pos = this.tell.geometry.getAttribute("position");
    for (let row = 0; row <= ROWS; row++) for (let col = 0; col <= SEGMENTS; col++) {
      const across = 2 * col / SEGMENTS - 1;
      const heading = this.yaw + angle * across;
      const r = reach * row / ROWS;
      const offset = attack === "tithe" ? across * RETURNED_TITHE.radius : 0;
      const x = this.x + r * Math.sin(heading) + offset * Math.cos(this.yaw);
      const z = this.z + r * Math.cos(heading) - offset * Math.sin(this.yaw);
      pos.setXYZ(row * (SEGMENTS + 1) + col, x, this.ground(x, z) + 0.13, z);
    }
    pos.needsUpdate = true;
    this.tell.material.color.setHex(attack === "tithe" ? ASH : 0xffdd77);
    this.enter("tell", tell);
    this.announce(call);
  }

  private defend(p: Readonly<Fighter>, damageScale: number) {
    const facing = gravetitheInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: Infinity, angle: 1.4 });
    const defense = gravetitheDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
    this.result = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(GRAVETITHE_ATTACKS[this.attack].damage * damageScale * defense.multiplier));
    if (this.vitality > 0) return true;
    this.enter("withdrawn");
    this.announce("Sparring ended — your character and rewards are unchanged.");
    return false;
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    const orders = gravetitheOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "outgoing") {
      const next = Math.min(RETURNED_TITHE.reach, this.travel + dt * RETURNED_TITHE.speed);
      const contact = gravetitheContact(p.x - this.x, p.z - this.z, this.yaw, this.travel, next);
      if (contact !== null) {
        this.travel = contact;
        if (!this.defend(p, orders.damageScale)) return;
        if (this.result === "reflected") {
          this.enter("returning");
          this.announce("Parried — the ash is returning!");
        } else this.enter("recover", orders.recovery);
      } else {
        this.travel = next;
        if (next >= RETURNED_TITHE.reach) {
          this.result = "miss";
          this.enter("recover", orders.recovery);
        }
      }
    } else if (this.stage === "returning") {
      this.travel -= dt * RETURNED_TITHE.returnSpeed;
      if (this.travel <= LAUNCH) {
        this.enter("staggered", RETURNED_TITHE.opening);
        this.announce("Returned Tithe staggered Gravetithe — 1.5× melee damage!");
      }
    } else if (this.left > 0) return;
    else if (this.stage === "tell") {
      if (this.attack === "tithe") {
        this.travel = LAUNCH;
        this.enter("outgoing");
      } else {
        this.enter("impact", IMPACT);
        this.result = "miss";
        if (gravetitheInArc(p.x - this.x, p.z - this.z, this.yaw, GRAVETITHE_ATTACKS[this.attack])) this.defend(p, orders.damageScale);
      }
    } else if (this.stage === "impact") {
      if (this.result === "parried") {
        this.enter("parried", 1.4);
        this.announce("Parried — Gravetithe is open!");
      } else this.enter("recover", orders.recovery);
    } else if (this.phase !== orders.phase || this.enraged !== orders.enraged) {
      if (this.phase !== orders.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Gravetithe recovers faster." : "Phase 2 — more Returned Tithe casts.");
      this.enter("ready", 0.65);
    } else this.aim(gravetitheMove(this.phase, this.turn++), p);
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact") {
      const warning = this.stage === "tell";
      const attack = GRAVETITHE_ATTACKS[this.attack];
      const f = 1 - this.left / (warning ? attack.tell : IMPACT);
      this.tell.material.opacity = warning ? 0.48 + f * 0.24 : 0.92 - f * 0.4;
      clip = attack.clip;
      at = warning ? 0.05 + f * 0.48 : 0.53 + f * 0.46;
    } else if (this.ash.visible) {
      const x = this.x + this.travel * Math.sin(this.yaw), z = this.z + this.travel * Math.cos(this.yaw);
      this.ash.position.set(x, this.ground(x, z) + 1.1, z);
      this.ash.rotation.set(this.clock * 6, this.clock * 4, 0);
      clip = "Special";
      at = this.clip === clip ? Math.min(0.98, this.progress + dt / this.actor.duration(clip)) : 0.54;
    } else if (this.stage === "staggered" || this.stage === "parried" || this.stage === "dead") {
      clip = this.stage === "dead" ? "Death" : "Hit";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.root.rotation.y = this.yaw;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    for (const mesh of [this.tell, this.ash]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadGravetitheActor() {
  const actor = new ModelActor(await loadGobkit(GRAVETITHE.model), 1);
  groundActor(actor, 2.12);
  return actor;
}
