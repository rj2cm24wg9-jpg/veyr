import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { toWorld } from "../../data/zones";
import { lowTier } from "../../engine/lowTier";
import { ADV_HEAD, loadAdventurer, ModelActor } from "../../engine/models";
import { mergeSkinnedParts } from "../../engine/partmerge";
import { tag } from "../../engine/tag";
import {
  TOLLBREAKER, TOLLBREAKER_ATTACKS, TOLLBREAKER_GUARD, TOLLBREAKER_VICTORY, tollbreakerDefense, tollbreakerInArc,
  tollbreakerMaxHp, tollbreakerMove, tollbreakerOrders, tollbreakerStrike, type TollbreakerAttack,
} from "./eliteTollbreakerProposal";

const home = toWorld(TOLLBREAKER.arena.zone, TOLLBREAKER.arena.x, TOLLBREAKER.arena.z);
const SECTIONS = 24;
const RADII = [0, 0.34, 0.94, 1];
const IMPACT = 0.23;
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "guard" | "tell" | "impact" | "recover" | "exposed" | "dead" | "withdrawn";

function groundArc() {
  const geometry = new BufferGeometry();
  const positions = new Float32Array((SECTIONS + 1) * RADII.length * 3);
  const colors = positions.slice();
  const indices: number[] = [];
  for (let a = 0; a <= SECTIONS; a++) {
    for (let r = 0; r < RADII.length; r++) {
      const i = a * RADII.length + r;
      colors.fill(a === 0 || a === SECTIONS || r >= 2 ? 1 : 0.48, i * 3, i * 3 + 3);
      if (a && r) {
        const j = i - RADII.length;
        indices.push(j - 1, j, i, j - 1, i, i - 1);
      }
    }
  }
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  const mesh = tag(new Mesh(geometry, material), "fx");
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

export class EliteTollbreakerEncounter {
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
  private attack: TollbreakerAttack = "cut";
  private readonly arc = groundArc();
  private clip = "Idle";
  private progress = 0;
  private defense: string | null = null;

  constructor(private actor: ModelActor, private ground: (x: number, z: number) => number,
    private announce: (message: string) => void, party: number) {
    this.hp = this.maxHp = tollbreakerMaxHp(party);
    this.actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    this.actor.root.position.set(home.x, this.ground(home.x, home.z), home.z);
    this.actor.root.parent?.add(this.arc);
    this.announce(TOLLBREAKER.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const hand = this.actor.node("handr");
    hand?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, phase: this.phase, enraged: this.enraged,
      vitality: this.vitality, attack: this.attack, clip: this.clip, progress: this.progress, yaw: this.yaw,
      arc: this.arc.visible, hand: hand?.matrixWorld.toArray(), defense: this.defense, ...home };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    const yaw = p.yaw;
    if (!tollbreakerInArc(home.x - p.x, home.z - p.z, yaw, { reach: range + (heavy ? 0.9 : 0.7), angle: heavy ? 1.1 : 0.8 })) return false;
    return this.hit(p, heavy ? 24 : 15);
  }

  hit(p: Readonly<Fighter>, damage: number) {
    if (!this.active || !Number.isFinite(damage) || damage <= 0) return false;
    const dx = p.x - home.x, dz = p.z - home.z;
    const response = tollbreakerStrike(this.stage === "guard", dx, dz, this.yaw);
    if (response === "riposte") {
      this.yaw = Math.atan2(dx, dz);
      this.warn("riposte");
      return false;
    }
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(TOLLBREAKER_VICTORY);
    } else if (response === "punish") {
      this.enter("exposed", TOLLBREAKER_GUARD.punish);
      this.announce("Flank punish — you slipped past the guard.");
    }
    return true;
  }

  private enter(stage: Stage, left = 0) {
    this.stage = stage;
    this.left = left;
    this.arc.visible = stage === "guard" || stage === "tell" || stage === "impact";
  }

  private mark({ angle, reach }: { angle: number; reach: number }, color: number) {
    const pos = this.arc.geometry.getAttribute("position");
    for (let a = 0; a <= SECTIONS; a++) {
      const heading = this.yaw + angle * (2 * a / SECTIONS - 1);
      for (let r = 0; r < RADII.length; r++) {
        const x = home.x + reach * RADII[r] * Math.sin(heading);
        const z = home.z + reach * RADII[r] * Math.cos(heading);
        pos.setXYZ(a * RADII.length + r, x, this.ground(x, z) + 0.13, z);
      }
    }
    pos.needsUpdate = true;
    this.arc.material.color.setHex(color);
  }

  private warn(attack: TollbreakerAttack) {
    this.attack = attack;
    this.defense = null;
    const a = TOLLBREAKER_ATTACKS[attack];
    this.mark(a, attack === "riposte" ? 0xff904f : 0xffca7b);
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
    if (this.left > 0) return;
    const orders = tollbreakerOrders(this.hp, this.maxHp, this.seconds);
    const dx = p.x - home.x, dz = p.z - home.z;
    if (this.stage === "tell") {
      const a = TOLLBREAKER_ATTACKS[this.attack];
      this.defense = "miss";
      if (tollbreakerInArc(dx, dz, this.yaw, a)) {
        const facing = tollbreakerInArc(-dx, -dz, p.yaw, { reach: Infinity, angle: 1.4 });
        const defense = tollbreakerDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
        this.defense = defense.result;
        this.vitality = Math.max(0, this.vitality - Math.round(a.damage * orders.damageScale * defense.multiplier));
      }
      this.enter("impact", IMPACT);
      this.arc.material.color.setHex(0xff8757);
      if (!this.vitality) {
        this.enter("withdrawn");
        this.announce("Sparring ended — your character and rewards are unchanged.");
      }
    } else if (this.stage === "impact") {
      this.enter(this.defense === "parried" ? "exposed" : "recover", this.defense === "parried" ? TOLLBREAKER_GUARD.punish : orders.recovery);
    } else if (this.stage === "guard") {
      this.enter("exposed", TOLLBREAKER_GUARD.punish);
      this.announce("Guard spent — punish while the blade is down.");
    } else if (orders.phase !== this.phase || orders.enraged !== this.enraged) {
      if (orders.phase !== this.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — the Tollbreaker recovers faster." : "Phase 2 — the Tollbreaker guards more often.");
      this.enter("ready", 0.65);
    } else {
      this.yaw = Math.atan2(dx, dz);
      const move = tollbreakerMove(this.phase, this.turn++);
      if (move === "guard") {
        this.mark(TOLLBREAKER_GUARD, 0x83dfff);
        this.enter("guard", TOLLBREAKER_GUARD.hold);
        this.announce("Frontal Guard — flank or wait for the blade to drop.");
      } else this.warn(move);
    }
  }

  private draw(dt: number) {
    this.actor.root.rotation.y = this.yaw;
    let clip = "Idle", at: number | undefined;
    const a = TOLLBREAKER_ATTACKS[this.attack];
    if (this.stage === "guard") {
      clip = TOLLBREAKER_GUARD.clip;
      at = Math.min(0.52, 0.08 + (TOLLBREAKER_GUARD.hold - this.left) * 1.2);
      this.arc.material.opacity = 0.62;
    } else if (this.stage === "tell" || this.stage === "impact") {
      const warning = this.stage === "tell";
      const f = 1 - this.left / (warning ? a.tell : IMPACT);
      clip = a.clip;
      at = warning ? 0.04 + f * 0.38 : 0.42 + f * 0.5;
      this.arc.material.opacity = warning ? 0.45 + f * 0.25 : 0.94 - f * 0.4;
    } else if (this.stage === "recover" && this.clip === a.clip && this.progress < 0.99) {
      clip = a.clip;
      at = Math.min(0.99, this.progress + dt / this.actor.duration(clip));
    } else if (this.stage === "exposed") clip = "Hit_A";
    else if (this.stage === "dead") {
      clip = "Death_A";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt / this.actor.duration(clip));
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    this.arc.removeFromParent();
    this.arc.geometry.dispose();
    this.arc.material.dispose();
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadTollbreakerActor() {
  const [body, clips] = await loadAdventurer(TOLLBREAKER.body);
  const actor = new ModelActor(body, 1.03, ADV_HEAD, 0xe1ccb7, clips).emptyHands();
  const knife = actor.handR?.getObjectByName("Knife");
  if (knife) knife.visible = true;
  if (lowTier()) mergeSkinnedParts(actor);
  return actor;
}
