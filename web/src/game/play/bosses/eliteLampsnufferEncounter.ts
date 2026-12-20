import { Vector3 } from "three";
import { toWorld } from "../../data/zones";
import type { Decal, DecalPool } from "../../engine/fx";
import { loadModel, ModelActor } from "../../engine/models";
import {
  LAMPSNUFFER, LAMPSNUFFER_ATTACKS, LAMPSNUFFER_ERUPTION, LAMPSNUFFER_VICTORY, lampsnufferAttack,
  lampsnufferDefense, lampsnufferHits, lampsnufferMaxHp, lampsnufferOrders, lampsnufferShadowYaw, type LampsnufferAttack,
} from "./eliteLampsnufferProposal";

const home = toWorld(LAMPSNUFFER.arena.zone, LAMPSNUFFER.arena.x, LAMPSNUFFER.arena.z);
const slopeAxis = new Vector3(1, 0, 0);
type Fighter = { x: number; z: number; yaw: number; blocking: boolean; blockT: number; action: string; iframe: number };
type Stage = "ready" | "tell" | "hot" | "recover" | "stagger" | "dead" | "withdrawn";

export class EliteLampsnufferEncounter {
  readonly x = home.x;
  readonly z = home.z;
  private hp: number;
  private readonly maxHp: number;
  private vitality = 100;
  private stage: Stage = "ready";
  private left = 0.6;
  private seconds = 0;
  private yaw = 0;
  private phase: 1 | 2 = 1;
  private enraged = false;
  private damageScale = 1;
  private index = 0;
  private attack: LampsnufferAttack = "slash";
  private decal: Decal | null = null;
  private shadowSpent = false;
  private clip = "Idle";
  private progress = 0;
  private lastDefense: string | null = null;

  constructor(private actor: ModelActor, private decals: DecalPool, private ground: (x: number, z: number) => number,
    private announce: (message: string) => void, party: number) {
    this.hp = this.maxHp = lampsnufferMaxHp(party);
    this.actor.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
    this.actor.root.position.set(this.x, this.ground(this.x, this.z), this.z);
    this.announce(LAMPSNUFFER.name + " — preview sparring only.");
  }

  get active() { return this.stage !== "dead" && this.stage !== "withdrawn"; }

  inspect() {
    const hand = this.actor.handR;
    hand?.updateWorldMatrix(true, false);
    return { stage: this.stage, hp: this.hp, maxHp: this.maxHp, phase: this.phase, enraged: this.enraged,
      vitality: this.vitality, attack: this.attack, clip: this.clip, progress: this.progress, yaw: this.yaw,
      decal: !!this.decal, hand: hand?.matrixWorld.toArray(), defense: this.lastDefense, x: this.x, z: this.z };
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
    if (!this.active || !Number.isFinite(damage) || damage <= 0) return false;
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.enter("dead");
      this.announce(LAMPSNUFFER_VICTORY);
    }
    return true;
  }

  private defend(p: Fighter) {
    const frontal = Math.cos(Math.atan2(this.x - p.x, this.z - p.z) - p.yaw) >= Math.cos(1.4);
    const defense = lampsnufferDefense(this.attack, p.action === "dodge" && p.iframe > 0, p.blocking && frontal ? p.blockT : null);
    this.lastDefense = defense.result;
    this.vitality = Math.max(0, this.vitality - Math.round(LAMPSNUFFER_ATTACKS[this.attack].damage * this.damageScale * defense.multiplier));
  }

  update(dt: number, p: Fighter) {
    if (this.active) this.advance(dt, p);
    this.draw(dt);
  }

  private advance(dt: number, p: Fighter) {
    this.seconds += dt;
    this.left -= dt;
    const orders = lampsnufferOrders(this.hp, this.maxHp, this.seconds);
    const dx = p.x - this.x, dz = p.z - this.z;
    const inTell = lampsnufferHits(this.attack, dx, dz, this.yaw);
    if (this.left <= 0) {
      if (this.stage === "tell") {
        if (this.attack === "shadow") {
          this.shadowSpent = false;
          this.enter("hot", LAMPSNUFFER_ERUPTION);
          this.announce("Shadow Sweep erupting — stay on the unmarked side.");
        } else {
          if (inTell) this.defend(p);
          else this.lastDefense = "miss";
          if (this.lastDefense === "parried") this.enter("stagger", 1.15);
          else this.enter("recover", orders.recovery);
        }
      } else if (this.stage === "hot") {
        this.enter("recover", orders.recovery);
      } else if (orders.phase !== this.phase || orders.enraged !== this.enraged) {
        if (orders.phase !== this.phase) this.index = 0;
        this.phase = orders.phase;
        this.enraged = orders.enraged;
        this.damageScale = orders.damageScale;
        this.announce(this.enraged ? "Enraged — Vesket recovers faster." : "Phase 2 — Vesket sweeps half the Lantern Room.");
        this.enter("ready", 0.65);
      } else {
        this.attack = lampsnufferAttack(this.phase, this.index++);
        this.yaw = this.attack === "shadow" ? lampsnufferShadowYaw(dx) : Math.atan2(dx, dz);
        this.lastDefense = null;
        this.enter("tell", LAMPSNUFFER_ATTACKS[this.attack].tell);
        this.announce(LAMPSNUFFER_ATTACKS[this.attack].call);
      }
    }
    if (this.stage === "hot" && inTell && !this.shadowSpent) {
      this.shadowSpent = true;
      this.defend(p);
    }
    if (!this.vitality) {
      this.enter("withdrawn");
      this.announce("Sparring ended — your character and rewards are unchanged.");
    }
  }

  private draw(dt: number) {
    const a = LAMPSNUFFER_ATTACKS[this.attack];
    this.actor.root.rotation.y = this.yaw;
    let clip = "Idle", at: number | undefined;
    if (this.stage === "tell" || this.stage === "hot") {
      const hot = this.stage === "hot";
      const f = hot ? 1 : 1 - this.left / a.tell;
      const y = this.ground(this.x, this.z);
      this.decal ??= this.decals.get();
      this.decal.show(1, this.x, y, this.z, this.yaw + Math.PI, a.reach, f,
        { half: a.half, color: hot ? 0xd6a4ff : a.color, alpha: hot ? 2.1 : 1.7 });
      const angle = Math.atan2(y - this.ground(this.x, this.z + 1), 1);
      this.decal.mesh.rotateOnWorldAxis(slopeAxis, angle);
      clip = a.clip;
      at = hot ? 0.7 + (1 - this.left / LAMPSNUFFER_ERUPTION) * 0.25 : f * 0.61;
    } else if (this.stage === "recover") {
      clip = a.clip;
      at = Math.min(0.99, this.progress + dt * 2);
    } else if (this.stage === "stagger") clip = "Hit_A";
    else if (this.stage === "dead") {
      clip = "Death_A";
      at = Math.min(0.99, (this.clip === clip ? this.progress : 0) + dt);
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

export async function loadLampsnufferActor() {
  return new ModelActor(await loadModel(LAMPSNUFFER.model), 1.18, 0.94);
}
