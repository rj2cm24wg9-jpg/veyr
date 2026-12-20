import type { Object3D } from "three";
import { toWorld } from "../../data/zones";
import type { Decal, DecalPool } from "../../engine/fx";
import { loadModel, ModelActor } from "../../engine/models";
import {
  KILNBREAKER, KILNBREAKER_ATTACKS, KILNBREAKER_HOT_TIME, KILNBREAKER_VICTORY,
  kilnbreakerAttack, kilnbreakerDefense, kilnbreakerHits, kilnbreakerMaxHp, kilnbreakerPhase, type KilnbreakerAttack,
} from "./eliteKilnbreakerProposal";

const arena = KILNBREAKER.arena;
export const kilnbreakerHome = toWorld(arena.zone, arena.x, arena.z);
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "hot" | "recover" | "stagger" | "dead" | "withdrawn";

export class EliteKilnbreakerEncounter {
  private hp: number;
  private readonly maxHp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.65;
  private seconds = 0;
  private yaw = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private damageScale = 1;
  private index = 0;
  private attack: KilnbreakerAttack = "sweep";
  private decal: Decal | null = null;
  private target = { ...kilnbreakerHome };
  private ventSpent = false;
  private clip = "Idle";
  private progress = 0;
  private lastDefense: string | null = null;
  x = kilnbreakerHome.x;
  z = kilnbreakerHome.z;

  constructor(private actor: ModelActor, private decals: DecalPool, private height: (x: number, z: number) => number,
    private blocked: (x: number, z: number) => boolean, private announce: (text: string) => void, party: number) {
    this.hp = this.maxHp = kilnbreakerMaxHp(party);
    this.actor.root.traverse(object => { object.castShadow = object.receiveShadow = false; });
    this.announce(KILNBREAKER.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const hand = this.actor.handR;
    hand?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, phase: this.phase, enraged: this.enraged, vitality: this.vitality,
      attack: this.attack, clip: this.clip, progress: this.progress, decal: !!this.decal, hand: hand?.matrixWorld.toArray(),
      defense: this.lastDefense, x: this.x, z: this.z, target: { ...this.target } };
  }

  private enter(stage: Stage, left = 0) {
    if (stage !== "hot") {
      this.decals.release(this.decal);
      this.decal = null;
    }
    this.stage = stage;
    this.left = left;
  }

