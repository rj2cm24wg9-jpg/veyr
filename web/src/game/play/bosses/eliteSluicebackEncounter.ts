import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  REVERSING_CURRENT, SLUICEBACK, SLUICEBACK_ATTACKS, SLUICEBACK_POSE_BONE, SLUICEBACK_VICTORY,
  sluicebackDefense, sluicebackDrift, sluicebackDry, sluicebackInArc, sluicebackMaxHp, sluicebackMove,
  sluicebackOrders, type CurrentBeat, type SluicebackAttack,
} from "./eliteSluicebackProposal";

const SEGMENTS = 24;
const IMPACT = 0.24;
const AMBER = 0xffc765;
const PULL = 0x69effe;
const PUSH = 0xff8756;
const z = SLUICEBACK.arena.z;
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "impact" | "pullTell" | "pull" | "pushTell" | "push" | "open" | "recover" | "stagger" | "dead" | "withdrawn";
type Ground = (x: number, z: number) => number;

function cue(geometry: BufferGeometry, color: number, opacity = 1) {
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide, transparent: opacity < 1,
    opacity, depthWrite: opacity === 1, forceSinglePass: true })), "fx");
  mesh.frustumCulled = false;
  return mesh;
}

function directionalTell() {
  const geometry = new BufferGeometry();
  const indices: number[] = [];
  geometry.setAttribute("position", new BufferAttribute(new Float32Array((2 + SEGMENTS) * 3), 3));
  for (let i = 1; i <= SEGMENTS; i++) indices.push(0, i, i + 1);
  geometry.setIndex(indices);
  return cue(geometry, AMBER, 0.66);
}

