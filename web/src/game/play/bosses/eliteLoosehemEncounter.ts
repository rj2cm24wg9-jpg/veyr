import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry, type Object3D } from "three";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  FALSE_HEM, LOOSEHEM, LOOSEHEM_ATTACKS, LOOSEHEM_POSE_BONE, LOOSEHEM_VICTORY, loosehemCastSlots,
  loosehemDefense, loosehemInArc, loosehemMaxHp, loosehemMeleeTarget, loosehemMove, loosehemOrders,
  loosehemStrike, type LoosehemAttack, type LoosehemTarget,
} from "./eliteLoosehemProposal";

const SEGMENTS = 24;
const IMPACT = 0.24;
const FIZZLE = 0.46;
const AMBER = 0xffcb64;
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "cast" | "impact" | "open" | "recover" | "parried" | "dead" | "withdrawn";
type Ground = (x: number, z: number) => number;

function cue(geometry: BufferGeometry, color: number, opacity = 1) {
  return tag(new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide, transparent: opacity < 1,
    opacity, depthWrite: opacity === 1, forceSinglePass: true })), "fx");
}

function tellArc() {
  const geometry = new BufferGeometry();
  const indices: number[] = [];
  geometry.setAttribute("position", new BufferAttribute(new Float32Array((2 + SEGMENTS) * 3), 3));
  for (let i = 1; i <= SEGMENTS; i++) indices.push(0, i, i + 1);
  geometry.setIndex(indices);
  const mesh = cue(geometry, AMBER, 0.66);
  mesh.frustumCulled = false;
  return mesh;
}

function stitchedHem() {
  const vertices: number[] = [];
  const stitch = (a: number, b: number, inner: number, outer: number, y: number) => {
    for (const [r, t] of [[inner, a], [outer, a], [outer, b], [inner, a], [outer, b], [inner, b]]) {
      vertices.push(r * Math.sin(t), y, r * Math.cos(t));
    }
  };
  for (let i = 0; i < SEGMENTS; i++) {
    const a = i * Math.PI * 2 / SEGMENTS, b = (i + 1) * Math.PI * 2 / SEGMENTS;
    stitch(a, b, 0.68, 0.73, 0);
    stitch(a, a + (b - a) * 0.62, 0.57, 0.84, 0.01);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3));
  return cue(geometry, AMBER);
}

