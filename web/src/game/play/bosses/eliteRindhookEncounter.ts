import { BufferAttribute, BufferGeometry, CircleGeometry, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  CLEAVER_REPLAY, RINDHOOK, RINDHOOK_ATTACKS, RINDHOOK_POSE_BONE, RINDHOOK_VICTORY, cleaverReplayImpact,
  rindhookDefense, rindhookInArc, rindhookMaxHp, rindhookMove, rindhookOrders, stampCleaverReplay,
  type ReplaySpot, type RindhookAttack,
} from "./eliteRindhookProposal";

const SEGMENTS = 24;
const IMPACT = 0.24;
const AMBER = 0xffbd68;
const CYAN = 0x79ffe7;
const RED = 0xff4d27;
const z = RINDHOOK.arena.z;
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "impact" | "stamp" | "replay" | "recover" | "stagger" | "dead" | "withdrawn";
type Ground = (x: number, z: number) => number;

function cue(geometry: BufferGeometry, color: number, opacity = 1) {
  const mesh = tag(new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide, transparent: opacity < 1,
    opacity, depthWrite: opacity === 1, forceSinglePass: true })), "fx");
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

function onGround(shape: BufferGeometry, geometry: BufferGeometry, x: number, z: number, ground: Ground) {
  const local = shape.getAttribute("position");
  const pos = geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const px = x + local.getX(i), pz = z + local.getY(i);
    pos.setXYZ(i, px, ground(px, pz) + 0.13, pz);
  }
  pos.needsUpdate = true;
}

function directionalTell() {
  const geometry = new BufferGeometry();
  const points = new Float32Array((1 + SEGMENTS + 1) * 3);
  const indices: number[] = [];
  for (let i = 1; i <= SEGMENTS; i++) indices.push(0, i, i + 1);
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.setIndex(indices);
  return cue(geometry, AMBER, 0.62);
}

export class EliteRindhookEncounter {
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.66;
  private clock = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private turn = 0;
  private yaw = 0;
  private attack: RindhookAttack = "chop";
  private clip = "Idle";
  private progress = 0;
  private result: string | null = null;
  private readonly spots: ReplaySpot[] = [];
  private struck = 0;
  private readonly arc = directionalTell();
  private readonly ringShape = new RingGeometry(CLEAVER_REPLAY.radius - 0.19, CLEAVER_REPLAY.radius, SEGMENTS);
  private readonly impactShape = new CircleGeometry(CLEAVER_REPLAY.radius, SEGMENTS);
  private readonly firstRing = cue(this.ringShape.clone(), CYAN);
  private readonly stampInk = this.firstRing.material;
  private readonly rings = [this.firstRing, ...Array.from({ length: CLEAVER_REPLAY.count - 1 }, () => {
    const mesh = tag(new Mesh(this.ringShape.clone(), this.stampInk), "fx");
    mesh.frustumCulled = mesh.visible = false;
    return mesh;
  })];
  private readonly strikeInk = new MeshBasicMaterial({ color: RED, side: DoubleSide });
  private readonly flare = cue(this.impactShape.clone(), RED, 0.72);

