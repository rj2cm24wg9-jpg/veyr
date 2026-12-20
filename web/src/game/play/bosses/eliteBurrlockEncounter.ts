import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { stumpGeo } from "../../engine/kit";
import { ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import { groundActor, loadGobkit } from "../gobkit";
import {
  BURRLOCK, BURRLOCK_ATTACKS, BURRLOCK_OPEN, BURRLOCK_POSE_BONE, BURRLOCK_VICTORY,
  burrlockDefense, burrlockHitch, burrlockInArc, burrlockMaxHp, burrlockMove, burrlockOrders, type BurrlockAttack, type BurrlockStrike,
} from "./eliteBurrlockProposal";

const SECTIONS = 20;
const RADII = [0, 0.48, 0.94, 1];
const IMPACT = 0.24;
const SNAP = 0.35;
const CYAN = 0x74ffe4;
const UP = new Vector3(0, 1, 0);
type Fighter = { x: number; y: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "impact" | "recover" | "stagger" | "dead" | "withdrawn";

function groundTell() {
  const geometry = new BufferGeometry();
  const positions = new Float32Array((SECTIONS + 1) * RADII.length * 3);
  const colors = positions.slice();
  const indices: number[] = [];
  for (let a = 0; a <= SECTIONS; a++) {
    for (let r = 0; r < RADII.length; r++) {
      const i = a * RADII.length + r;
      colors.fill(a === 0 || a === SECTIONS || r >= 2 ? 1 : 0.45, i * 3, i * 3 + 3);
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

export class EliteBurrlockEncounter {
  private readonly x = BURRLOCK.arena.x;
  private readonly z = BURRLOCK.arena.z;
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
  private attack: BurrlockAttack = "jab";
  private clip = "Idle";
  private progress = 0;
  private result: string | null = null;
  private readonly tell = groundTell();
  private readonly rope = tag(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xffcf72 })), "fx");
  private readonly stump = tag(new Mesh(stumpGeo(BURRLOCK.cover.radius, BURRLOCK.cover.height), new MeshBasicMaterial({ vertexColors: true })), "prop");
  private readonly mark = tag(new Mesh(new CylinderGeometry(BURRLOCK.cover.radius * 0.97, BURRLOCK.cover.radius, 0.12, 9, 1, true),
    new MeshBasicMaterial({ color: CYAN, side: DoubleSide, forceSinglePass: true })), "fx");
  private readonly ropeFrom = new Vector3();
  private readonly ropeTo = new Vector3();
  private readonly ropeAxis = new Vector3();

  constructor(private actor: ModelActor, private ground: (x: number, z: number) => number,
    private announce: (message: string) => void, party: number) {
    this.hp = this.maxHp = burrlockMaxHp(party);
    tag(this.actor.root, "actor");
    this.actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    this.actor.root.position.set(this.x, this.actor.root.position.y + this.ground(this.x, this.z), this.z);
    const cx = this.x + BURRLOCK.cover.x, cz = this.z + BURRLOCK.cover.z;
    this.stump.position.set(cx, this.ground(cx, cz), cz);
    this.mark.position.copy(this.stump.position);
    this.mark.position.y += BURRLOCK.cover.height * 0.79;
    this.rope.visible = false;
    this.actor.root.parent?.add(this.tell, this.rope, this.stump, this.mark);
    this.announce(BURRLOCK.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const joint = this.actor.node(BURRLOCK_POSE_BONE);
    joint?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, phase: this.phase, enraged: this.enraged,
      vitality: this.vitality, attack: this.attack, clip: this.clip, progress: this.progress, yaw: this.yaw,
      tell: this.tell.visible, tether: this.rope.visible, result: this.result, joint: joint?.matrixWorld.toArray() };
  }

  swing(p: Readonly<Fighter>, range: number, heavy: boolean) {
    if (!burrlockInArc(this.x - p.x, this.z - p.z, p.yaw, { reach: range + (heavy ? 0.9 : 0.7), angle: heavy ? 1.1 : 0.8 })) return false;
    return this.hit(heavy ? 24 : 15);
  }

  hit(damage: number) {
    if (!this.active || !Number.isFinite(damage) || damage <= 0) return false;
    const multiplier = this.stage === "stagger" ? BURRLOCK_OPEN.multiplier : 1;
    this.hp = Math.max(0, this.hp - Math.round(damage * multiplier));
    if (!this.hp) {
      this.enter("dead");
      this.announce(BURRLOCK_VICTORY);
    }
    return true;
  }

  private enter(stage: Stage, left = 0) {
    this.stage = stage;
    this.left = left;
    this.tell.visible = this.attack !== "hitch" && (stage === "tell" || stage === "impact");
    this.rope.visible = this.attack === "hitch" && (stage === "tell" || stage === "impact");
  }

  private markStrike(attack: BurrlockStrike) {
    const { angle, reach } = BURRLOCK_ATTACKS[attack];
    const pos = this.tell.geometry.getAttribute("position");
    for (let a = 0; a <= SECTIONS; a++) {
      const heading = this.yaw + angle * (2 * a / SECTIONS - 1);
      for (let r = 0; r < RADII.length; r++) {
        const x = this.x + reach * RADII[r] * Math.sin(heading);
        const z = this.z + reach * RADII[r] * Math.cos(heading);
        pos.setXYZ(a * RADII.length + r, x, this.ground(x, z) + 0.12, z);
      }
    }
    pos.needsUpdate = true;
    this.tell.material.color.setHex(attack === "jab" ? 0xffd28c : 0xffae70);
  }

  update(dt: number, p: Readonly<Fighter>) {
    if (this.active) this.advance(dt, p);
    this.draw(dt, p);
  }

  private advance(dt: number, p: Readonly<Fighter>) {
    this.seconds += dt;
    this.left -= dt;
    const dx = p.x - this.x, dz = p.z - this.z;
    if (this.stage === "tell" && this.attack === "hitch" && burrlockHitch(dx, dz) === "snapped") {
      this.result = "snapped";
      this.enter("stagger", BURRLOCK_OPEN.seconds);
      this.announce("Tether snapped at the stump — Burrlock is staggered!");
      return;
    }
    if (this.left > 0) return;
    const orders = burrlockOrders(this.hp, this.maxHp, this.seconds);
    if (this.stage === "tell") {
      const a = BURRLOCK_ATTACKS[this.attack];
      const inRange = this.attack === "hitch" ? burrlockHitch(dx, dz) === "connected"
        : burrlockInArc(dx, dz, this.yaw, BURRLOCK_ATTACKS[this.attack]);
      this.result = "miss";
      if (inRange) {
        const facing = burrlockInArc(-dx, -dz, p.yaw, { reach: Infinity, angle: 1.4 });
        const defense = burrlockDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && facing ? p.blockT : null);
        this.result = defense.result;
        this.vitality = Math.max(0, this.vitality - Math.round(a.damage * orders.damageScale * defense.multiplier));
      }
      this.enter("impact", IMPACT);
      if (!this.vitality) {
        this.enter("withdrawn");
        this.announce("Sparring ended — your character and rewards are unchanged.");
      }
    } else if (this.stage === "impact") {
      if (this.result === "parried") this.enter("stagger", BURRLOCK_OPEN.seconds);
      else this.enter("recover", orders.recovery);
    } else if (orders.phase !== this.phase || orders.enraged !== this.enraged) {
      if (orders.phase !== this.phase) this.turn = 0;
      this.phase = orders.phase;
      this.enraged = orders.enraged;
      this.announce(this.enraged ? "Enraged — Burrlock recovers faster." : "Phase 2 — watch for more Bramble Hitches.");
      this.enter("ready", 0.65);
    } else {
      this.yaw = Math.atan2(dx, dz);
      this.attack = burrlockMove(this.phase, this.turn++);
      this.result = null;
      if (this.attack !== "hitch") this.markStrike(this.attack);
      this.enter("tell", BURRLOCK_ATTACKS[this.attack].tell);
      this.announce(BURRLOCK_ATTACKS[this.attack].call);
    }
  }

  private draw(dt: number, p: Readonly<Fighter>) {
    this.actor.root.rotation.y = this.yaw;
    const a = BURRLOCK_ATTACKS[this.attack];
    const snapping = this.stage === "stagger" && this.result === "snapped" && this.left >= BURRLOCK_OPEN.seconds - SNAP;
    if (this.attack === "hitch" && (this.stage === "tell" || this.stage === "impact" || snapping)) {
      this.ropeFrom.set(this.x, this.actor.root.position.y + 0.87, this.z);
      this.ropeTo.set(p.x, p.y + 0.9, p.z);
      if (snapping) this.ropeTo.lerp(this.ropeFrom, 0.73 + 0.27 * (BURRLOCK_OPEN.seconds - this.left) / SNAP);
      const length = this.ropeAxis.subVectors(this.ropeTo, this.ropeFrom).length();
      this.rope.visible = length > 0.01;
      if (this.rope.visible) {
        this.rope.position.lerpVectors(this.ropeFrom, this.ropeTo, 0.5);
        this.rope.quaternion.setFromUnitVectors(UP, this.ropeAxis.multiplyScalar(1 / length));
        const width = this.stage === "impact" ? 0.12 : 0.065;
        this.rope.scale.set(width, length, width);
        this.rope.material.color.setHex(snapping ? CYAN : this.stage === "impact" ? 0xff8555 : 0xffcf72);
      }
    } else this.rope.visible = false;

    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "impact") {
      const warning = this.stage === "tell";
      const f = 1 - this.left / (warning ? a.tell : IMPACT);
      this.tell.material.opacity = warning ? 0.49 + f * 0.23 : 0.94 - f * 0.38;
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
    for (const mesh of [this.tell, this.rope, this.stump, this.mark]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadBurrlockActor() {
  const actor = new ModelActor(await loadGobkit(BURRLOCK.model), 1);
  groundActor(actor, 2.0);
  return actor;
}