  hit(damage: number) {
    if (!this.active || !(damage > 0) || !Number.isFinite(damage)) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(KILNBREAKER_VICTORY);
    }
    return true;
  }

  private defend(p: Fighter, x: number, z: number) {
    const angle = Math.atan2(x - p.x, z - p.z) - p.yaw;
    const frontal = Math.cos(angle) >= Math.cos(1.4);
    const defense = kilnbreakerDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && frontal ? p.blockT : null);
    this.lastDefense = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(KILNBREAKER_ATTACKS[this.attack].damage * this.damageScale * defense.multiplier));
    return defense.result;
  }

  update(dt: number, p: Fighter) {
    const was = this.stage;
    const a = KILNBREAKER_ATTACKS[this.attack];
    this.left -= dt;
    if (this.active) {
      this.seconds += dt;
      const orders = kilnbreakerPhase(this.hp, this.maxHp, this.seconds);
      if (was === "tell" && this.left <= 0) {
        if (a.shape === "pool") {
          this.ventSpent = false;
          this.enter("hot", KILNBREAKER_HOT_TIME);
          this.announce("Kiln vent erupting — keep clear of the ring.");
        } else {
          const result = kilnbreakerHits(this.attack, p.x - this.x, p.z - this.z, this.yaw)
            ? this.defend(p, this.x, this.z) : "miss";
          this.lastDefense = result;
          this.enter(result === "parried" ? "stagger" : "recover", result === "parried" ? 1.2 : orders.recovery);
        }
      } else if (was === "hot" && this.left <= 0) {
        this.enter("recover", orders.recovery);
      } else if ((was === "ready" || was === "recover" || was === "stagger") && this.left <= 0) {
        if (orders.phase !== this.phase || orders.enraged !== this.enraged) {
          if (orders.phase !== this.phase) this.index = 0;
          this.phase = orders.phase;
          this.enraged = orders.enraged;
          this.damageScale = orders.damageScale;
          this.announce(this.enraged ? "Enraged — Scree recovers faster." : "Phase 2 — Scree opens the kiln vents.");
          this.enter("ready", 0.65);
        } else {
          const dx = p.x - this.x, dz = p.z - this.z;
          const next = kilnbreakerAttack(this.phase, this.index);
          this.yaw = Math.atan2(dx, dz);
          if (next === "vent" || Math.hypot(dx, dz) <= KILNBREAKER_ATTACKS[next].reach) {
            this.index++;
            this.attack = next;
            this.target = { x: p.x, z: p.z };
            this.lastDefense = null;
            this.enter("tell", KILNBREAKER_ATTACKS[next].tell);
            this.announce(KILNBREAKER_ATTACKS[next].call);
          } else {
            const x = this.x + Math.sin(this.yaw) * 1.45 * dt;
            const z = this.z + Math.cos(this.yaw) * 1.45 * dt;
            if (Math.hypot(x - kilnbreakerHome.x, z - kilnbreakerHome.z) < arena.radius - 1 && !this.blocked(x, z)) {
              this.x = x;
              this.z = z;
            }
          }
        }
      }
      if (this.stage === "hot" && !this.ventSpent && kilnbreakerHits("vent", p.x - this.target.x, p.z - this.target.z, 0)) {
        this.ventSpent = true;
        this.defend(p, this.target.x, this.target.z);
      }
      if (!this.vitality) {
        this.enter("withdrawn");
        this.announce("Sparring ended — your character and rewards are unchanged.");
      }
    }
    this.draw(dt);
  }

  private draw(dt: number) {
    const y = this.height(this.x, this.z);
    this.actor.root.position.set(this.x, y, this.z);
    this.actor.root.rotation.y = this.yaw;
    let clip = "Idle", at: number | undefined;
    const a = KILNBREAKER_ATTACKS[this.attack];
    if (this.stage === "tell" || this.stage === "hot") {
      const hot = this.stage === "hot";
      const f = hot ? 1 : 1 - this.left / a.tell;
      this.decal ??= this.decals.get();
      if (a.shape === "pool") {
        const { x, z } = this.target;
        this.decal.show(0, x, this.height(x, z), z, 0, a.reach, f, { color: hot ? 0xffdb82 : a.color, alpha: 1.8 });
      } else {
        const cone = a.shape === "cone";
        this.decal.show(cone ? 1 : 2, this.x, y, this.z, cone ? this.yaw + Math.PI : this.yaw, a.reach, f,
          { half: a.spread, w: a.spread, color: a.color, alpha: 1.8 });
      }
      clip = a.clip;
      at = hot ? 0.82 : f * 0.62;
    } else if (this.stage === "recover") {
      clip = a.clip;
      at = Math.min(0.98, this.progress + dt * 1.7);
    } else if (this.stage === "stagger") clip = "Hit_A";
    else if (this.stage === "dead") {
      clip = "Death_A";
      at = Math.min(0.999, (this.clip === clip ? this.progress : 0) + dt);
    }
    this.clip = clip;
    this.progress = at ?? 0;
    this.actor.pose(clip, dt, at);
  }

  dispose() {
    this.decals.release(this.decal);
    this.actor.root.removeFromParent();
    this.actor.dispose();
  }
}

export async function loadKilnbreakerActor(parent: Object3D) {
  const model = await loadModel(KILNBREAKER.model);
  const actor = new ModelActor(model, 1.18, 0.94, 0xb49a7c);
  parent.add(actor.root);
  return actor;
}