  constructor(private actor: ModelActor, private x: number, private ground: Ground, private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = rindhookMaxHp(party);
    tag(actor.root, "actor");
    actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    actor.root.position.set(x, actor.root.position.y + ground(x, z), z);
    actor.root.parent?.add(this.arc, ...this.rings, this.flare);
    announce(RINDHOOK.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(RINDHOOK_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged,
      attack: this.attack, yaw: this.yaw, clip: this.clip, progress: this.progress, result: this.result,
      arc: this.arc.visible, spots: this.spots.slice(), struck: this.struck, flare: this.flare.visible,
      joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    if (!rindhookInArc(this.x - p.x, z - p.z, p.yaw, { reach: range + (heavy ? 0.9 : 0.7), angle: heavy ? 1.1 : 0.8 })) return false;
    return this.hit(heavy ? 24 : 15);
  }

  hit(damage: number) {
    if (!this.active || !Number.isFinite(damage) || damage <= 0) return false;
    this.hp = Math.max(0, this.hp - Math.round(damage));
    if (this.hp === 0) {
      this.enter("dead");
      this.announce(RINDHOOK_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.arc.visible = stage === "tell" || stage === "impact";
    if (stage !== "stamp" && stage !== "replay") {
      for (const ring of this.rings) ring.visible = false;
      this.flare.visible = false;
    }
  }

  private aimArc(attack: keyof typeof RINDHOOK_ATTACKS) {
    const { angle, reach } = RINDHOOK_ATTACKS[attack];
    const pos = this.arc.geometry.getAttribute("position");
    pos.setXYZ(0, this.x, this.ground(this.x, z) + 0.13, z);
    for (let i = 0; i <= SEGMENTS; i++) {
      const heading = this.yaw + angle * (2 * i / SEGMENTS - 1);
      const px = this.x + reach * Math.sin(heading), pz = z + reach * Math.cos(heading);
      pos.setXYZ(i + 1, px, this.ground(px, pz) + 0.13, pz);
    }
    pos.needsUpdate = true;
  }

  private defend(p: Readonly<Fighter>, baseDamage: number, damageScale: number) {
    const facing = rindhookInArc(this.x - p.x, z - p.z, p.yaw, { reach: Infinity, angle: 1.4 });
    const defense = rindhookDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
    this.result = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(baseDamage * damageScale * defense.multiplier));
    if (!this.vitality) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    }
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    if (this.stage === "replay" && this.flare.visible && this.left <= CLEAVER_REPLAY.strikeEvery - CLEAVER_REPLAY.flare) {
      this.flare.visible = false;
    }
    if (this.left > 0) return;
    const orders = rindhookOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "stamp") {
      const index = this.spots.length;
      if (!stampCleaverReplay(this.spots, p)) {
        this.enter("recover", orders.recovery);
        return;
      }
      const ring = this.rings[index];
      onGround(this.ringShape, ring.geometry, p.x, p.z, this.ground);
      ring.material = this.stampInk;
      ring.visible = true;
      this.yaw = Math.atan2(p.x - this.x, p.z - z);
      const ready = this.spots.length === CLEAVER_REPLAY.count;
      this.announce(`Cleaver Replay — mark ${index + 1}/3. ${ready ? "Now keep clear of the marked spots!" : "Keep moving to space the marks."}`);
      this.enter(ready ? "replay" : "stamp", ready ? CLEAVER_REPLAY.firstStrike : CLEAVER_REPLAY.sampleEvery);
    } else if (this.stage === "replay") {
      if (this.struck > 0) this.rings[this.struck - 1].visible = false;
      const strike = cleaverReplayImpact(this.spots, this.struck, p);
      if (!strike) {
        this.enter("recover", orders.recovery);
        return;
      }
      const { spot } = strike;
      this.yaw = Math.atan2(spot.x - this.x, spot.z - z);
      onGround(this.impactShape, this.flare.geometry, spot.x, spot.z, this.ground);
      this.flare.visible = true;
      this.rings[this.struck++].material = this.strikeInk;
      this.left = CLEAVER_REPLAY.strikeEvery;
      this.result = "miss";
      this.announce(`Cleaver Replay — strike ${this.struck}/3!`);
      if (strike.hit) this.defend(p, CLEAVER_REPLAY.damage, orders.damageScale);
    } else if (this.stage === "tell" && this.attack !== "replay") {
      const a = RINDHOOK_ATTACKS[this.attack];
      this.result = "miss";
      this.enter("impact", IMPACT);
      if (rindhookInArc(p.x - this.x, p.z - z, this.yaw, a)) this.defend(p, a.damage, orders.damageScale);
    } else if (this.stage === "impact") {
      this.enter(this.result === "parried" ? "stagger" : "recover", this.result === "parried" ? 1.45 : orders.recovery);
      if (this.result === "parried") this.announce("Parried — Rindhook is open!");
    } else if (this.phase !== orders.phase || this.enraged !== orders.enraged) {
      if (this.phase !== orders.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Rindhook recovers faster." : "Phase 2 — watch for more replays.");
      this.enter("ready", 0.66);
    } else {
      this.attack = rindhookMove(this.phase, this.turn++);
      this.yaw = Math.atan2(p.x - this.x, p.z - z);
      this.result = null;
      if (this.attack === "replay") {
        this.spots.length = 0;
        this.struck = 0;
        this.announce("Cleaver Replay — move to space the three marks.");
        this.enter("stamp", 0.46);
      } else {
        this.aimArc(this.attack);
        this.announce(RINDHOOK_ATTACKS[this.attack].call);
        this.enter("tell", RINDHOOK_ATTACKS[this.attack].tell);
      }
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    this.actor.root.rotation.y = this.yaw;
    let clip = "Idle", at: number | undefined;
    if ((this.stage === "tell" || this.stage === "impact") && this.attack !== "replay") {
      const warning = this.stage === "tell";
      const f = 1 - this.left / (warning ? RINDHOOK_ATTACKS[this.attack].tell : IMPACT);
      this.arc.material.opacity = warning ? 0.45 + f * 0.21 : 0.92 - f * 0.36;
      clip = "Attack";
      at = warning ? 0.05 + f * 0.38 : 0.43 + f * 0.53;
    } else if (this.stage === "stamp" || this.stage === "replay") {
      clip = "Special";
      at = this.stage === "stamp" || this.struck === 0 ? 0.1 + 0.09 * this.spots.length
        : 0.46 + 0.52 * (1 - this.left / CLEAVER_REPLAY.strikeEvery);
    } else if (this.stage === "stagger" || this.stage === "dead") {
      clip = this.stage === "stagger" ? "Hit" : "Death";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    for (const mesh of [this.arc, ...this.rings, this.flare]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    this.arc.material.dispose();
    this.stampInk.dispose();
    this.strikeInk.dispose();
    this.flare.material.dispose();
    this.ringShape.dispose();
    this.impactShape.dispose();
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadRindhookActor() {
  const actor = new ModelActor(await loadGobkit(RINDHOOK.model), 1);
  groundActor(actor, 2.1);
  return actor;
}
