import { BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  BREADBOARD, CRUMBCARVER, CRUMBCARVER_ATTACKS, CRUMBCARVER_BONE, CRUMBCARVER_VICTORY, crumbcarverDamage,
  crumbcarverDefense, crumbcarverInArc, crumbcarverMaxHp, crumbcarverMove, crumbcarverOrders, crumbcarverSlamOutcome,
  crumbcarverSlamTarget, type CrumbcarverAttack, type CrumbcarverResult,
} from "./eliteCrumbcarverProposal";

const SEGMENTS = 16;
const ROWS = 3;
const STRIDE = SEGMENTS + 1;
const IMPACT = 0.24;
const AIM = 0.5;
type Stage = "ready" | "tell" | "impact" | "opening" | "recover" | "parried" | "dead" | "withdrawn";
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Ground = (x: number, z: number) => number;

function warningMesh() {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array((ROWS + 1) * STRIDE * 3), 3));
  const index: number[] = [];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < SEGMENTS; col++) {
    const a = row * STRIDE + col, b = a + STRIDE;
    index.push(a, b, b + 1, a, b + 1, a + 1);
  }
  geometry.setIndex(index);
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

export class EliteCrumbcarverEncounter {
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
  private targetX = 0;
  private targetZ = 0;
  private locked = false;
  private attack: CrumbcarverAttack = "jab";
  private result: CrumbcarverResult | null = null;
  private clip = "idle";
  private progress = 0;
  private readonly tell = warningMesh();
  private readonly board = new Group();
  private readonly plank = tag(new Mesh(new BoxGeometry(BREADBOARD.halfWidth * 2, 0.16, BREADBOARD.halfDepth * 2),
    new MeshBasicMaterial({ color: 0x9b572c })), "fx");
  private readonly mark = tag(new Mesh(new BoxGeometry(1.38, 0.03, 0.2), new MeshBasicMaterial({ color: 0xffe476 })), "fx");
  private readonly z = CRUMBCARVER.arena.z;

  constructor(private actor: ModelActor, parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = crumbcarverMaxHp(party);
    actor.root.position.set(x, ground(x, this.z) + actor.root.position.y, this.z);
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    const bx = x + BREADBOARD.dx, bz = this.z + BREADBOARD.dz;
    this.board.position.set(bx, ground(bx, bz) + 0.19, bz);
    this.mark.position.y = 0.09;
    this.board.add(this.plank, this.mark);
    parent.add(tag(actor.root, "actor"), this.tell, this.board);
    this.enter("ready", 0.7);
    announce(CRUMBCARVER.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(CRUMBCARVER_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      attack: this.attack, result: this.result, clip: this.clip, yaw: this.yaw, progress: this.progress, locked: this.locked,
      targetX: this.targetX, targetZ: this.targetZ, boardTilt: this.board.rotation.x, joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    if (!crumbcarverInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: range + 0.8, angle: heavy ? 1.1 : 0.8 })) return false;
    return this.damage(crumbcarverDamage(heavy ? 24 : 15, this.stage === "opening"));
  }

  hit(amount: number) { return this.damage(crumbcarverDamage(amount, false)); }

