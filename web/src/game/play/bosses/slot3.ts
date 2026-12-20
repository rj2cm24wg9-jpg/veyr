import type { Object3D } from "three";
import { bossHp } from "../../data/bosses";
import { ZONES } from "../../data/zones";
import type { DisposeLater } from "../../engine/dispose";
import type { Decal } from "../../engine/fx";
import { ADV_ANIMS, ModelActor, loadModel, type ModelTemplate } from "../../engine/models";
import type { Boss, BossEnv } from "../bossapi";
import type { PlayerState } from "../env";
import { Mob, type MobSnap } from "../mobs";
import { SLOT3_PREVIEW, SLOT3_PROPOSAL as skin } from "./slot3Identity";
import { SLOT3_RUPTURE, SLOT3_SWEEP, slot3Orders, slot3SweepHits } from "./slot3Rules";

type State = "dormant" | "intro" | "approach" | "sweep" | "rupture" | "recover" | "stagger" | "dying" | "dead";

export class Slot3 implements Boss {
  readonly def = SLOT3_PREVIEW;
  readonly adds: Mob[] = [];
  readonly phaseNames = [...skin.phases] as string[];
  private cx = ZONES[this.def.zone].ox + this.def.x;
  x = this.cx;
  z = this.def.z;
  y = 0;
  yaw = Math.PI;
  hp = this.def.hp;
  max = this.hp;
  phaseN = 1;
  st: State = "dormant";
  puppet = false;
  private left = 0;
  private enemyWave = false;
  private nextRupture = true;
  private impact: "sweep" | "rupture" | null = null;
  private tx = 0;
  private tz = 0;
  private decal: Decal | null = null;
  private actor: ModelActor;
  private tellStyle = { w: SLOT3_SWEEP.halfWidth, color: skin.sweepColor, alpha: 1.7 };
  private ruptureStyle = { color: skin.ruptureColor, alpha: 1.7 };

  constructor(private env: BossEnv, private parent: Object3D, model: ModelTemplate, clips: ModelTemplate, private previewParty: number) {
    this.actor = new ModelActor(model, 1.45, 1, skin.tint, clips);
    parent.add(this.actor.root);
    this.reset();
  }

  get active() { return this.st !== "dormant" && this.st !== "dead"; }
  get fighting() { return this.active && this.st !== "dying"; }
  canTakeHit() { return this.fighting && this.st !== "intro" && this.hp > 0; }
  hitFlags() { return { behind: false, perched: false, dizzy: this.st === "stagger" }; }

  private get party() { return Math.max(this.previewParty, this.env.party?.(this.def.id) ?? 1); }
  setMax(max: number) {
    if (!Number.isFinite(max) || max <= 0) return;
    this.hp = Math.round(this.hp * max / this.max);
    this.max = max;
  }

  private clearTell() {
    this.env.decals.release(this.decal);
    this.decal = null;
  }

  private clearAdds(defer?: DisposeLater) {
    for (const add of this.adds) add.dispose(defer);
    this.adds.length = 0;
  }

  private enter(st: State, left = 0) {
    this.clearTell();
    this.st = st;
    this.left = left;
    if (st !== "recover") this.impact = null;
  }

  reset() {
    this.clearAdds();
    this.enter("dormant");
    this.max = this.hp = bossHp(this.def, this.party);
    this.x = this.cx;
    this.z = this.def.z;
    this.yaw = Math.PI;
    this.phaseN = 1;
    this.phaseNames[3] = skin.phases[3];
    this.enemyWave = false;
    this.nextRupture = true;
  }

  startIntro() { this.enter("intro", 1.2); }
  setDead() {
    this.hp = 0;
    this.clearAdds();
    this.enter("dead");
  }
  netHit(hp: number) {
    this.hp = Math.max(0, Math.min(hp, this.max));
    if (this.fighting && this.hp === 0) {
      this.clearAdds();
      this.enter("dying", 1);
    }
  }

  parry(t: number) {
    if (this.st === "sweep") this.enter("stagger", Math.max(0.9, t));
  }

  private add(x: number, z: number) {
    const m = new Mob("bandit", x, z, this.def.zone, this.env, false);
    m.summoned = true;
    m.setPuppet(this.puppet);
    this.adds.push(m);
    this.parent.add(m.rig.group);
    return m;
  }

  setPuppet(on: boolean) {
    this.puppet = on;
    for (const m of this.adds) m.setPuppet(on);
  }

  snap() {
    return {
      st: this.st, left: this.left, x: this.x, z: this.z, yaw: this.yaw, hp: this.hp, max: this.max,
      phase: this.phaseN, tx: this.tx, tz: this.tz, wave: this.enemyWave, rupture: this.nextRupture, impact: this.impact,
      adds: this.adds.map(m => m.snap()),
    };
  }

  applySnap(raw: unknown) {
    const s = raw as ReturnType<Slot3["snap"]>;
    if (this.st !== s.st) this.clearTell();
    Object.assign(this, { st: s.st, left: s.left, x: s.x, z: s.z, yaw: s.yaw, hp: s.hp, max: s.max,
      phaseN: s.phase, tx: s.tx, tz: s.tz, enemyWave: s.wave, nextRupture: s.rupture, impact: s.impact });
    this.phaseNames[3] = slot3Orders(this.hp, this.max, this.party).enrage ? skin.enrage : skin.phases[3];
    while (this.adds.length > s.adds.length) this.adds.pop()?.dispose();
    s.adds.forEach((m: MobSnap, i) => (this.adds[i] ?? this.add(m[1], m[2])).applySnap(m));
  }

  dispose(defer?: DisposeLater) {
    this.clearTell();
    this.clearAdds(defer);
    this.actor.root.removeFromParent();
    this.actor.dispose(defer);
  }

