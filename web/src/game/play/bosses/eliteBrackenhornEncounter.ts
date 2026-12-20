import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { toWorld } from "../../data/zones";
import { loadModel, ModelActor } from "../../engine/models";
import { tag } from "../../engine/tag";
import {
  BRACKENHORN, BRACKENHORN_ATTACK_CLIP, BRACKENHORN_ATTACKS, BRACKENHORN_ERUPTION, BRACKENHORN_VICTORY,
  brackenhornAttack, brackenhornDefense, brackenhornFollowup, brackenhornHits, brackenhornMaxHp, brackenhornOrders,
  type BrackenhornAttack,
} from "./eliteBrackenhornProposal";

const home = toWorld(BRACKENHORN.arena.zone, BRACKENHORN.arena.x, BRACKENHORN.arena.z);
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "hot" | "recover" | "stagger" | "dead" | "withdrawn";
const SECTORS = 40;
const BANDS = [0, 0.075, 0.3, 0.5, 0.7, 0.925, 1] as const;

function groundTell() {
  const geometry = new BufferGeometry();
  const coords = new Float32Array(BANDS.length * (SECTORS + 1) * 3);
  const colors = coords.slice();
  const indices: number[] = [];
  for (let row = 0; row < BANDS.length; row++) {
    for (let col = 0; col <= SECTORS; col++) {
      const i = row * (SECTORS + 1) + col;
      const edge = row === 0 || row === BANDS.length - 1 || col === 0 || col === SECTORS;
      colors.fill(edge ? 1 : 0.42, i * 3, i * 3 + 3);
      if (row > 0 && col > 0) {
        const j = i - SECTORS - 1;
        indices.push(j - 1, j, i, j - 1, i, i - 1);
      }
    }
  }
  geometry.setAttribute("position", new BufferAttribute(coords, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  const mesh = tag(new Mesh(geometry, material), "fx");
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

export class EliteBrackenhornEncounter {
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
  private attack: BrackenhornAttack = "rake";
  private readonly tell = groundTell();
  private spent = false;
  private clip = "Idle";
  private progress = 0;
  private lastDefense: string | null = null;

  constructor(private actor: ModelActor, private ground: (x: number, z: number) => number,
    private announce: (message: string) => void, party: number) {
    this.hp = this.maxHp = brackenhornMaxHp(party);
    this.actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    this.actor.root.position.set(this.x, this.ground(this.x, this.z), this.z);
    this.actor.root.parent?.add(this.tell);
    this.announce(BRACKENHORN.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const head = this.actor.node("Head");
    head?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, phase: this.phase, enraged: this.enraged,
      vitality: this.vitality, attack: this.attack, clip: this.clip, progress: this.progress, yaw: this.yaw,
      decal: this.tell.visible, head: head?.matrixWorld.toArray(), defense: this.lastDefense, x: this.x, z: this.z };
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
      this.announce(BRACKENHORN_VICTORY);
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
    const defense = brackenhornDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && frontal ? p.blockT : null);
    this.lastDefense = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(BRACKENHORN_ATTACKS[this.attack].damage * this.damageScale * defense.multiplier));
    return defense.result;
  }

  private warn(attack: BrackenhornAttack) {
    this.attack = attack;
    this.lastDefense = null;
    const a = BRACKENHORN_ATTACKS[attack];
    const half = a.shape === "cone" ? a.half : Math.PI;
    const pos = this.tell.geometry.getAttribute("position");
    for (let row = 0; row < BANDS.length; row++) {
      const radius = a.inner + (a.outer - a.inner) * BANDS[row];
      for (let col = 0; col <= SECTORS; col++) {
        const angle = this.yaw + (2 * col / SECTORS - 1) * half;
        const x = this.x + radius * Math.sin(angle), z = this.z + radius * Math.cos(angle);
        pos.setXYZ(row * (SECTORS + 1) + col, x, this.ground(x, z) + 0.13, z);
      }
    }
    pos.needsUpdate = true;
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
    const orders = brackenhornOrders(this.hp, this.maxHp, this.seconds);
    const dx = p.x - this.x, dz = p.z - this.z;
    if (this.left <= 0) {
      if (this.stage === "tell") {
        if (BRACKENHORN_ATTACKS[this.attack].shape === "ring") {
          this.spent = false;
          this.lastDefense = "miss";
          this.enter("hot", BRACKENHORN_ERUPTION);
          this.announce(this.attack === "inner" ? "Inner ring erupting!" : "Outer ring erupting!");
        } else {
          const result = brackenhornHits(this.attack, dx, dz, this.yaw) ? this.defend(p) : "miss";
          this.lastDefense = result;
          if (result === "parried") this.enter("stagger", 1.15);
          else this.enter("recover", orders.recovery);
        }
      } else if (this.stage === "hot") {
        const followup = brackenhornFollowup(this.attack);
        if (followup) this.warn(followup);
        else this.enter("recover", orders.recovery);
      } else if (orders.phase !== this.phase || orders.enraged !== this.enraged) {
        if (orders.phase !== this.phase) this.index = 0;
        this.phase = orders.phase;
        this.enraged = orders.enraged;
        this.damageScale = orders.damageScale;
        this.announce(this.enraged ? "Enraged — Brackenhorn recovers faster." : "Phase 2 — watch for the two-beat Antler Stomp.");
        this.enter("ready", 0.58);
      } else {
        this.yaw = Math.atan2(dx, dz);
        this.warn(brackenhornAttack(this.phase, this.index++));
      }
    }
    if (this.stage === "hot" && !this.spent && brackenhornHits(this.attack, dx, dz, this.yaw)) {
      this.spent = true;
      this.defend(p);
    }
    if (!this.vitality) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    }
  }

  private draw(dt: number) {
    const a = BRACKENHORN_ATTACKS[this.attack];
    this.actor.root.rotation.y = this.yaw;
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "hot") {
      const hot = this.stage === "hot";
      const f = hot ? 1 - this.left / BRACKENHORN_ERUPTION : 1 - this.left / a.tell;
      this.tell.material.opacity = hot ? 0.98 - f * 0.27 : 0.4 + f * 0.34;
      clip = BRACKENHORN_ATTACK_CLIP;
      at = hot ? 0.7 + f * 0.29 : f * 0.69;
    } else if (this.stage === "recover") {
      clip = BRACKENHORN_ATTACK_CLIP;
      at = Math.min(0.99, this.progress + dt * 2);
    } else if (this.stage === "stagger") clip = "Idle_HitReact_Left";
    else if (this.stage === "dead") {
      clip = "Death";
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

export async function loadBrackenhornActor() {
  return new ModelActor(await loadModel(BRACKENHORN.model), 1, 1, 0xc89869).fit(2.95);
}
