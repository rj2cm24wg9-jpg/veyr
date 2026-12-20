import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  BRAKE_PLATE, CAIRNCLASP, CAIRNCLASP_BONE, CAIRNCLASP_VICTORY, HAULER_CUT, WINCH_PULL,
  cairnclaspDamage, cairnclaspDefense, cairnclaspInLane, cairnclaspMaxHp, cairnclaspMove, cairnclaspOnPlate, cairnclaspOrders,
} from "./eliteCairnclaspProposal";

const SEGMENTS = 8;
const CUT = new Color(0xfab378);
const ROPE = new Color(0x9faeff);
const PLATE = new Color(0xffd16d);
const CHOCK = new Color(0x63452c);
const JAMMED = new Color(0xa8dfad);
type Stage = "ready" | "tell" | "impact" | "jammed" | "recover" | "parried" | "dead" | "withdrawn";
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Ground = (x: number, z: number) => number;

function warningMesh() {
  const geometry = new BufferGeometry();
  const n = (SEGMENTS + 3) * 6;
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(n * 3), 3));
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({
    side: DoubleSide, vertexColors: true, transparent: true, opacity: 0.82, depthWrite: false, forceSinglePass: true,
  })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

export class EliteCairnclaspEncounter {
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
  private yaw = Math.PI;
  private move: "cut" | "pull" = "cut";
  private result: string | null = null;
  private clip = "Idle";
  private progress = 0;
  private onPlate = false;
  private guarding = false;
  private readonly warning = warningMesh();
  private readonly z = CAIRNCLASP.arena.z;

  constructor(private actor: ModelActor, parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = cairnclaspMaxHp(party);
    actor.root.position.set(x, ground(x, this.z) + actor.root.position.y, this.z);
    actor.root.rotation.y = this.yaw;
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    parent.add(tag(actor.root, "actor"), this.warning);
    this.paint();
    announce(CAIRNCLASP.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(CAIRNCLASP_BONE);
    joint?.updateWorldMatrix(true, false);
    return {
      stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      move: this.move, yaw: this.yaw, clip: this.clip, progress: this.progress, joint: joint?.matrixWorld.toArray(),
      result: this.result, onPlate: this.onPlate, guarding: this.guarding,
      plateMarked: this.warning.visible, pullMarked: this.move === "pull" && this.stage === "tell",
    };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    const dx = this.x - p.x, dz = this.z - p.z, distance = Math.hypot(dx, dz);
    if (!this.active || distance > range + 0.8 || (distance > 0
      && (Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / distance < Math.cos(heavy ? 1.1 : 0.8))) return false;
    return this.hit(heavy ? 24 : 15, this.stage === "jammed");
  }

  hit(amount: number, jammed = false) {
    const damage = cairnclaspDamage(amount, jammed);
    if (!this.active || !damage) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(CAIRNCLASP_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = this.duration = duration;
    this.paint();
  }

  private paint() {
    this.warning.visible = this.active;
    if (!this.active) return;
    const pos = this.warning.geometry.getAttribute("position"), colors = this.warning.geometry.getAttribute("color");
    let i = 0;
    const rect = (ox: number, oz: number, yaw: number, a: number, b: number, center: number, width: number, color: Color, lift: number) => {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      const point = (d: number, w: number) => {
        const x = ox + s * d + c * w, z = oz + c * d - s * w;
        pos.setXYZ(i, x, this.ground(x, z) + lift, z);
        colors.setXYZ(i++, color.r, color.g, color.b);
      };
      point(a, center - width); point(b, center - width); point(b, center + width);
      point(a, center - width); point(b, center + width); point(a, center + width);
    };
    if (this.stage === "tell" || this.stage === "impact") {
      const lane = this.move === "pull" ? WINCH_PULL : HAULER_CUT;
      const color = this.move === "pull" && this.stage === "tell" ? ROPE : CUT;
      for (let n = 0; n < SEGMENTS; n++) {
        rect(this.x, this.z, this.yaw, n * lane.reach / SEGMENTS, (n + 1) * lane.reach / SEGMENTS, 0, lane.width, color, 0.13);
      }
    }
    const px = this.x + BRAKE_PLATE.x, pz = this.z + BRAKE_PLATE.z, half = BRAKE_PLATE.half;
    const rim = this.stage === "jammed" ? JAMMED : PLATE;
    rect(px, pz, 0, -half, half, 0, half, rim, 0.17);
    rect(px, pz, 0, -0.44, 0.44, 0, 0.44, CHOCK, 0.18);
    rect(px, pz, Math.PI / 4, -0.36, 0.36, 0, 0.11, rim, 0.19);
    this.warning.geometry.setDrawRange(0, i);
    pos.needsUpdate = colors.needsUpdate = true;
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    const dx = p.x - this.x, dz = p.z - this.z;
    this.onPlate = cairnclaspOnPlate(dx, dz);
    this.guarding = p.blocking && -Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz >= Math.hypot(dx, dz) * Math.cos(1.15);
    if (this.left > 0) return;
    const order = cairnclaspOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "tell") {
      const lane = this.move === "pull" ? WINCH_PULL : HAULER_CUT;
      const defense = cairnclaspDefense(this.move, cairnclaspInLane(dx, dz, this.yaw, lane),
        p.action === "dodge" && p.iframe > 0, this.guarding ? p.blockT : null, this.onPlate);
      this.result = defense.result;
      this.vitality = Math.max(0, this.vitality - Math.round(lane.damage * order.damage * defense.multiplier));
      if (!this.vitality) {
        this.enter("withdrawn");
        this.announce("Sparring ended — your character and rewards are unchanged.");
      } else if (defense.result === "jammed") {
        this.enter("jammed", WINCH_PULL.opening / order.speed);
        this.announce("Winch jammed — recovery takes 1.5× melee damage!");
      } else if (defense.result === "parried") {
        this.enter("parried", 1.15);
        this.announce("Parried — Cairnclasp reels!");
      } else {
        this.enter("impact", 0.22);
      }
    } else if (this.stage === "impact") this.enter("recover", 0.64 / order.speed);
    else if (this.phase !== order.phase || this.enraged !== order.enraged) {
      if (this.phase !== order.phase) this.turn = 0;
      this.phase = order.phase;
      this.enraged = order.enraged;
      this.enter("ready", 0.7);
      this.announce(this.enraged ? "Enraged — faster tells and harder hits." : "Phase 2 — more winch pulls.");
    } else {
      if (dx || dz) this.yaw = Math.atan2(dx, dz);
      this.actor.root.rotation.y = this.yaw;
      this.move = cairnclaspMove(this.phase, this.turn++);
      this.result = null;
      this.enter("tell", (this.move === "pull" ? WINCH_PULL : HAULER_CUT).tell / order.speed);
      this.announce(this.move === "pull" ? "Counterweight Brace — face Cairnclasp and hold block on the gold brake plate!"
        : "Hauler Cut — sidestep, block or parry!");
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell") {
      clip = this.move === "pull" ? "Special" : "Attack";
      at = 0.04 + (1 - this.left / this.duration) * 0.49;
    } else if (this.stage === "impact") {
      clip = this.move === "pull" ? "Special" : "Attack";
      at = 0.53 + (1 - this.left / this.duration) * 0.45;
    } else if (this.stage === "jammed" || this.stage === "parried" || this.stage === "dead") {
      clip = this.stage === "dead" ? "Death" : "Hit";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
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

export async function loadCairnclaspActor() {
  const actor = new ModelActor(await loadGobkit(CAIRNCLASP.model), 1);
  groundActor(actor, 2.18);
  return actor;
}