  private damage(amount: number) {
    if (!this.active || !amount) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp === 0) {
      this.enter("dead");
      this.announce(CRUMBCARVER_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.tell.visible = stage === "tell" || stage === "impact";
    this.board.visible = this.active;
  }

  private aim(p: Readonly<Fighter>) {
    const dx = p.x - this.x, dz = p.z - this.z;
    if (dx || dz) this.yaw = Math.atan2(dx, dz);
    const attack = this.attack;
    if (attack === "slam") {
      const target = crumbcarverSlamTarget(dx, dz);
      this.targetX = target.dx;
      this.targetZ = target.dz;
    }
    const slam = attack === "slam";
    const angle = slam ? Math.PI : CRUMBCARVER_ATTACKS[attack].angle;
    const reach = slam ? CRUMBCARVER_ATTACKS.slam.radius : CRUMBCARVER_ATTACKS[attack].reach;
    const cx = this.x + (slam ? this.targetX : 0), cz = this.z + (slam ? this.targetZ : 0);
    const positions = this.tell.geometry.getAttribute("position");
    for (let col = 0; col <= SEGMENTS; col++) {
      const heading = this.yaw + angle * (2 * col / SEGMENTS - 1);
      const dx = Math.sin(heading), dz = Math.cos(heading);
      for (let row = 0; row <= ROWS; row++) {
        const r = reach * row / ROWS, x = cx + r * dx, z = cz + r * dz;
        positions.setXYZ(row * STRIDE + col, x, this.ground(x, z) + 0.12, z);
      }
    }
    positions.needsUpdate = true;
  }

  private defend(p: Readonly<Fighter>, scale: number) {
    const facing = crumbcarverInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: Infinity, angle: 1.4 });
    const defense = crumbcarverDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
    this.result = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(CRUMBCARVER_ATTACKS[this.attack].damage * scale * defense.multiplier));
    if (this.vitality === 0) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    }
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    const orders = crumbcarverOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "tell" && this.attack === "slam" && !this.locked) {
      this.aim(p);
      if (this.left <= CRUMBCARVER_ATTACKS.slam.tell - AIM) {
        this.locked = true;
        this.tell.material.color.setHex(0xff8844);
        this.announce("Slam locked — sidestep the landing mark!");
      }
    }
    if (this.left > 0) return;
    if (this.stage === "tell") {
      this.tell.material.color.setHex(0xff6342);
      this.enter("impact", IMPACT);
      if (this.attack === "slam") {
        const outcome = crumbcarverSlamOutcome(this.targetX, this.targetZ, p.x - this.x, p.z - this.z);
        if (outcome === "contact") this.defend(p, orders.damageScale);
        else this.result = outcome;
      } else if (crumbcarverInArc(p.x - this.x, p.z - this.z, this.yaw, CRUMBCARVER_ATTACKS[this.attack])) {
        this.defend(p, orders.damageScale);
      } else this.result = "miss";
    } else if (this.stage === "impact") {
      if (this.result === "flipped") {
        this.enter("opening", BREADBOARD.opening);
        this.announce("Board tipped — Crumbcarver off balance! 1.5× melee damage.");
      } else if (this.result === "parried") {
        this.enter("parried", 1.2);
        this.announce("Parried — Crumbcarver reels!");
      } else this.enter("recover", orders.recovery);
    } else if (this.phase !== orders.phase || this.enraged !== orders.enraged) {
      if (this.phase !== orders.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.enter("ready", 0.72);
      this.announce(this.enraged ? "Enraged — Crumbcarver hits harder." : "Phase 2 — more frequent Board Flips.");
    } else {
      this.attack = crumbcarverMove(this.phase, this.turn++);
      this.result = null;
      this.locked = this.attack !== "slam";
      this.aim(p);
      this.tell.material.color.setHex(this.attack === "slam" ? 0xffc75a : 0xffdf8a);
      this.enter("tell", CRUMBCARVER_ATTACKS[this.attack].tell);
      this.announce(CRUMBCARVER_ATTACKS[this.attack].call);
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    const opening = this.stage === "opening";
    const tilt = opening ? Math.min(1, (BREADBOARD.opening - this.left) * 8) * Math.min(1, this.left * 5) : 0;
    this.board.rotation.x = tilt * 0.68;
    this.actor.root.rotation.set(0, this.yaw, tilt * -0.35);
    let clip = "idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact") {
      const warning = this.stage === "tell";
      const f = 1 - this.left / (warning ? CRUMBCARVER_ATTACKS[this.attack].tell : IMPACT);
      this.tell.material.opacity = warning ? 0.5 + f * 0.28 : 0.9 - f * 0.35;
      clip = "attack";
      at = warning ? 0.02 + f * 0.48 : 0.5 + f * 0.49;
    } else if (this.stage === "dead") {
      clip = "dead";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    for (const mesh of [this.tell, this.plank, this.mark]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.tell.removeFromParent();
    this.board.removeFromParent();
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadCrumbcarverActor() {
  const actor = new ModelActor(await loadGobkit(CRUMBCARVER.model), 1);
  groundActor(actor, 1.95);
  return actor;
}
