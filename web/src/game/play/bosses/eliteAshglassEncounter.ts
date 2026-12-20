import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, PropertyBinding } from "three";
import { toWorld } from "../../data/zones";
import { lowTier } from "../../engine/lowTier";
import { loadModel, ModelActor } from "../../engine/models";
import { mergeSkinnedParts } from "../../engine/partmerge";
import { tag } from "../../engine/tag";
import {
  ASHGLASS, ASHGLASS_ATTACKS, ASHGLASS_CAST, ASHGLASS_CAST_BONE, ASHGLASS_ERUPTION, ASHGLASS_VICTORY, ashglassAttack, ashglassBeamFrame,
  ashglassDefense, ashglassHits, ashglassMaxHp, ashglassOrders, type AshglassAttack,
} from "./eliteAshglassProposal";

const home = toWorld(ASHGLASS.arena.zone, ASHGLASS.arena.x, ASHGLASS.arena.z);
const castBone = PropertyBinding.sanitizeNodeName(ASHGLASS_CAST_BONE);
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "hot" | "recover" | "stagger" | "dead" | "withdrawn";
const STEPS = 24;
const STRIP = [-1, -0.84, 0, 0.84, 1] as const;
const VERTICES_PER_BEAM = (STEPS + 1) * STRIP.length;
const INDICES_PER_BEAM = STEPS * (STRIP.length - 1) * 6;

