import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  FIXED_GUARD, PINFOLD, PINFOLD_ATTACKS, PINFOLD_BONE, PINFOLD_VICTORY, pinfoldDamage, pinfoldDefense,
  pinfoldGuardContact, pinfoldInArc, pinfoldMaxHp, pinfoldMove, pinfoldOrders, type PinfoldAttack, type PinfoldDefense,
} from "./elitePinfoldProposal";

const SEGMENTS = 14;
const ROWS = 3;
const STRIDE = SEGMENTS + 1;
const IMPACT = 0.22;
type Stage = "ready" | "tell" | "impact" | "challenge" | "locked" | "broken" | "recover" | "parried" | "dead" | "withdrawn";
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Ground = (x: number, z: number) => number;

function warningMesh() {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array((ROWS + 1) * STRIDE * 3), 3));
  const indices: number[] = [];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < SEGMENTS; col++) {
    const a = row * STRIDE + col, b = a + STRIDE;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
  }
  geometry.setIndex(indices);
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

export class ElitePinfoldEncounter {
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
  private attack: PinfoldAttack = "jab";
  private result: PinfoldDefense | "miss" | "locked" | "broken" | null = null;
  private clip = "Idle";
  private progress = 0;
  private readonly tell = warningMesh();
  private readonly z = PINFOLD.arena.z;

  constructor(private actor: ModelActor, parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = pinfoldMaxHp(party);
    actor.root.position.set(x, ground(x, this.z) + actor.root.position.y, this.z);
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    parent.add(tag(actor.root, "actor"), this.tell);
    this.enter("ready", 0.7);
    announce(PINFOLD.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(PINFOLD_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      attack: this.attack, result: this.result, clip: this.clip, yaw: this.yaw, progress: this.progress,
      rearMarked: this.stage === "locked" && this.tell.visible, joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    const dx = p.x - this.x, dz = p.z - this.z;
    if (!this.active || !pinfoldInArc(-dx, -dz, p.yaw, { reach: range + 0.8, angle: heavy ? 1.1 : 0.8 })) return false;
    const damage = heavy ? 24 : 15;
    if (this.stage !== "challenge" && this.stage !== "locked") return this.damage(pinfoldDamage(damage, false));
    const contact = pinfoldGuardContact(dx, dz, this.yaw, this.stage === "locked");
    if (contact === "lock") {
      this.result = "locked";
      this.enter("locked", pinfoldOrders(this.hp, this.maxHp, this.clock).lock);
      this.drawArc(this.yaw + Math.PI, FIXED_GUARD.rear, 3.2, 0.65);
      this.tell.material.color.setHex(0x73f2a2);
      this.announce("Shield locked — circle behind and strike the green opening!");
      return true;
    }
    if (contact === "break") {
      this.result = "broken";
      this.enter("broken", FIXED_GUARD.stagger);
      this.announce("Guard broken — rear strike deals 1.5× melee damage!");
      return this.damage(pinfoldDamage(damage, true));
    }
    return false;
  }

  hit(amount: number) { return this.damage(pinfoldDamage(amount, false)); }

  private damage(amount: number) {
    if (!this.active || !amount) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp === 0) {
      this.enter("dead");
      this.announce(PINFOLD_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.tell.visible = stage === "tell" || stage === "impact" || stage === "challenge" || stage === "locked";
  }

  private drawArc(yaw: number, angle: number, reach: number, inner = 0) {
    const pos = this.tell.geometry.getAttribute("position");
    for (let col = 0; col <= SEGMENTS; col++) {
      const heading = yaw + angle * (2 * col / SEGMENTS - 1);
      const dx = Math.sin(heading), dz = Math.cos(heading);
      for (let row = 0; row <= ROWS; row++) {
        const r = inner + (reach - inner) * row / ROWS;
        const x = this.x + r * dx, z = this.z + r * dz;
        pos.setXYZ(row * STRIDE + col, x, this.ground(x, z) + 0.12, z);
      }
    }
    pos.needsUpdate = true;
  }

  private face(p: Readonly<Fighter>) {
    if (p.x !== this.x || p.z !== this.z) this.yaw = Math.atan2(p.x - this.x, p.z - this.z);
  }

  private telegraph(attack: PinfoldAttack) {
    this.attack = attack;
    this.result = null;
    const { angle, reach, tell, call } = PINFOLD_ATTACKS[attack];
    this.drawArc(this.yaw, angle, reach);
    this.tell.material.color.setHex(0xffd981);
    this.enter("tell", tell);
    this.announce(call);
  }

  private defend(p: Readonly<Fighter>, scale: number) {
    const facing = pinfoldInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: Infinity, angle: 1.4 });
    const defense = pinfoldDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
    this.result = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(PINFOLD_ATTACKS[this.attack].damage * scale * defense.multiplier));
    if (this.vitality === 0) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    }
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    const order = pinfoldOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "challenge") {
      const yaw = this.yaw;
      this.face(p);
      if (yaw !== this.yaw) this.drawArc(this.yaw, FIXED_GUARD.front, 2.45, 0.55);
    }
    if (this.left > 0) return;
    if (this.stage === "tell") {
      this.tell.material.color.setHex(0xff7545);
      this.enter("impact", IMPACT);
      if (pinfoldInArc(p.x - this.x, p.z - this.z, this.yaw, PINFOLD_ATTACKS[this.attack])) this.defend(p, order.damageScale);
      else this.result = "miss";
    } else if (this.stage === "impact") {
      if (this.result === "parried") {
        this.enter("parried", 1.2);
        this.announce("Parried — Pinfold reels!");
      } else this.enter("recover", order.recovery);
    } else if (this.stage === "challenge" || this.stage === "locked") {
      this.telegraph("bash");
    } else if (this.phase !== order.phase || this.enraged !== order.enraged) {
      if (this.phase !== order.phase) this.turn = 0;
      this.phase = order.phase;
      this.enraged = order.enraged;
      this.enter("ready", 0.7);
      this.announce(this.enraged ? "Enraged — shorter locks and harder hits." : "Phase 2 — Fixed Guard comes faster.");
    } else {
      const move = pinfoldMove(this.phase, this.turn++);
      this.face(p);
      if (move !== "guard") this.telegraph(move);
      else {
        this.result = null;
        this.drawArc(this.yaw, FIXED_GUARD.front, 2.45, 0.55);
        this.tell.material.color.setHex(0x80caff);
        this.enter("challenge", FIXED_GUARD.challenge);
        this.announce("Fixed Guard — strike the front to lock the shield!");
      }
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact") {
      const warning = this.stage === "tell", attack = PINFOLD_ATTACKS[this.attack];
      const f = 1 - this.left / (warning ? attack.tell : IMPACT);
      this.tell.material.opacity = warning ? 0.55 + f * 0.22 : 0.9 - f * 0.4;
      clip = attack.clip;
      at = warning ? 0.06 + f * 0.47 : 0.53 + f * 0.45;
    } else if (this.stage === "challenge" || this.stage === "locked") {
      this.tell.material.opacity = this.stage === "locked" ? 0.86 : 0.62;
      clip = "Special";
      at = 0.26;
    } else if (this.stage === "broken" || this.stage === "parried" || this.stage === "dead") {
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

export async function loadPinfoldActor() {
  const actor = new ModelActor(await loadGobkit(PINFOLD.model), 1);
  groundActor(actor, 2.17);
  return actor;
}
