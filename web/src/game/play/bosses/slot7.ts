import type { Object3D } from "three";
import { ZONES } from "../../data/zones";
import type { DisposeLater } from "../../engine/dispose";
import type { Decal } from "../../engine/fx";
import { ADV_ANIMS, ModelActor, loadModel, type ModelTemplate } from "../../engine/models";
import type { Boss, BossEnv } from "../bossapi";
import type { PlayerState } from "../env";
import { Mob, type MobSnap } from "../mobs";
import { SLOT7_PREVIEW, SLOT7_PROPOSAL as skin } from "./slot7Identity";
import { SLOT7_POOL, SLOT7_THRUST, slot7Orders, slot7PoolHits, slot7ThrustHits } from "./slot7Rules";

type State = "dormant" | "intro" | "approach" | "thrust" | "recover" | "stagger" | "dying" | "dead";
type Flood = { x: number; z: number; left: number };

class Slot7 implements Boss {
  readonly def = SLOT7_PREVIEW;
  readonly adds: Mob[] = [];
  readonly phaseNames: string[] = [...skin.phases];
  private readonly cx = ZONES[this.def.zone].ox + this.def.x;
  x = this.cx;
  z: number = this.def.z;
  y = 0;
  yaw = 0;
  hp = this.def.hp;
  max = this.hp;
  phaseN = 1;
  st: State = "dormant";
  puppet = false;
  private left = 0;
  private wave = false;
  private nextPool = 0;
  private flood: Flood | null = null;
  private thrustDecal: Decal | null = null;
  private poolDecal: Decal | null = null;
  private players: PlayerState[] = [];
  private actor: ModelActor;

  constructor(private env: BossEnv, private root: Object3D, model: ModelTemplate, clips: ModelTemplate, private previewParty: number) {
    this.actor = new ModelActor(model, 1.4, 1, skin.tint, clips);
    root.add(this.actor.root);
    this.reset();
  }

  get active() { return this.st !== "dormant" && this.st !== "dead"; }
  get fighting() { return this.active && this.st !== "dying"; }
  get poolWarning() { return this.flood !== null; }
  canTakeHit() { return this.fighting && this.st !== "intro" && this.hp > 0; }
  hitFlags() { return { behind: false, perched: false, dizzy: this.st === "stagger" }; }

  private orders() {
    return slot7Orders(this.hp, this.max, Math.max(this.previewParty, this.env.party?.(this.def.id) ?? 1));
  }
  private enter(st: State, left = 0) {
    if (st !== "thrust") {
      this.env.decals.release(this.thrustDecal);
      this.thrustDecal = null;
    }
    this.st = st;
    this.left = left;
  }
  private clearPool() {
    this.flood = null;
    this.env.decals.release(this.poolDecal);
    this.poolDecal = null;
  }
  private clearAdds(defer?: DisposeLater) {
    for (const add of this.adds) add.dispose(defer);
    this.adds.length = 0;
  }
  private add(x: number, z: number) {
    const add = new Mob("drowned", x, z, this.def.zone, this.env, false);
    add.summoned = true;
    add.setPuppet(this.puppet);
    this.root.add(add.rig.group);
    this.adds.push(add);
    return add;
  }
  reset() {
    this.clearPool();
    this.clearAdds();
    this.enter("dormant");
    this.max = this.orders().maxHp;
    this.hp = this.max;
    this.phaseN = 1;
    this.phaseNames[3] = skin.phases[3];
    this.x = this.cx;
    this.z = this.def.z;
    this.yaw = 0;
    this.wave = false;
    this.nextPool = 0;
  }
  setMax(max: number) {
    if (!Number.isFinite(max) || max <= 0) return;
    this.hp = Math.round(max * this.hp / this.max);
    this.max = max;
  }
  startIntro() { this.enter("intro", 1.2); }
  setDead() {
    this.hp = 0;
    this.clearPool();
    this.clearAdds();
    this.enter("dead");
  }
  netHit(hp: number) {
    this.hp = Math.max(0, Math.min(hp, this.max));
    if (this.hp === 0 && this.fighting) {
      this.clearPool();
      this.clearAdds();
      this.enter("dying", 1);
    }
  }
  parry(t: number) {
    if (this.st === "thrust") this.enter("stagger", t);
  }
  setPuppet(puppet: boolean) {
    this.puppet = puppet;
    for (const add of this.adds) add.setPuppet(puppet);
  }
  snap() {
    return {
      x: this.x, z: this.z, yaw: this.yaw, hp: this.hp, max: this.max, phaseN: this.phaseN,
      st: this.st, left: this.left, flood: this.flood && { ...this.flood },
      adds: this.adds.map(add => add.snap()),
    };
  }
  applySnap(raw: unknown) {
    const { st, left, flood, adds, ...state } = raw as ReturnType<Slot7["snap"]>;
    this.enter(st, left);
    if (!flood) this.clearPool();
    this.flood = flood && { ...flood };
    Object.assign(this, state);
    this.phaseNames[3] = this.orders().enrage ? skin.enrage : skin.phases[3];
    while (this.adds.length > adds.length) this.adds.pop()?.dispose();
    adds.forEach((snap: MobSnap, i) => (this.adds[i] ?? this.add(snap[1], snap[2])).applySnap(snap));
  }
  dispose(defer?: DisposeLater) {
    this.enter("dead");
    this.clearPool();
    this.clearAdds(defer);
    this.actor.root.removeFromParent();
    this.actor.dispose(defer);
  }

