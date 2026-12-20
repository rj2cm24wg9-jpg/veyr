import { BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  LATCHJAW, LATCHJAW_ATTACKS, LATCHJAW_OPEN, LATCHJAW_POSE_BONE, LATCHJAW_VICTORY,
  latchjawDefense, latchjawInArc, latchjawMaxHp, latchjawMove, latchjawOrders, latchjawSlamOnPlate,
  latchjawSlamResult, latchjawSlamTarget, type LatchjawAttack,
} from "./eliteLatchjawProposal";

const SEGMENTS = 24;
const IMPACT = 0.24;
const AMBER = 0xffc169;
const CYAN = 0x78ffe6;
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "impact" | "recover" | "stagger" | "dead" | "withdrawn";

function groundCue(geometry: BufferGeometry, color: number, opacity = 1) {
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide, transparent: opacity < 1,
    opacity, depthWrite: opacity === 1, forceSinglePass: true })), "fx");
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function directionalTell() {
  const geometry = new BufferGeometry();
  const points = new Float32Array((1 + SEGMENTS + 1) * 3);
  const indices: number[] = [];
  for (let a = 1; a <= SEGMENTS; a++) indices.push(0, a, a + 1);
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.setIndex(indices);
  const cue = groundCue(geometry, AMBER, 0.62);
  cue.rotation.x = 0;
  cue.frustumCulled = false;
  return cue;
}

export class EliteLatchjawEncounter {
  private readonly z = LATCHJAW.arena.z;
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.65;
  private seconds = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private turn = 0;
  private yaw = 0;
  private attack: LatchjawAttack = "jab";
  private clip = "Idle";
  private progress = 0;
  private result: string | null = null;
  private target: ReturnType<typeof latchjawSlamTarget> = null;
  private locked = false;
  private readonly arc = directionalTell();
  private readonly slam = groundCue(new CircleGeometry(LATCHJAW_ATTACKS.slam.radius, SEGMENTS), AMBER, 0.42);
  private readonly rim = groundCue(new RingGeometry(LATCHJAW_ATTACKS.slam.radius - 0.13, LATCHJAW_ATTACKS.slam.radius, SEGMENTS), AMBER);
  private readonly plate = tag(new Mesh(new CylinderGeometry(LATCHJAW.plate.radius, LATCHJAW.plate.radius * 1.12, 0.09, 8, 1),
    new MeshBasicMaterial({ color: 0x465a65 })), "prop");
  private readonly plateMark = groundCue(new RingGeometry(LATCHJAW.plate.radius * 0.74, LATCHJAW.plate.radius * 0.96, 8), CYAN);
  private readonly grille = groundCue(new RingGeometry(LATCHJAW.plate.radius * 0.23, LATCHJAW.plate.radius * 0.39, 4), 0xc4e6ea);

  constructor(private actor: ModelActor, private x: number, private ground: (x: number, z: number) => number,
    private announce: (message: string) => void, party: number) {
    this.hp = this.maxHp = latchjawMaxHp(party);
    tag(actor.root, "actor");
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    actor.root.position.set(x, actor.root.position.y + ground(x, this.z), this.z);
    this.plate.position.set(x + LATCHJAW.plate.x, ground(x + LATCHJAW.plate.x, this.z + LATCHJAW.plate.z) + 0.05, this.z + LATCHJAW.plate.z);
    this.plateMark.position.copy(this.plate.position);
    this.plateMark.position.y += 0.05;
    this.grille.position.copy(this.plateMark.position);
    actor.root.parent?.add(this.arc, this.slam, this.rim, this.plate, this.plateMark, this.grille);
    this.enter("ready", 0.65);
    this.announce(LATCHJAW.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(LATCHJAW_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, phase: this.phase, enraged: this.enraged,
      vitality: this.vitality, attack: this.attack, clip: this.clip, progress: this.progress, yaw: this.yaw,
      arc: this.arc.visible, slam: this.slam.visible, target: this.target, locked: this.locked, result: this.result,
      joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    if (!latchjawInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: range + (heavy ? 0.9 : 0.7), angle: heavy ? 1.1 : 0.8 })) return false;
    return this.hit(heavy ? 24 : 15);
  }