function fizzleRing() {
  const mesh = cue(new RingGeometry(0.45, 0.58, 10), 0xc5b7ff, 0.78);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export class EliteLoosehemEncounter {
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.65;
  private clock = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private turn = 0;
  private casts = 0;
  private yaw = 0;
  private attack: LoosehemAttack = "jab";
  private clip = "Idle";
  private progress = 0;
  private result: string | null = null;
  private targets: LoosehemTarget[] = [];
  private doubles: LoosehemTarget[] = [];
  private real: LoosehemTarget;
  private readonly arc = tellArc();
  private readonly hem = stitchedHem();
  private readonly fizzles = [fizzleRing(), fizzleRing()];
  private readonly fizzleLeft = [0, 0];
  private readonly actorHeights;

  constructor(private actors: readonly [ModelActor, ModelActor, ModelActor], parent: Object3D, private x: number, private ground: Ground,
    private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = loosehemMaxHp(party);
    this.actorHeights = actors.map(actor => actor.root.position.y);
    this.real = { x, z: LOOSEHEM.arena.z, slot: 1, real: true };
    this.targets = [this.real];
    for (const actor of actors) {
      tag(actor.root, "actor");
      actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
      parent.add(actor.root);
    }
    parent.add(this.arc, this.hem, ...this.fizzles);
    this.positionActor(0, this.real);
    for (const fizzle of this.fizzles) fizzle.visible = false;
    this.enter("ready", 0.65);
    announce(LOOSEHEM.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actors[0].node(LOOSEHEM_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, vitality: this.vitality, phase: this.phase, enraged: this.enraged, attack: this.attack,
      yaw: this.yaw, clip: this.clip, progress: this.progress, result: this.result, arc: this.arc.visible,
      hem: this.hem.visible, real: this.real, doubles: this.targets.filter(t => !t.real), fizzles: this.fizzles.filter(f => f.visible).length,
      joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    const target = loosehemMeleeTarget(this.targets, p.x, p.z, p.yaw, range + (heavy ? 0.9 : 0.7), heavy ? 1.1 : 0.8);
    return this.strike(target, heavy ? 24 : 15);
  }

  hit(damage: number) {
    return this.strike(this.real, damage);
  }

  private strike(target: LoosehemTarget | undefined, damage: number) {
    if (!this.active || !target) return false;
    const hit = loosehemStrike(target, this.stage === "cast" ? "cast" : this.stage === "open" ? "open" : "other", damage);
    if (hit.result === "miss") return false;
    this.result = hit.result;
    if (hit.result === "fizzle") {
      const index = this.doubles.indexOf(target);
      if (index < 0) return false;
      this.actors[index + 1].root.visible = false;
      this.targets = this.targets.filter(t => t !== target);
      const fizzle = this.fizzles[index];
      fizzle.position.set(target.x, this.ground(target.x, target.z) + 0.17, target.z);
      fizzle.scale.setScalar(1);
      fizzle.material.opacity = 0.78;
      fizzle.visible = true;
      this.fizzleLeft[index] = FIZZLE;
      this.announce("A loose double fizzles — find the stitched hem!");
      return true;
    }
    this.hp = Math.max(0, this.hp - hit.damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(LOOSEHEM_VICTORY);
    } else if (hit.result === "interrupt") {
      this.enter("open", FALSE_HEM.opening);
      this.announce("False Hem interrupted — 1.5× melee damage!");
    }
    return true;
  }

  private enter(stage: Stage, duration = 0) {
    this.stage = stage;
    this.left = duration;
    this.arc.visible = stage === "tell" || stage === "impact";
    this.hem.visible = stage === "cast" || stage === "open";
    this.hem.material.color.setHex(stage === "open" ? 0xfff1c1 : AMBER);
    if (stage !== "cast") {
      this.targets = [this.real];
      this.doubles = [];
      this.actors[1].root.visible = this.actors[2].root.visible = false;
    }
  }

  private positionActor(index: number, target: LoosehemTarget) {
    this.actors[index].root.position.set(target.x, this.ground(target.x, target.z) + this.actorHeights[index], target.z);
    this.actors[index].root.visible = true;
  }

  private aimArc() {
    const { angle, reach } = LOOSEHEM_ATTACKS[this.attack];
    const { x, z } = this.real;
    const pos = this.arc.geometry.getAttribute("position");
    pos.setXYZ(0, x, this.ground(x, z) + 0.06, z);
    for (let i = 0; i <= SEGMENTS; i++) {
      const heading = this.yaw + angle * (2 * i / SEGMENTS - 1);
      const px = x + reach * Math.sin(heading), pz = z + reach * Math.cos(heading);
      pos.setXYZ(i + 1, px, this.ground(px, pz) + 0.06, pz);
    }
    pos.needsUpdate = true;
  }

  private cast() {
    const { real, doubles } = loosehemCastSlots(this.casts++);
    this.targets = [real, ...doubles].map((slot, i) => ({
      slot, x: this.x + FALSE_HEM.slots[slot].x, z: LOOSEHEM.arena.z + FALSE_HEM.slots[slot].z, real: i === 0,
    }));
    this.real = this.targets[0];
    this.doubles = this.targets.slice(1);
    this.targets.forEach((target, i) => this.positionActor(i, target));
    this.hem.position.set(this.real.x, this.ground(this.real.x, this.real.z) + 0.19, this.real.z);
    this.enter("cast", LOOSEHEM_ATTACKS.hem.tell);
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.clock += dt;
    this.left -= dt;
    if (this.left > 0) return;
    const orders = loosehemOrders(this.hp, this.maxHp, this.clock);
    if (this.stage === "tell" || this.stage === "cast") {
      const dx = p.x - this.real.x, dz = p.z - this.real.z;
      const a = LOOSEHEM_ATTACKS[this.attack];
      this.result = "miss";
      this.enter("impact", IMPACT);
      if (loosehemInArc(dx, dz, this.yaw, a)) {
        const facing = loosehemInArc(-dx, -dz, p.yaw, { reach: Infinity, angle: 1.4 });
        const defense = loosehemDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
        this.result = defense.result;
        this.vitality = Math.max(0, this.vitality - Math.round(a.damage * orders.damageScale * defense.multiplier));
        if (!this.vitality) {
          this.enter("withdrawn");
          this.announce("Sparring ended — your character and rewards are unchanged.");
        }
      }
    } else if (this.stage === "impact") {
      this.enter(this.result === "parried" ? "parried" : "recover", this.result === "parried" ? 1.45 : orders.recovery);
      if (this.result === "parried") this.announce("Parried — Loosehem is open!");
    } else if (this.phase !== orders.phase || this.enraged !== orders.enraged) {
      if (this.phase !== orders.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Loosehem recovers faster." : "Phase 2 — watch for more doubles.");
      this.enter("ready", 0.65);
    } else {
      this.attack = loosehemMove(this.phase, this.turn++);
      this.result = null;
      if (this.attack === "hem") this.cast();
      else this.enter("tell", LOOSEHEM_ATTACKS[this.attack].tell);
      this.yaw = Math.atan2(p.x - this.real.x, p.z - this.real.z);
      this.aimArc();
      this.announce(LOOSEHEM_ATTACKS[this.attack].call);
    }
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact" || this.stage === "cast") {
      const warning = this.stage !== "impact";
      const f = 1 - this.left / (warning ? LOOSEHEM_ATTACKS[this.attack].tell : IMPACT);
      this.arc.material.opacity = warning ? 0.48 + f * 0.24 : 0.91 - f * 0.39;
      clip = this.attack === "hem" ? "Special" : "Attack";
      at = warning ? 0.05 + f * 0.38 : 0.43 + f * 0.53;
    } else if (this.stage === "open" || this.stage === "parried" || this.stage === "dead") {
      clip = this.stage === "dead" ? "Death" : "Hit";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actors[0].duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    for (const actor of this.actors) if (actor.root.visible) {
      actor.root.rotation.y = this.yaw;
      actor.pose(clip, dt, at);
    }
    for (let i = 0; i < this.fizzles.length; i++) {
      const mesh = this.fizzles[i];
      if (!mesh.visible) continue;
      this.fizzleLeft[i] -= dt;
      const f = Math.max(0, this.fizzleLeft[i] / FIZZLE);
      mesh.visible = f > 0;
      mesh.material.opacity = 0.78 * f;
      mesh.scale.setScalar(1 + (1 - f) * 0.8);
    }
  }

  dispose() {
    for (const mesh of [this.arc, this.hem, ...this.fizzles]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const actor of this.actors) {
      actor.root.removeFromParent();
      actor.dispose();
    }
  }
}

export async function loadLoosehemActors() {
  const template = await loadGobkit(LOOSEHEM.model);
  const make = () => {
    const actor = new ModelActor(template, 1);
    groundActor(actor, 1.9);
    return actor;
  };
  return [make(), make(), make()] as const;
}
