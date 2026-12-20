import type * as THREE from "three";
import { BOSSES } from "../../data/bosses.ts";
import type { Decal } from "../../engine/fx";
import type { Boss, BossEnv } from "../bossapi";
import { Mob, type MobSnap } from "../mobs";
import { Finlay, type FinlaySnap } from "./finlay";
import { GRIDDLE_HEAT, GRIDDLE_SWEEP, griddleSweepHits, stevieOrders } from "./stevieRules";

/**
 * Stevie, Lord of Burger Land (STEVIE-01). He ships as he was made: light blue henley, jeans,
 * trainers. He fights with the captain's three-phase duel, a grill flipper in place of the sword,
 * and layers griddle sweeps and a kitchen crew over the shared duel.
 *
 * The model is a Meshy scan rigged on the KayKit adventurer skeleton (scripts/stevie-rig.py) and
 * carries its own baked clips under the names the duel already plays.
 */
export const STEVIE_MODEL = "/models/shared_boss_stevie_a.glb";
/** He stands taller in his own land than the 1.90 m he was scanned at. */
export const STEVIE_TALL = 2.3;

type Sweep = { x: number; z: number; yaw: number; left: number; damage: number };
type StevieSnap = FinlaySnap & { sweep?: Sweep | null; nextSweep?: number; crew?: MobSnap[] };

class Stevie extends Finlay {
  private sweep: Sweep | null = null;
  private sweepDecal: Decal | null = null;
  private nextSweep = 0.45;
  private enraged = false;

  constructor(private readonly kitchen: BossEnv, parent: THREE.Object3D) {
    super(kitchen, parent, BOSSES.stevie, {
      weapon: "wpn_stevie_flipper",
      phases: ["", "The lunch rush", "Apron off", "Order up"],
      greeting: "You want fries with that?",
      riteLine: "Order up!",
      riteDmg: 20, might: 0.6,
    });
  }

  private cancelSweep() {
    this.sweep = null;
    this.kitchen.decals.release(this.sweepDecal);
    this.sweepDecal = null;
  }

  private clearKitchen() {
    this.cancelSweep();
    for (const m of this.adds) m.dispose();
    this.adds.length = 0;
    this.nextSweep = 0.45;
    this.enraged = false;
    this.phaseNames[3] = "Order up";
  }

  override reset() {
    this.clearKitchen();
    super.reset();
  }

  override setDead() {
    this.clearKitchen();
    super.setDead();
  }

  override dispose(defer?: Parameters<Finlay["dispose"]>[0]) {
    this.cancelSweep();
    super.dispose(defer);
  }

  override setPuppet(on: boolean) {
    super.setPuppet(on);
    for (const m of this.adds) m.setPuppet(on);
  }

  private makeCook(key: string, x: number, z: number) {
    const m = new Mob("bandit", x, z, this.def.zone, this.kitchen, false);
    m.key = key;
    m.summoned = true;
    m.setPuppet(this.puppet);
    this.adds.push(m);
    return m;
  }

  override snap(): StevieSnap {
    return { ...super.snap(), sweep: this.sweep, nextSweep: this.nextSweep, crew: this.adds.map((m) => m.snap()) };
  }

  override applySnap(raw: unknown) {
    const sn = raw as StevieSnap | null;
    if (!sn || typeof sn.s !== "number") return;
    super.applySnap(sn);
    if (sn.sweep) this.sweep = { ...sn.sweep };
    else this.cancelSweep();
    this.nextSweep = sn.nextSweep ?? 0.45;
    const crew = sn.crew ?? [];
    for (let i = this.adds.length - 1; i >= 0; i--) {
      if (crew.some((snap) => snap[0] === this.adds[i].key)) continue;
      this.adds[i].dispose();
      this.adds.splice(i, 1);
    }
    for (const snap of crew) {
      const m = this.adds.find((add) => add.key === snap[0]) ?? this.makeCook(snap[0], snap[1], snap[2]);
      m.applySnap(snap);
    }
  }