function flowArrows(x: number, ground: Ground, beat: CurrentBeat) {
  const vertices: number[] = [];
  const sign = beat === "pull" ? -1 : 1;
  for (let i = 0; i < 8; i++) {
    const heading = (i + 0.5) * Math.PI / 4;
    const dx = Math.sin(heading), dz = Math.cos(heading);
    for (const radius of [2.1, 3.75, 5.25]) {
      for (const [along, across] of [[0.49, 0], [-0.37, -0.44], [-0.37, 0.44]]) {
        const px = x + dx * (radius + sign * along) + dz * across;
        const pz = z + dz * (radius + sign * along) - dx * across;
        vertices.push(px, Math.max(0, ground(px, pz)) + 0.14, pz);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3));
  return cue(geometry, beat === "pull" ? PULL : PUSH, 0.75);
}

function dryFooting(x: number, ground: Ground) {
  const f = SLUICEBACK.footing;
  const geometry = new RingGeometry(f.radius - 0.24, f.radius, 12);
  const points = geometry.getAttribute("position");
  for (let i = 0; i < points.count; i++) {
    const px = x + f.x + points.getX(i), pz = z + f.z + points.getY(i);
    points.setXYZ(i, px, Math.max(0, ground(px, pz)) + 0.15, pz);
  }
  return cue(geometry, AMBER);
}

export class EliteSluicebackEncounter {
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.64;
  private clock = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private turn = 0;
  private yaw = 0;
  private attack: SluicebackAttack = "jab";
  private clip = "Idle";
  private progress = 0;
  private result: string | null = null;
  private dry = false;
  private readonly offset = { x: 0, z: 0 };
  private readonly step = { x: 0, z: 0 };
  private readonly arc = directionalTell();
  private readonly pullCue;
  private readonly pushCue;
  private readonly platform;

  constructor(private actor: ModelActor, private x: number, private ground: Ground,
    private blocked: (x: number, z: number) => boolean, private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = sluicebackMaxHp(party);
    this.pullCue = flowArrows(x, ground, "pull");
    this.pushCue = flowArrows(x, ground, "push");
    this.platform = dryFooting(x, ground);
    tag(actor.root, "actor");
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    actor.root.position.set(x, actor.root.position.y + ground(x, z), z);
    actor.root.parent?.add(this.arc, this.pullCue, this.pushCue, this.platform);
    this.enter("ready", 0.64);
    announce(SLUICEBACK.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }
  get displacement() { return this.offset as Readonly<typeof this.offset>; }

  inspect(p: Readonly<Fighter>) {
    const joint = this.actor.node(SLUICEBACK_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged, attack: this.attack,
      yaw: this.yaw, clip: this.clip, progress: this.progress, result: this.result, dry: this.dry,
      x: p.x + this.offset.x, z: p.z + this.offset.z, offset: { ...this.offset },
      arc: this.arc.visible, pull: this.pullCue.visible, push: this.pushCue.visible, joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    const reach = range + (heavy ? 0.9 : 0.7);
    if (!sluicebackInArc(this.x - p.x - this.offset.x, z - p.z - this.offset.z, p.yaw, { reach, angle: heavy ? 1.1 : 0.8 })) return false;
    return this.hit(heavy ? 24 : 15);
  }

  hit(damage: number) {
    if (!this.active || !Number.isFinite(damage) || damage <= 0) return false;
    this.hp = Math.max(0, this.hp - Math.round(damage * (this.stage === "open" ? REVERSING_CURRENT.opening.multiplier : 1)));
    if (!this.hp) {
      this.enter("dead");
      this.announce(SLUICEBACK_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.arc.visible = stage === "tell" || stage === "impact";
    this.pullCue.visible = stage === "pullTell" || stage === "pull";
    this.pushCue.visible = stage === "pushTell" || stage === "push";
    this.platform.visible = this.active;
  }

  private aimArc(attack: keyof typeof SLUICEBACK_ATTACKS) {
    const { angle, reach } = SLUICEBACK_ATTACKS[attack];
    const pos = this.arc.geometry.getAttribute("position");
    pos.setXYZ(0, this.x, Math.max(0, this.ground(this.x, z)) + 0.14, z);
    for (let i = 0; i <= SEGMENTS; i++) {
      const heading = this.yaw + angle * (2 * i / SEGMENTS - 1);
      const px = this.x + reach * Math.sin(heading), pz = z + reach * Math.cos(heading);
      pos.setXYZ(i + 1, px, Math.max(0, this.ground(px, pz)) + 0.14, pz);
    }
    pos.needsUpdate = true;
  }

  private drift(dt: number, p: Readonly<Fighter>) {
    const beat = this.stage === "pull" || this.stage === "push" ? this.stage : null;
    const o = this.offset;
    if (this.blocked(p.x + o.x, p.z + o.z)) o.x = o.z = 0;
    if (beat) {
      const d = sluicebackDrift(p.x + o.x - this.x, p.z + o.z - z, beat, dt, this.step);
      if ((d.x || d.z) && !this.blocked(p.x + o.x + d.x, p.z + o.z + d.z)) {
        o.x += d.x;
        o.z += d.z;
      }
    } else if (!this.pullCue.visible && !this.pushCue.visible) {
      const ease = Math.exp(-dt * 6);
      if (!this.blocked(p.x + o.x * ease, p.z + o.z * ease)) {
        o.x = Math.abs(o.x) > 0.001 ? o.x * ease : 0;
        o.z = Math.abs(o.z) > 0.001 ? o.z * ease : 0;
      }
    }
    this.dry = sluicebackDry(p.x + o.x - this.x, p.z + o.z - z);
    this.platform.material.color.setHex(this.dry ? 0xfff3bc : AMBER);
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    if (this.left > 0) return;
    const dx = p.x + this.offset.x - this.x, dz = p.z + this.offset.z - z;
    const orders = sluicebackOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "pullTell") {
      this.enter("pull", REVERSING_CURRENT.pull.seconds);
      this.announce("Current pulling inward — the marked footing keeps you still.");
    } else if (this.stage === "pull") {
      this.enter("pushTell", REVERSING_CURRENT.push.tell);
      this.announce("Reversing Current — outward push next. Step onto dry footing.");
    } else if (this.stage === "pushTell") {
      this.enter("push", REVERSING_CURRENT.push.seconds);
      this.announce("Current pushing outward — hold the dry footing.");
    } else if (this.stage === "push") {
      if (this.dry) {
        this.enter("open", REVERSING_CURRENT.opening.seconds);
        this.announce("Dry footing held — hit now for bonus damage!");
      } else this.enter("recover", orders.recovery);
    } else if (this.stage === "tell" && this.attack !== "current") {
      const a = SLUICEBACK_ATTACKS[this.attack];
      this.result = "miss";
      this.enter("impact", IMPACT);
      if (sluicebackInArc(dx, dz, this.yaw, a)) {
        const facing = sluicebackInArc(-dx, -dz, p.yaw, { reach: Infinity, angle: 1.4 });
        const defense = sluicebackDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
        this.result = defense.result;
        this.vitality = Math.max(0, this.vitality - Math.round(a.damage * orders.damageScale * defense.multiplier));
        if (!this.vitality) {
          this.enter("withdrawn");
          this.announce("Sparring ended — your character and rewards are unchanged.");
        }
      }
    } else if (this.stage === "impact") {
      this.enter(this.result === "parried" ? "stagger" : "recover", this.result === "parried" ? 1.45 : orders.recovery);
      if (this.result === "parried") this.announce("Parried — Sluiceback is open!");
    } else if (this.phase !== orders.phase || this.enraged !== orders.enraged) {
      if (this.phase !== orders.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Sluiceback recovers faster." : "Phase 2 — watch for more currents.");
      this.enter("ready", 0.64);
    } else {
      this.attack = sluicebackMove(this.phase, this.turn++);
      this.yaw = Math.atan2(dx, dz);
      this.result = null;
      if (this.attack === "current") {
        this.enter("pullTell", REVERSING_CURRENT.pull.tell);
        this.announce("Reversing Current — inward pull next. Look for dry footing.");
      } else {
        this.aimArc(this.attack);
        this.enter("tell", SLUICEBACK_ATTACKS[this.attack].tell);
        this.announce(SLUICEBACK_ATTACKS[this.attack].call);
      }
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    this.drift(dt, p);
    if (this.active) this.advance(dt, p);
    this.actor.root.rotation.y = this.yaw;
    this.pullCue.material.opacity = this.stage === "pull" ? 0.96 : 0.65;
    this.pushCue.material.opacity = this.stage === "push" ? 0.96 : 0.65;
    let clip = "Idle", at: number | undefined;
    if ((this.stage === "tell" || this.stage === "impact") && this.attack !== "current") {
      const warning = this.stage === "tell";
      const f = 1 - this.left / (warning ? SLUICEBACK_ATTACKS[this.attack].tell : IMPACT);
      this.arc.material.opacity = warning ? 0.48 + f * 0.24 : 0.91 - f * 0.39;
      clip = "Attack";
      at = warning ? 0.05 + f * 0.38 : 0.43 + f * 0.53;
    } else if (this.pullCue.visible || this.pushCue.visible) {
      const timing = this.pullCue.visible ? REVERSING_CURRENT.pull : REVERSING_CURRENT.push;
      const warning = this.stage === "pullTell" || this.stage === "pushTell";
      const f = 1 - this.left / (warning ? timing.tell : timing.seconds);
      clip = "Special";
      at = warning ? 0.05 + f * 0.38 : 0.43 + f * 0.53;
    } else if (this.stage === "open" || this.stage === "stagger" || this.stage === "dead") {
      clip = this.stage === "dead" ? "Death" : "Hit";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    for (const mesh of [this.arc, this.pullCue, this.pushCue, this.platform]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadSluicebackActor() {
  const actor = new ModelActor(await loadGobkit(SLUICEBACK.model), 1);
  groundActor(actor, 2.25);
  return actor;
}