function beamTell() {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(2 * VERTICES_PER_BEAM * 3);
  const colors = positions.slice();
  const indices = new Uint16Array(2 * INDICES_PER_BEAM);
  let next = 0;
  for (let beam = 0; beam < 2; beam++) {
    for (let row = 0; row <= STEPS; row++) {
      for (let col = 0; col < STRIP.length; col++) {
        const i = beam * VERTICES_PER_BEAM + row * STRIP.length + col;
        const edge = row === 0 || row === STEPS || col === 0 || col === STRIP.length - 1;
        colors.fill(edge ? 1 : 0.47, i * 3, i * 3 + 3);
        if (row > 0 && col > 0) {
          const j = i - STRIP.length;
          indices.set([j - 1, j, i, j - 1, i, i - 1], next);
          next += 6;
        }
      }
    }
  }
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  const mesh = tag(new Mesh(geometry, material), "fx");
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

export class EliteAshglassEncounter {
  readonly x = home.x;
  readonly z = home.z;
  private readonly maxHp: number;
  private hp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.6;
  private seconds = 0;
  private yaw = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private damageScale = 1;
  private index = 0;
  private attack: AshglassAttack = "bolt";
  private readonly tell = beamTell();
  private spent = false;
  private clip: string = "Idle";
  private progress = 0;
  private lastDefense: string | null = null;

  constructor(private actor: ModelActor, private ground: (x: number, z: number) => number,
    private announce: (message: string) => void, party: number) {
    this.hp = this.maxHp = ashglassMaxHp(party);
    this.actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    this.actor.root.position.set(this.x, this.ground(this.x, this.z), this.z);
    this.actor.root.parent?.add(this.tell);
    this.announce(ASHGLASS.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const hand = this.actor.node(castBone);
    hand?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, phase: this.phase, enraged: this.enraged,
      vitality: this.vitality, attack: this.attack, clip: this.clip, progress: this.progress, yaw: this.yaw,
      beams: this.tell.visible ? ASHGLASS_ATTACKS[this.attack].beams.length : 0,
      hand: hand?.matrixWorld.toArray(), defense: this.lastDefense, x: this.x, z: this.z };
  }

  private enter(stage: Stage, left = 0) {
    this.stage = stage;
    this.left = left;
    this.tell.visible = stage === "tell" || stage === "hot";
  }

  hit(damage: number) {
    if (!this.active || !Number.isFinite(damage) || damage <= 0) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(ASHGLASS_VICTORY);
    }
    return true;
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    const dx = this.x - p.x, dz = this.z - p.z;
    return Math.hypot(dx, dz) <= range + (heavy ? 0.9 : 0.7)
      && Math.cos(Math.atan2(dx, dz) - p.yaw) >= Math.cos(heavy ? 1.1 : 0.8) && this.hit(heavy ? 24 : 15);
  }

  private defend(p: Readonly<Fighter>) {
    const frontal = Math.cos(Math.atan2(this.x - p.x, this.z - p.z) - p.yaw) >= Math.cos(1.4);
    const defense = ashglassDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && frontal ? p.blockT : null);
    this.lastDefense = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(ASHGLASS_ATTACKS[this.attack].damage * this.damageScale * defense.multiplier));
    return defense.result;
  }

  private warn() {
    const a = ASHGLASS_ATTACKS[this.attack];
    const pos = this.tell.geometry.getAttribute("position");
    a.beams.forEach((beam, index) => {
      const { x: ox, z: oz, fx, fz } = ashglassBeamFrame(beam, this.yaw);
      for (let row = 0; row <= STEPS; row++) {
        const distance = beam.length * row / STEPS;
        for (let col = 0; col < STRIP.length; col++) {
          const side = beam.width * STRIP[col];
          const x = this.x + ox + fx * distance + fz * side;
          const z = this.z + oz + fz * distance - fx * side;
          pos.setXYZ(index * VERTICES_PER_BEAM + row * STRIP.length + col, x, this.ground(x, z) + 0.12, z);
        }
      }
    });
    pos.needsUpdate = true;
    this.tell.geometry.setDrawRange(0, a.beams.length * INDICES_PER_BEAM);
    this.tell.material.color.setHex(a.color);
    this.enter("tell", a.tell);
    this.announce(a.call);
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    this.draw(dt);
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.seconds += dt;
    this.left -= dt;
    const orders = ashglassOrders(this.hp, this.maxHp, this.seconds);
    const dx = p.x - this.x, dz = p.z - this.z;
    if (this.left <= 0) {
      if (this.stage === "tell") {
        this.lastDefense = "miss";
        if (this.attack === "sweep") {
          this.spent = false;
          this.enter("hot", ASHGLASS_ERUPTION);
          this.tell.material.color.setHex(0xffbc91);
          this.announce("Cinder Sweep erupting — stay in the clear lane!");
        } else {
          const result = ashglassHits(this.attack, dx, dz, this.yaw) ? this.defend(p) : "miss";
          if (result === "parried") this.enter("stagger", 1.15);
          else this.enter("recover", orders.recovery);
        }
      } else if (this.stage === "hot") {
        this.enter("recover", orders.recovery);
      } else if (orders.phase !== this.phase || orders.enraged !== this.enraged) {
        if (orders.phase !== this.phase) this.index = 0;
        this.phase = orders.phase;
        this.enraged = orders.enraged;
        this.damageScale = orders.damageScale;
        this.announce(this.enraged ? "Enraged — Ashglass recovers faster." : "Phase 2 — watch for the diverging Cinder Sweep.");
        this.enter("ready", 0.58);
      } else {
        this.yaw = Math.atan2(dx, dz);
        this.attack = ashglassAttack(this.phase, this.index++);
        this.lastDefense = null;
        this.warn();
      }
    }
    if (this.stage === "hot" && !this.spent && ashglassHits(this.attack, dx, dz, this.yaw)) {
      this.spent = true;
      this.defend(p);
    }
    if (!this.vitality) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    }
  }

  private draw(dt: number) {
    this.actor.root.rotation.y = this.yaw;
    let clip: string = "Idle", at: number | undefined;
    if (this.stage === "tell") {
      const f = 1 - this.left / ASHGLASS_ATTACKS[this.attack].tell;
      this.tell.material.opacity = 0.4 + f * 0.32;
      clip = ASHGLASS_CAST.raise;
      at = 0.08 + f * 0.8;
    } else if (this.stage === "hot" || this.stage === "recover") {
      const hot = this.stage === "hot";
      const f = hot ? 1 - this.left / ASHGLASS_ERUPTION : 0;
      if (hot) this.tell.material.opacity = 0.98 - f * 0.26;
      clip = ASHGLASS_CAST.shoot;
      at = hot ? 0.42 + f * 0.36 : Math.min(0.99, (this.clip === clip ? this.progress : 0.4) + dt * 2);
    } else if (this.stage === "stagger") clip = "Hit_A";
    else if (this.stage === "dead") {
      clip = "Death_A";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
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

export async function loadAshglassActor() {
  const actor = new ModelActor(await loadModel(ASHGLASS.model), 1.38, 1, 0xe5c28f);
  if (lowTier()) mergeSkinnedParts(actor);
  return actor;
}
