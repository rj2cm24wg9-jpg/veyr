import * as THREE from "three";
import { loadModel, ModelActor } from "../../engine/models";
import type { HurtOpts, PlayerState } from "../env";
import { MUSTER_ATTACKS, MUSTERER, MusterSchedule, musterHits, musterParty, type MusterTell } from "./slot12Rules.ts";

type Fighter = { x: number; z: number; hp: number; actor: ModelActor };
export type PreviewDefense = "parry" | "dodge" | "block" | "hit";
type PreviewEnv = {
  player: PlayerState;
  groundAt: (x: number, z: number) => number;
  hurt: (damage: number, x: number, z: number, opts: HurtOpts, report: (result: PreviewDefense) => void) => void;
};

const COLORS = { cut: 0xe6be60, thrust: 0x81d7ea, lane: 0xf18e50, wave: 0xad99fa, add: 0xe6be60 } as const;

export class MustererPreview {
  static async create(root: THREE.Object3D, overlay: HTMLElement, env: PreviewEnv, x: number, z: number, party: number) {
    const [mage, minion] = await Promise.all([
      loadModel("/models/skeleton_mage.glb"), loadModel("/models/skeleton_minion.glb"),
    ]);
    return new MustererPreview(root, overlay, env, x, z, party, mage, minion);
  }