  override update(dt: number, inArena: boolean) {
    super.update(dt, inArena);
    if (!this.fighting) {
      if (this.sweep || this.adds.length || this.enraged) this.clearKitchen();
      return;
    }
    const orders = stevieOrders(this.phaseN, this.hp, this.max, this.kitchen.party?.(this.def.id) ?? 1);
    if (orders.enraged && !this.enraged) {
      this.kitchen.floater("Full Heat!", this.x, this.y + 2.8, this.z, "crit");
      this.nextSweep = Math.min(0.45, this.nextSweep);
    }
    this.enraged = orders.enraged;
    this.phaseNames[3] = this.enraged ? "Full heat" : "Order up";
    for (const m of this.adds) m.update(dt);

    if (!this.puppet && this.phaseN >= 2 && this.st !== "helm" && this.adds.length === 0) {
      for (let i = 0; i < orders.crew; i++) {
        const m = this.makeCook(`stevie-cook-${i}`, this.cx + (i === 0 ? -4.8 : 4.8), this.cz + 3.8);
        m.aggro = true;
        m.state = "chase";
        m.cd = 1.2;
        this.kitchen.floater("Kitchen crew!", m.x, m.y + 2.2, m.z, "info");
      }
    }
    if (this.st === "rite") {
      this.cancelSweep();
      return;
    }
    const s = this.sweep;
    if (s) {
      s.left -= dt;
      if (s.left > 0) {
        this.sweepDecal ??= this.kitchen.decals.get();
        this.sweepDecal.show(2, s.x, this.kitchen.groundAt(s.x, s.z), s.z, s.yaw, GRIDDLE_SWEEP.length,
          1 - s.left / GRIDDLE_SWEEP.tell, { w: GRIDDLE_SWEEP.halfWidth, color: this.enraged ? 0xf53618 : 0xf39c18 });
        return;
      }
      this.cancelSweep();
      if (!this.puppet) {
        this.kitchen.flashes.ring(s.x, this.kitchen.groundAt(s.x, s.z) + 0.1, s.z, 1.3, 0xf39c18, 0.28);
        for (const q of this.kitchen.players()) {
          if (q.dead || q.zone !== this.def.zone || !griddleSweepHits(q.x - s.x, q.z - s.z, s.yaw)) continue;
          this.kitchen.hurt(q, s.damage, s.x, s.z, { knock: 2.4, src: this.def.id, parryable: true, source: { stagger: (t) => this.parry(t) } });
        }
      }
      return;
    }
    if (this.puppet || this.phaseN < 2) return;
    this.nextSweep -= dt;
    if (this.nextSweep > 0 || this.st !== "stalk") return;
    const target = this.kitchen.players().find((q) => !q.dead && q.zone === this.def.zone &&
      Math.hypot(q.x - this.cx, q.z - this.cz) < this.def.r &&
      Math.hypot(q.x - this.x, q.z - this.z) <= GRIDDLE_SWEEP.length);
    if (!target) return;
    this.sweep = { x: this.x, z: this.z, yaw: Math.atan2(target.x - this.x, target.z - this.z), left: GRIDDLE_SWEEP.tell, damage: orders.sweepDamage };
    this.kitchen.floater("Griddle sweep!", this.x, this.y + 2.8, this.z, "crit");
    this.nextSweep = orders.nextSweep;
    if (orders.heat) this.kitchen.hazard(target, { kind: "rite", x: target.x, z: target.z, r: GRIDDLE_HEAT.radius, t: GRIDDLE_HEAT.tell, dmg: GRIDDLE_HEAT.damage });
  }
}

export function createStevie(env: BossEnv, parent: THREE.Object3D): Boss {
  const b = new Stevie(env, parent);
  b.wear(STEVIE_MODEL, STEVIE_MODEL, STEVIE_TALL, 0xffffff, undefined, { native: 1.9, head: 1 });
  return b;
}