  private tell(text: string) {
    this.env.floater(text, this.x, this.y + 3.1, this.z, "crit");
  }

  private advancePool(dt: number, target: PlayerState | undefined, orders: ReturnType<typeof slot7Orders>, players: PlayerState[]) {
    if (target && orders.phase === 3) this.nextPool -= dt;
    if (this.flood) {
      const { x, z } = this.flood;
      this.flood.left -= dt;
      if (this.flood.left > 0) return;
      this.clearPool();
      for (const q of players) {
        if (slot7PoolHits(q.x - x, q.z - z)) this.env.hurt(q, SLOT7_POOL.damage, x, z, { src: this.def.id, unblockable: true });
      }
    }
    if (!target || orders.phase !== 3) return;
    if (this.nextPool > 0) return;
    this.nextPool = orders.poolInterval;
    this.flood = { x: target.x, z: target.z, left: SLOT7_POOL.tell };
    this.tell(skin.pool);
  }

  private think(dt: number, inArena: boolean) {
    if (this.st === "dying" && this.left <= 0) {
      this.setDead();
      this.env.floater(skin.victory, this.x, this.y + 3.1, this.z, "info");
      return;
    }
    if (!this.fighting) return;
    if (this.st === "intro") {
      if (this.left <= 0) this.enter("approach");
      return;
    }
    const orders = this.orders();
    this.phaseN = orders.phase;
    if (orders.enrage && this.phaseNames[3] !== skin.enrage) {
      this.phaseNames[3] = skin.enrage;
      this.nextPool = Math.min(this.nextPool, orders.poolInterval);
      this.tell(skin.enrage + "!");
    }
    const players = this.players;
    players.length = 0;
    for (const q of this.env.players()) if (q.zone === this.def.zone && !q.dead) players.push(q);
    let target: PlayerState | undefined;
    let dist = Infinity;
    if (inArena) {
      for (const q of players) {
        if (Math.hypot(q.x - this.cx, q.z - this.def.z) >= this.def.r) continue;
        const d = Math.hypot(q.x - this.x, q.z - this.z);
        if (d < dist) { target = q; dist = d; }
      }
    }
    this.advancePool(dt, target, orders, players);
    if (this.st === "thrust") {
      if (this.left > 0) return;
      for (const q of players) {
        if (this.st !== "thrust") break;
        if (!q.dead && slot7ThrustHits(q.x - this.x, q.z - this.z, this.yaw)) {
          this.env.hurt(q, SLOT7_THRUST.damage, this.x, this.z, { src: this.def.id, parryable: true, source: { stagger: t => this.parry(t) } });
        }
      }
      if (this.st === "thrust") this.enter("recover", orders.rest);
      return;
    }
    if (this.st === "stagger" || this.st === "recover") {
      if (this.left <= 0) this.enter("approach");
      else return;
    }
    if (!target) return;
    if (this.phaseN >= 2 && !this.wave) {
      this.wave = true;
      for (let i = 0; i < orders.adds; i++) this.add(this.cx + (i === 0 ? -4 : 4), this.def.z);
      this.tell(skin.phases[2]);
      this.enter("recover", orders.rest);
      return;
    }
    this.yaw = Math.atan2(target.x - this.x, target.z - this.z);
    if (dist <= 4.8) {
      this.enter("thrust", SLOT7_THRUST.tell);
      this.tell(skin.thrust);
    } else {
      const x = this.x + Math.sin(this.yaw) * 2.4 * dt, z = this.z + Math.cos(this.yaw) * 2.4 * dt;
      if (!this.env.blocked(x, z)) { this.x = x; this.z = z; }
    }
  }

  update(dt: number, inArena: boolean) {
    this.left = Math.max(0, this.left - dt);
    if (!this.puppet) this.think(dt, inArena);
    for (const add of this.adds) add.update(dt);
    this.y = this.env.groundAt(this.x, this.z);
    this.actor.root.position.set(this.x, this.y, this.z);
    this.actor.root.rotation.y = this.yaw;
    if (this.flood) {
      const { x, z, left } = this.flood;
      this.poolDecal ??= this.env.decals.get();
      this.poolDecal.show(0, x, this.env.groundAt(x, z), z, 0, SLOT7_POOL.radius, 1 - left / SLOT7_POOL.tell,
        { color: skin.poolColor, alpha: 1.8 });
    }
    if (this.st === "thrust") {
      this.thrustDecal ??= this.env.decals.get();
      const progress = 1 - this.left / SLOT7_THRUST.tell;
      this.thrustDecal.show(2, this.x, this.y, this.z, this.yaw, SLOT7_THRUST.length, progress,
        { w: SLOT7_THRUST.halfWidth, color: skin.thrustColor, alpha: 1.8 });
      this.actor.pose("1H_Melee_Attack_Stab", dt, progress * 0.57);
    } else if (this.st === "recover") {
      this.actor.pose("1H_Melee_Attack_Stab", dt, Math.min(0.99, 0.57 + (this.orders().rest - this.left) * 1.6));
    } else if (this.st === "dying" || this.st === "dead") this.actor.pose("Death_A", dt, 1 - this.left);
    else if (this.st === "stagger") this.actor.pose("Hit_A", dt);
    else this.actor.pose(this.st === "approach" && inArena ? "Walking_A" : "Idle", dt);
  }
}

export async function loadSlot7() {
  const [model, clips] = await Promise.all([loadModel(skin.model), loadModel(ADV_ANIMS)]);
  return (env: BossEnv, root: Object3D, party: number) => new Slot7(env, root, model, clips, party);
}