  readonly max: number;
  hp: number;
  private group = new THREE.Group();
  private panel = document.createElement("div");
  private mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide,
  }));
  private schedule = new MusterSchedule();
  private tell: MusterTell | null = null;
  private wait = 0.55;
  private adds: Fighter[] = [];
  private addCount: number;
  private currentAdd = 0;
  private actor: ModelActor;
  private result: PreviewDefense | "miss" | null = null;
  private defeated = false;

  private constructor(
    root: THREE.Object3D, overlay: HTMLElement, private env: PreviewEnv, readonly x: number, readonly z: number,
    party: number, mage: Awaited<ReturnType<typeof loadModel>>, private minion: Awaited<ReturnType<typeof loadModel>>,
  ) {
    const size = musterParty(party);
    this.hp = this.max = size.max;
    this.addCount = size.adds;
    this.actor = new ModelActor(mage, 1.65, 1, 0xd6cab3);
    this.actor.root.position.set(x, env.groundAt(x, z), z);
    this.group.add(this.actor.root, this.mesh);
    this.mesh.visible = false;
    root.add(this.group);
    this.panel.setAttribute("role", "status");
    this.panel.style.cssText = "position:absolute;bottom:calc(clamp(14px, 150vh - 720px, 205px) + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(310px,56vw);padding:8px;text-align:center;white-space:pre-line;border:1px solid #e2bd77;border-radius:8px;background:#171019;color:#fff1ce;font:600 14px/1.35 system-ui;pointer-events:none;z-index:5";
    overlay.appendChild(this.panel);
    this.renderStatus();
  }

  get fighting() { return this.hp > 0 && !this.defeated; }
  get targets() { return this.adds.filter((add) => add.hp > 0); }

  hit(damage: number, target: { hp: number } = this) {
    if (!this.fighting || target.hp <= 0) return 0;
    const dealt = Math.min(target.hp, damage);
    target.hp -= dealt;
    if (this.hp <= 0) this.finish();
    return dealt;
  }

  finish(defeated = false) {
    this.defeated = defeated;
    this.tell = null;
    this.mesh.visible = false;
    this.actor.root.visible = this.hp > 0;
    for (const add of this.adds) add.actor.root.visible = false;
    this.renderStatus();
  }

  read() {
    return {
      hp: this.hp, max: this.max, phase: this.schedule.phase, tell: this.tell?.move ?? null,
      remaining: this.tell?.remaining ?? 0, marker: this.mesh.visible, adds: this.fighting ? this.targets.length : 0,
      result: this.result, origin: { x: this.x, z: this.z }, defeated: this.defeated,
    };
  }

  private renderStatus() {
    const status = !this.fighting ? (this.defeated ? "Preview defeated — restart to retry" : "Preview cleared — no rewards")
      : this.tell ? MUSTER_ATTACKS[this.tell.move].label : this.result ?? "Ready";
    const label = `${MUSTERER.name} · ${this.hp}/${this.max} · ${this.schedule.phase === 3 ? "ENRAGED" : `Phase ${this.schedule.phase}`} · Adds ${this.read().adds}\n${status}`;
    if (this.panel.innerText !== label) this.panel.innerText = label;
  }

  private showTell(tell: MusterTell) {
    const attack = MUSTER_ATTACKS[tell.move];
    const positions: number[] = [];
    const indices: number[] = [];
    const length = attack.length || 3.6;
    const width = attack.halfWidth || 3.6;
    const start = tell.move === "wave" ? -1.8 : 0;
    const n = Math.ceil(length);
    for (let i = 0; i <= n; i++) {
      const along = start + length * i / n;
      for (const across of [-width, width]) {
        const x = tell.x + Math.sin(tell.yaw) * along + Math.cos(tell.yaw) * across;
        const z = tell.z + Math.cos(tell.yaw) * along - Math.sin(tell.yaw) * across;
        positions.push(x, this.env.groundAt(x, z) + 0.12, z);
      }
      const j = i * 2;
      if (i < n) indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.BufferGeometry();
    this.mesh.geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    this.mesh.geometry.setIndex(indices);
    this.mesh.geometry.computeBoundingSphere();
    this.mesh.material.color.setHex(COLORS[tell.move]);
    this.mesh.visible = true;
  }

  private summon() {
    for (let i = 0; i < this.addCount; i++) {
      const x = this.x + (i === 0 ? -3 : 3);
      const z = this.z + 1.5;
      const actor = new ModelActor(this.minion, 1.15, 1, 0xe2d7be);
      actor.root.position.set(x, this.env.groundAt(x, z), z);
      this.group.add(actor.root);
      this.adds.push({ x, z, hp: 45, actor });
    }
  }

  update(dt: number) {
    if (!this.fighting) return;
    const p = this.env.player;
    if (Math.hypot(p.x - this.x, p.z - this.z) > MUSTERER.radius) {
      this.finish(true);
      return;
    }
    const tell = this.tell;
    const add = this.targets[this.currentAdd % Math.max(1, this.targets.length)];
    if (tell) {
      tell.remaining -= dt;
      if (tell.remaining <= 1e-6) {
        this.tell = null;
        this.mesh.visible = false;
        this.wait = this.schedule.recovery();
        if (tell.move === "wave") this.summon();
        else if ((tell.move !== "add" || (add?.x === tell.x && add?.z === tell.z)) && musterHits(tell, p.x, p.z)) {
          const { damage, guard } = MUSTER_ATTACKS[tell.move];
          const source = { stagger: (t: number) => { this.wait = t; } };
          this.result = null;
          this.env.hurt(damage, tell.x, tell.z, { knock: 0, unblockable: guard === "dodge", parryable: guard === "parry", source },
            (result) => { this.result = result; });
          if (tell.move === "add") this.currentAdd++;
          if (p.hp <= 1) this.finish(true);
        } else this.result = "miss";
      }
    } else if ((this.wait -= dt) <= 1e-6) {
      const move = this.schedule.next(this.hp, this.max, !!add && Math.hypot(add.x - p.x, add.z - p.z) < 2.6);
      if ((move === "cut" || move === "thrust") && Math.hypot(p.x - this.x, p.z - this.z) > 5.2) {
        this.wait = 0.2;
        return;
      }
      const x = move === "lane" ? THREE.MathUtils.clamp(p.x, this.x - 9, this.x + 9) : move === "add" && add ? add.x : this.x;
      const z = move === "lane" ? this.z - 12 : move === "add" && add ? add.z : this.z;
      const yaw = move === "lane" ? 0 : Math.atan2(p.x - x, p.z - z);
      this.tell = { move, x, z, yaw, remaining: MUSTER_ATTACKS[move].tell };
      this.showTell(this.tell);
    }
    const aiming = this.tell;
    if (aiming?.move !== "lane" && aiming?.move !== "add") {
      this.actor.root.rotation.y = aiming?.yaw ?? Math.atan2(p.x - this.x, p.z - this.z);
    }
    this.actor.pose(aiming?.move === "cut" ? "1H_Melee_Attack_Slice_Diagonal" : aiming?.move === "thrust" ? "1H_Melee_Attack_Stab"
      : aiming?.move === "lane" || aiming?.move === "wave" ? "Spellcast_Raise" : "Idle_Combat", dt,
    aiming ? 0.7 * (1 - aiming.remaining / MUSTER_ATTACKS[aiming.move].tell) : undefined);
    for (const mob of this.adds) {
      mob.actor.root.visible = mob.hp > 0;
      mob.actor.root.rotation.y = Math.atan2(p.x - mob.x, p.z - mob.z);
      const attacking = aiming?.move === "add" && aiming.x === mob.x && aiming.z === mob.z;
      mob.actor.pose(attacking ? "1H_Melee_Attack_Slice_Diagonal" : "Idle_Combat", dt, attacking ? 1 - aiming.remaining / MUSTER_ATTACKS.add.tell : undefined);
    }
    this.renderStatus();
  }

  dispose() {
    this.group.removeFromParent();
    this.panel.remove();
    this.actor.dispose();
    for (const add of this.adds) add.actor.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
