import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  CLOVERJACK, CLOVERJACK_BONE, CLOVERJACK_VICTORY, CROSSWIND, MEADOW_CUT, cloverjackDamage, cloverjackDefense,
  cloverjackMaxHp, cloverjackMove, cloverjackOrders, crosswindClear, crosswindOutcome, inCloverjackLane,
} from "./eliteCloverjackProposal";

const SEGMENTS = 8;
const TRAIL = new Color(0xa4b8eb);
const FOOT = new Color(0xffd26b);
const DANGER = new Color(0xff774e);
const RETURN = 0.46;
type Stage = "ready" | "tell" | "dash" | "opening" | "recover" | "return" | "parried" | "dead" | "withdrawn";
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Ground = (x: number, z: number) => number;

function warningMesh() {
  const geometry = new BufferGeometry();
  const n = (3 * SEGMENTS + 2) * 6;
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(n * 3), 3));
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({
    side: DoubleSide, vertexColors: true, transparent: true, opacity: 0.76, depthWrite: false, forceSinglePass: true,
  })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

export class EliteCloverjackEncounter {
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.65;
  private duration = 0.65;
  private clock = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private turn = 0;
  private yaw = 0;
  private move: "cut" | "crosswind" = "cut";
  private offset = 0;
  private inside = false;
  private dodgeCleared = false;
  private result: string | null = null;
  private clip = "Idle";
  private progress = 0;
  private readonly warning = warningMesh();
  private readonly z = CLOVERJACK.arena.z;
  private readonly lift: number;