  private inReach(q: PlayerState) {
    return !q.dead && q.zone === this.def.zone && Math.hypot(q.x - this.cx, q.z - this.def.z) < this.def.r;
  }

  private think(dt: number, inArena: boolean) {
    if (this.st === "dying") {
      if (this.left <= 0) {
        this.setDead();
        this.env.floater(skin.victory, this.x, this.y + 3, this.z, "info");
      }
      return;
    }
    if (this.st === "dormant" || this.st === "dead") return;
    if (this.st === "intro") {
      if (this.left <= 0) this.enter("approach");
      return;
    }
    const orders = slot3Orders(this.hp, this.max, this.party);
    this.phaseN = Math.max(this.phaseN, orders.phase);
    if (orders.enrage && this.phaseNames[3] !== skin.enrage) {
      this.phaseNames[3] = skin.enrage;
      this.env.floater(skin.enrage + "!", this.x, this.y + 3, this.z, "crit");
    }
    if (this.st === "recover" || this.st === "stagger") {
      if (this.left <= 0) this.enter("approach");
      return;
    }
    if (this.st === "sweep" || this.st === "rupture") {
      if (this.left > 0) return;
      const sweep = this.st === "sweep";
      for (const q of this.env.players()) {
        if (q.dead || q.zone !== this.def.zone) continue;
        if (sweep && this.st === "sweep" && slot3SweepHits(q.x - this.x, q.z - this.z, this.yaw)) {
          this.env.hurt(q, SLOT3_SWEEP.damage, this.x, this.z, { src: this.def.id, parryable: true, source: { stagger: t => this.parry(t) } });
        } else if (!sweep && Math.hypot(q.x - this.tx, q.z - this.tz) <= SLOT3_RUPTURE.radius) {
          this.env.hurt(q, SLOT3_RUPTURE.damage, this.tx, this.tz, { src: this.def.id, unblockable: true });
        }
      }
      if (this.st === "sweep" || this.st === "rupture") {
        this.impact = this.st;
        this.enter("recover", orders.rest);
      }
      return;
    }
    if (!inArena) return;
    if (this.phaseN >= 2 && !this.enemyWave) {
      this.enemyWave = true;
      for (let i = 0; i < orders.adds; i++) this.add(this.cx + (i === 0 ? -4 : 4), this.def.z + 2);
      this.env.floater(skin.phases[2] + "!", this.x, this.y + 3, this.z, "crit");
      this.enter("recover", orders.rest);
      return;
    }
    let target: PlayerState | undefined;
    let dist = Infinity;
    for (const q of this.env.players()) {
      if (!this.inReach(q)) continue;
      const d = Math.hypot(q.x - this.x, q.z - this.z);
      if (d < dist) { target = q; dist = d; }
    }
    if (!target) return;
    this.yaw = Math.atan2(target.x - this.x, target.z - this.z);
    if (this.phaseN === 3 && this.nextRupture) {
      this.nextRupture = false;
      this.tx = target.x;
      this.tz = target.z;
      this.enter("rupture", SLOT3_RUPTURE.tell);
      this.env.floater(skin.rupture, this.x, this.y + 3, this.z, "crit");
    } else if (dist <= 4.2) {
      this.nextRupture = true;
      this.enter("sweep", SLOT3_SWEEP.tell);
      this.env.floater(skin.sweep, this.x, this.y + 3, this.z, "crit");
    } else {
      const x = this.x + Math.sin(this.yaw) * 2.5 * dt, z = this.z + Math.cos(this.yaw) * 2.5 * dt;
      if (!this.env.blocked(x, z)) { this.x = x; this.z = z; }
    }
  }

  update(dt: number, inArena: boolean) {
    this.left = Math.max(0, this.left - dt);
    if (!this.puppet) this.think(dt, inArena);
    for (const m of this.adds) m.update(dt);
    this.y = this.env.groundAt(this.x, this.z);
    this.actor.root.position.set(this.x, this.y, this.z);
    this.actor.root.rotation.y = this.yaw;
    if (this.st === "sweep") {
      this.decal ??= this.env.decals.get();
      const f = 1 - this.left / SLOT3_SWEEP.tell;
      this.decal.show(2, this.x, this.y, this.z, this.yaw, SLOT3_SWEEP.length, f, this.tellStyle);
      this.actor.pose("1H_Melee_Attack_Slice_Diagonal", dt, f * 0.5);
    } else if (this.st === "rupture") {
      this.decal ??= this.env.decals.get();
      const f = 1 - this.left / SLOT3_RUPTURE.tell;
      this.decal.show(0, this.tx, this.env.groundAt(this.tx, this.tz), this.tz, 0, SLOT3_RUPTURE.radius, f, this.ruptureStyle);
      this.actor.pose("1H_Melee_Attack_Chop", dt, f * 0.55);
    } else if (this.st === "recover" && this.impact) {
      const time = slot3Orders(this.hp, this.max, this.party).rest - this.left;
      this.actor.pose(this.impact === "sweep" ? "1H_Melee_Attack_Slice_Diagonal" : "1H_Melee_Attack_Chop", dt, Math.min(0.97, 0.52 + time * 1.7));
    } else if (this.st === "dying" || this.st === "dead") {
      this.actor.pose("Death_A", dt, 1 - this.left);
    } else if (this.st === "stagger") this.actor.pose("Hit_A", dt);
    else this.actor.pose(this.st === "approach" && inArena ? "Walking_A" : "Idle", dt);
  }
}

export async function loadSlot3() {
  const [model, clips] = await Promise.all([loadModel(skin.model), loadModel(ADV_ANIMS)]);
  return (env: BossEnv, parent: Object3D, party: number) => new Slot3(env, parent, model, clips, party);
}
