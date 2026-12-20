import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  RAKEWIND, RAKEWIND_ATTACKS, RAKEWIND_POSE_BONE, RAKEWIND_VICTORY, WINDMILL_TURN,
  rakewindDamage, rakewindDefense, rakewindInArc, rakewindInTurn, rakewindLaneYaw, rakewindMaxHp,
  rakewindMove, rakewindOrders, rakewindTurnYaw, type RakewindAttack, type RakewindResult,
} from "./eliteRakewindProposal";

const SEGMENTS = 12;
const ROWS = 4;
const STRIDE = SEGMENTS + 1;
const VERTICES = (ROWS + 1) * STRIDE;
const IMPACT = 0.22;
type Stage = "ready" | "tell" | "impact" | "sweep" | "opening" | "recover" | "parried" | "dead" | "withdrawn";
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Ground = (x: number, z: number) => number;

function tellSurface() {
  const geometry = new BufferGeometry();
  const indices: number[] = [];
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(WINDMILL_TURN.lanes * VERTICES * 3), 3));
  for (let lane = 0; lane < WINDMILL_TURN.lanes; lane++) {
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < SEGMENTS; col++) {
      const a = lane * VERTICES + row * STRIDE + col, b = a + STRIDE;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  geometry.setIndex(indices);
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

export class EliteRakewindEncounter {
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.7;
  private clock = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private turn = 0;
  private startYaw = 0;
  private yaw = 0;
  private turnElapsed = 0;
  private turnSpeed = 0;
  private attack: RakewindAttack = "thrust";
  private clip = "Idle";
  private progress = 0;
  private result: RakewindResult | null = null;
  private readonly tell = tellSurface();
  private readonly z = RAKEWIND.arena.z;

  constructor(private actor: ModelActor, parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = rakewindMaxHp(party);
    actor.root.position.set(x, ground(x, this.z) + actor.root.position.y, this.z);
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    parent.add(tag(actor.root, "actor"), this.tell);
    this.enter("ready", 0.7);
    announce(RAKEWIND.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(RAKEWIND_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      attack: this.attack, result: this.result, clip: this.clip, yaw: this.yaw, progress: this.progress,
      lanes: this.tell.visible ? (this.attack === "turn" ? WINDMILL_TURN.lanes : 1) : 0,
      joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    if (!rakewindInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: range + 0.8, angle: heavy ? 1.1 : 0.8 })) return false;
    return this.damage(rakewindDamage(heavy ? 24 : 15, this.stage === "opening"));
  }

  hit(damage: number) {
    return this.damage(rakewindDamage(damage, false));
  }

  private damage(damage: number) {
    if (!this.active || !damage) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(RAKEWIND_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.tell.visible = stage === "tell" || stage === "impact" || stage === "sweep";
  }

  private drawLanes() {
    const { angle, reach } = RAKEWIND_ATTACKS[this.attack];
    const count = this.attack === "turn" ? WINDMILL_TURN.lanes : 1;
    const pos = this.tell.geometry.getAttribute("position");
    for (let lane = 0; lane < count; lane++) {
      const center = rakewindLaneYaw(this.yaw, lane);
      for (let col = 0; col <= SEGMENTS; col++) {
        const heading = center + angle * (2 * col / SEGMENTS - 1);
        const dx = Math.sin(heading), dz = Math.cos(heading);
        for (let row = 0; row <= ROWS; row++) {
          const r = reach * row / ROWS;
          const x = this.x + r * dx, z = this.z + r * dz;
          pos.setXYZ(lane * VERTICES + row * STRIDE + col, x, this.ground(x, z) + 0.14, z);
        }
      }
    }
    this.tell.geometry.setDrawRange(0, count * ROWS * SEGMENTS * 6);
    pos.needsUpdate = true;
  }

  private aim(attack: RakewindAttack, p: Readonly<Fighter>, speed: number) {
    this.attack = attack;
    this.result = null;
    this.startYaw = this.yaw = Math.atan2(p.x - this.x, p.z - this.z);
    this.turnElapsed = 0;
    this.turnSpeed = speed;
    this.drawLanes();
    this.tell.material.color.setHex(attack === "turn" ? 0xffc056 : 0xffe086);
    this.enter("tell", RAKEWIND_ATTACKS[attack].tell);
    this.announce(RAKEWIND_ATTACKS[attack].call);
  }

  private defend(p: Readonly<Fighter>, damageScale: number) {
    const facing = rakewindInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: Infinity, angle: 1.4 });
    const defense = rakewindDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
    this.result = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(RAKEWIND_ATTACKS[this.attack].damage * damageScale * defense.multiplier));
    if (this.vitality > 0) return;
    this.enter("withdrawn");
    this.announce("Sparring ended — your character and rewards are unchanged.");
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    const orders = rakewindOrders(this.hp, this.maxHp, this.clock);
    if (this.attack === "turn" && (this.stage === "tell" || this.stage === "sweep")) {
      this.turnElapsed += dt;
      this.yaw = rakewindTurnYaw(this.startYaw, this.turnElapsed, this.turnSpeed);
      this.drawLanes();
    }
    if (this.stage === "sweep") {
      if (this.result === null && rakewindInTurn(p.x - this.x, p.z - this.z, this.yaw)) this.defend(p, orders.damageScale);
      if (this.active && this.left <= 0) {
        this.result ??= "clear";
        this.enter("opening", WINDMILL_TURN.opening);
        this.announce("Windmill Turn spent — 1.5× melee damage!");
      }
    } else if (this.left > 0) return;
    else if (this.stage === "tell") {
      if (this.attack === "turn") {
        this.tell.material.color.setHex(0xff8344);
        this.enter("sweep", WINDMILL_TURN.duration);
        if (rakewindInTurn(p.x - this.x, p.z - this.z, this.yaw)) this.defend(p, orders.damageScale);
      } else {
        this.enter("impact", IMPACT);
        this.result = "miss";
        if (rakewindInArc(p.x - this.x, p.z - this.z, this.yaw, RAKEWIND_ATTACKS[this.attack])) this.defend(p, orders.damageScale);
      }
    } else if (this.stage === "impact") {
      if (this.result === "parried") {
        this.enter("parried", 1.2);
        this.announce("Parried — Rakewind is open!");
      } else this.enter("recover", orders.recovery);
    } else if (this.phase !== orders.phase || this.enraged !== orders.enraged) {
      if (this.phase !== orders.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Rakewind turns faster." : "Phase 2 — Windmill Turn comes faster.");
      this.enter("ready", 0.65);
    } else this.aim(rakewindMove(this.phase, this.turn++), p, orders.turnSpeed);
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact" || this.stage === "sweep") {
      const warning = this.stage === "tell";
      const attack = RAKEWIND_ATTACKS[this.attack];
      const f = 1 - this.left / (warning ? attack.tell : IMPACT);
      this.tell.material.opacity = this.stage === "sweep" ? 0.82 : warning ? 0.5 + f * 0.25 : 0.92 - f * 0.4;
      clip = attack.clip;
      at = this.attack === "turn" ? Math.min(0.98, 0.06 + 0.9 * this.turnElapsed / (attack.tell + WINDMILL_TURN.duration))
        : warning ? 0.06 + f * 0.47 : 0.53 + f * 0.45;
    } else if (this.stage === "parried" || this.stage === "dead") {
      clip = this.stage === "dead" ? "Death" : "Hit";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.root.rotation.y = this.yaw;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    this.tell.removeFromParent();
    this.tell.geometry.dispose();
    this.tell.material.dispose();
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadRakewindActor() {
  const actor = new ModelActor(await loadGobkit(RAKEWIND.model), 1);
  groundActor(actor, 2.15);
  return actor;
}