  constructor(private actor: ModelActor, parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = cloverjackMaxHp(party);
    this.lift = actor.root.position.y;
    this.placeActor();
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    parent.add(tag(actor.root, "actor"), this.warning);
    this.warning.visible = false;
    announce(CLOVERJACK.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }
  private get actorX() { return this.x + Math.sin(this.yaw) * this.offset; }
  private get actorZ() { return this.z + Math.cos(this.yaw) * this.offset; }

  inspect() {
    const joint = this.actor.node(CLOVERJACK_BONE);
    joint?.updateWorldMatrix(true, false);
    return {
      stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      move: this.move, yaw: this.yaw, clip: this.clip, progress: this.progress, joint: joint?.matrixWorld.toArray(),
      result: this.result, dodgeCleared: this.dodgeCleared, x: this.actorX, z: this.actorZ,
      trails: !this.warning.visible ? 0 : this.stage === "tell" && this.move === "crosswind" ? CROSSWIND.offsets.length : 1,
      footMarked: this.stage === "tell" && this.move === "crosswind",
    };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    const dx = this.actorX - p.x, dz = this.actorZ - p.z, distance = Math.hypot(dx, dz);
    if (!this.active || distance > range + 0.8 || (distance > 0
      && (Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / distance < Math.cos(heavy ? 1.1 : 0.8))) return false;
    return this.hit(heavy ? 24 : 15, this.stage === "opening");
  }

  hit(amount: number, opening = false) {
    const damage = cloverjackDamage(amount, opening);
    if (!this.active || !damage) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(CLOVERJACK_VICTORY);
    }
    return true;
  }

  private placeActor() {
    const x = this.actorX, z = this.actorZ;
    this.actor.root.position.set(x, this.ground(x, z) + this.lift, z);
    this.actor.root.rotation.y = this.yaw;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = this.duration = duration;
    this.warning.visible = stage === "tell" || stage === "dash";
  }

  private paint(crosswind: boolean, live: boolean) {
    const pos = this.warning.geometry.getAttribute("position"), colors = this.warning.geometry.getAttribute("color");
    let i = 0;
    const rect = (yaw: number, a: number, b: number, center: number, width: number, color: Color) => {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      const point = (d: number, w: number) => {
        const x = this.x + s * d + c * w, z = this.z + c * d - s * w;
        pos.setXYZ(i, x, this.ground(x, z) + 0.15, z);
        colors.setXYZ(i++, color.r, color.g, color.b);
      };
      point(a, center - width); point(b, center - width); point(b, center + width);
      point(a, center - width); point(b, center + width); point(a, center + width);
    };
    const lane = crosswind ? CROSSWIND : MEADOW_CUT;
    const drawLane = (angle: number) => {
      for (let n = 0; n < SEGMENTS; n++) {
        const start = n * lane.reach / SEGMENTS, stop = (n + 1) * lane.reach / SEGMENTS;
        rect(angle, start, stop, 0, lane.width, live ? DANGER : crosswind ? TRAIL : FOOT);
      }
    };
    if (crosswind && !live) {
      for (const offset of CROSSWIND.offsets) drawLane(this.yaw + offset);
      rect(this.yaw, 2.32, 2.65, 0.19, 0.18, FOOT);
      rect(this.yaw, 2.65, 3.21, 0.19, 0.29, FOOT);
    } else drawLane(this.yaw);
    this.warning.geometry.setDrawRange(0, i);
    pos.needsUpdate = colors.needsUpdate = true;
  }

  private defend(p: Readonly<Fighter>, crosswind: boolean, scale: number) {
    const dx = this.x - p.x, dz = this.z - p.z;
    const facing = Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz >= Math.hypot(dx, dz) * Math.cos(1.4);
    const defense = cloverjackDefense(crosswind, this.dodging(p), p.blocking && facing ? p.blockT : null);
    this.result = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round((crosswind ? 22 : MEADOW_CUT.damage) * scale * defense.multiplier));
    if (!this.vitality) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    } else if (defense.result === "parried") {
      this.enter("parried", 1.25);
      this.announce("Parried — Cloverjack reels!");
    }
  }

  private dodging(p: Readonly<Fighter>) { return p.action === "dodge" && p.iframe > 0; }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    const crosswind = this.move === "crosswind";
    if (crosswind && (this.stage === "tell" || this.stage === "dash")) {
      const inside = inCloverjackLane(p.x - this.x, p.z - this.z, this.yaw, CROSSWIND);
      if (inside) this.dodgeCleared = false;
      else if (crosswindClear(this.inside, inside, this.dodging(p))) this.dodgeCleared = true;
      this.inside = inside;
    }
    if (this.stage === "dash") this.offset = CROSSWIND.travel * (1 - Math.max(0, this.left) / this.duration);
    if (this.stage === "return") this.offset = CROSSWIND.travel * Math.max(0, this.left) / this.duration;
    if (this.left > 0) return;
    const order = cloverjackOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "tell") {
      if (crosswind) {
        this.enter("dash", CROSSWIND.dash);
        this.paint(true, true);
      } else {
        this.enter("recover", 0.72 / order.speed);
        if (inCloverjackLane(p.x - this.x, p.z - this.z, this.yaw, MEADOW_CUT)) this.defend(p, false, order.damage);
        else this.result = "miss";
      }
    } else if (this.stage === "dash") {
      const outcome = crosswindOutcome(this.inside, this.dodgeCleared);
      if (outcome === "opening") {
        this.result = outcome;
        this.enter("opening", CROSSWIND.opening / order.speed);
        this.announce("Crosswind evaded — recovery takes 1.5× melee damage!");
      } else {
        this.result = "miss";
        this.enter("recover", 0.72 / order.speed);
        if (outcome === "contact") this.defend(p, true, order.damage);
      }
    } else if (this.offset > 0) this.enter("return", RETURN);
    else if (this.phase !== order.phase || this.enraged !== order.enraged) {
      if (this.phase !== order.phase) this.turn = 0;
      this.phase = order.phase;
      this.enraged = order.enraged;
      this.enter("ready", 0.7);
      this.announce(this.enraged ? "Enraged — faster tells and harder hits." : "Phase 2 — more Crosswind Feints.");
    } else {
      if (p.x !== this.x || p.z !== this.z) this.yaw = Math.atan2(p.x - this.x, p.z - this.z);
      this.move = cloverjackMove(this.phase, this.turn++);
      const feint = this.move === "crosswind";
      this.result = null;
      this.dodgeCleared = false;
      this.inside = feint && inCloverjackLane(p.x - this.x, p.z - this.z, this.yaw, CROSSWIND);
      this.enter("tell", (feint ? CROSSWIND.tell : MEADOW_CUT.tell) / order.speed);
      this.paint(feint, false);
      this.announce(feint ? "Crosswind Feint — dodge out of the lane marked by the gold footprint!"
        : "Meadow Cut — sidestep, block or parry!");
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell") {
      clip = this.move === "crosswind" ? "Special" : "Attack";
      at = 0.06 + (1 - this.left / this.duration) * 0.48;
    } else if (this.stage === "dash") {
      clip = "Special";
      at = 0.54 + (1 - this.left / this.duration) * 0.44;
    } else if (this.stage === "return") clip = "Run";
    else if (this.stage === "opening" || this.stage === "parried" || this.stage === "dead") {
      clip = this.stage === "dead" ? "Death" : "Hit";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.placeActor();
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    this.warning.removeFromParent();
    this.warning.geometry.dispose();
    this.warning.material.dispose();
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadCloverjackActor() {
  const actor = new ModelActor(await loadGobkit(CLOVERJACK.model), 1);
  groundActor(actor, 2.1);
  return actor;
}