  hit(damage: number) {
    if (!this.active || !Number.isFinite(damage) || damage <= 0) return false;
    this.hp = Math.max(0, this.hp - Math.round(damage * (this.stage === "stagger" ? LATCHJAW_OPEN.multiplier : 1)));
    if (!this.hp) {
      this.enter("dead");
      this.announce(LATCHJAW_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, left = 0) {
    this.stage = stage;
    this.left = left;
    const show = stage === "tell" || stage === "impact";
    this.arc.visible = show && this.attack !== "slam";
    this.slam.visible = this.rim.visible = show && this.attack === "slam" && this.target !== null;
    this.plateMark.material.color.setHex(stage === "stagger" && this.result === "jammed" ? 0xfff5ae : CYAN);
  }

  private markStrike(attack: Exclude<LatchjawAttack, "slam">) {
    const { angle, reach } = LATCHJAW_ATTACKS[attack];
    const pos = this.arc.geometry.getAttribute("position");
    pos.setXYZ(0, this.x, this.ground(this.x, this.z) + 0.12, this.z);
    for (let a = 0; a <= SEGMENTS; a++) {
      const heading = this.yaw + angle * (2 * a / SEGMENTS - 1);
      const x = this.x + reach * Math.sin(heading), z = this.z + reach * Math.cos(heading);
      pos.setXYZ(a + 1, x, this.ground(x, z) + 0.12, z);
    }
    pos.needsUpdate = true;
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    this.draw(dt);
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.seconds += dt;
    this.left -= dt;
    const dx = p.x - this.x, dz = p.z - this.z;
    if (this.stage === "tell" && this.attack === "slam" && !this.locked) {
      this.target = latchjawSlamTarget(dx, dz);
      this.yaw = Math.atan2(dx, dz);
      if (this.left <= LATCHJAW_ATTACKS.slam.tell - LATCHJAW_ATTACKS.slam.aim) {
        this.locked = true;
        this.announce(this.target && latchjawSlamOnPlate(this.target) ? "Slam locked on the iron plate — dodge clear!" : "Slam locked — get out of the circle!");
      }
    }
    if (this.left > 0) return;
    const orders = latchjawOrders(this.hp, this.maxHp, this.seconds);
    if (this.stage === "tell") {
      const attack = this.attack;
      const strike = attack === "slam" ? latchjawSlamResult(this.target, { x: dx, z: dz })
        : latchjawInArc(dx, dz, this.yaw, LATCHJAW_ATTACKS[attack]) ? "hit" : "miss";
      this.result = strike;
      if (strike === "hit") {
        const facing = latchjawInArc(-dx, -dz, p.yaw, { reach: Infinity, angle: 1.4 });
        const defense = latchjawDefense(attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
        this.result = defense.result;
        this.vitality = Math.max(0, this.vitality - Math.round(LATCHJAW_ATTACKS[attack].damage * orders.damageScale * defense.multiplier));
      }
      this.enter("impact", IMPACT);
      if (!this.vitality) {
        this.enter("withdrawn");
        this.announce("Sparring ended — your character and rewards are unchanged.");
      }
    } else if (this.stage === "impact") {
      if (this.result === "jammed" || this.result === "parried") {
        this.enter("stagger", LATCHJAW_OPEN.seconds);
        this.announce(this.result === "jammed" ? "Weapon jammed in the iron plate — hit now for bonus damage!" : "Parried — Latchjaw is open!");
      } else this.enter("recover", orders.recovery);
    } else if (orders.phase !== this.phase || orders.enraged !== this.enraged) {
      if (orders.phase !== this.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Latchjaw recovers faster." : "Phase 2 — watch for more slams.");
      this.enter("ready", 0.65);
    } else {
      this.yaw = Math.atan2(dx, dz);
      this.attack = latchjawMove(this.phase, this.turn++);
      this.result = null;
      this.locked = false;
      this.target = this.attack === "slam" ? latchjawSlamTarget(dx, dz) : null;
      if (this.attack !== "slam") this.markStrike(this.attack);
      this.enter("tell", LATCHJAW_ATTACKS[this.attack].tell);
      this.announce(LATCHJAW_ATTACKS[this.attack].call);
    }
  }

  private draw(dt: number) {
    this.actor.root.rotation.y = this.yaw;
    if (this.slam.visible && this.target) {
      const x = this.x + this.target.x, z = this.z + this.target.z;
      this.slam.position.set(x, this.ground(x, z) + 0.12, z);
      this.rim.position.copy(this.slam.position);
      this.rim.position.y += 0.01;
      const color = this.stage === "impact" ? (this.result === "jammed" ? CYAN : 0xff643c) : this.locked ? 0xff7850 : AMBER;
      this.slam.material.color.setHex(color);
      this.rim.material.color.setHex(color);
    }
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact") {
      const warning = this.stage === "tell";
      const a = LATCHJAW_ATTACKS[this.attack];
      const f = 1 - this.left / (warning ? a.tell : IMPACT);
      this.arc.material.opacity = warning ? 0.43 + f * 0.25 : 0.92 - f * 0.38;
      clip = a.clip;
      at = warning ? 0.05 + f * 0.38 : 0.43 + f * 0.53;
    } else if (this.stage === "stagger" || this.stage === "dead") {
      clip = this.stage === "stagger" ? "Hit" : "Death";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    for (const mesh of [this.arc, this.slam, this.rim, this.plate, this.plateMark, this.grille]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadLatchjawActor() {
  const actor = new ModelActor(await loadGobkit(LATCHJAW.model), 1);
  groundActor(actor, 2.05);
  return actor;
}
