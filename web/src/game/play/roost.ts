import * as THREE from "three";
import type { Around, Bird, Goal } from "./crows";

/**
 * EN-02 crow roost. At dusk crows come in from all sides to one pair of dead trees, circle and settle on the bare branches,
 * dark against the last light. At full dark they hop in against the trunk and are no longer drawn (no draw call at all until
 * morning), only heard now and then. At first light they burst out together and scatter. A player who walks under them while
 * they settle puts them up. Nothing is saved or sent: it all follows from the hour, which every player in a realm shares.
 */
export const ROOST_BIRDS = 14;
/** drawn larger than the carrion crows: they are seen from the road, thirty metres off, on a phone */
export const ROOST_SIZE = 1.4;
/** The roost in each land that has one, zone-local. The Mire's stands beside the Old Causeway, against the western sky. */
export const ROOSTS: Readonly<Record<string, { x: number; z: number }>> = { mire: { x: -24, z: 94.6 } };
/** a player this close puts settling crows up: walking past on the Causeway (11 m off) is enough */
export const UNDER = 13;
/** further from the player than this and there is no roost to draw or hear */
export const ROOST_REACH = 140;

export type Phase = "day" | "dusk" | "night" | "dawn";
/** `dark` runs 0 (day) to 1 (night), the same number the wild animals read. */
export function phaseOf(hour: number, dark: number): Phase {
  if (hour >= 12) return dark < 0.45 ? "day" : dark < 0.98 ? "dusk" : "night";
  // they wait for some colour in the sky, or nobody would see them go
  return dark > 0.5 ? "night" : dark > 0.1 ? "dawn" : "day";
}

export type Perch = { x: number; y: number; z: number };

/**
 * Places to stand on whatever tree really grows at x, z: the highest wood vertices of the dead-tree meshes there, a metre or more
 * apart. If the tree is ever moved or felled this finds nothing, and no crow is left sitting on air.
 */
export function perchesOn(root: THREE.Object3D, x: number, z: number, ground: number, want = ROOST_BIRDS): Perch[] {
  const v = new THREE.Vector3();
  const all: Perch[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name !== "dead") return;
    const p = m.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (v.y > ground + 5 && (v.x - x) ** 2 + (v.z - z) ** 2 < 49) all.push({ x: v.x, y: v.y, z: v.z });
    }
  });
  all.sort((a, b) => b.y - a.y || a.x - b.x);
  const out: Perch[] = [];
  for (const p of all) {
    if (out.length >= want) break;
    if (out.every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > 1.7)) out.push(p);
  }
  return out;
}

export type RoostMood = "away" | "coming" | "settled" | "tucking" | "asleep" | "leaving";
export type RoostEnv = {
  phase: Phase;
  x: number;
  z: number;
  me: Around;
  players: readonly Around[];
  perches: () => Perch[];
  caw: (x: number, y: number, z: number) => void;
  flush: (x: number, y: number, z: number) => void;
};
type Steer = (b: Bird, goal: Goal, dt: number, o: { t: number; top: number; land: boolean; glide: boolean }) => void;

const goal: Goal = { x: 0, y: 0, z: 0 };

export class Roost {
  mood: RoostMood = "away";
  birds: Bird[] = [];
  /** seconds in this mood */
  t = 0;
  private perches: Perch[] = [];
  private cawT = 3;
  private rand: () => number;
  private steer: Steer;

  constructor(steer: Steer, rand: () => number) {
    this.steer = steer;
    this.rand = rand;
  }

  /** True while there is anything to draw. */
  get drawn() {
    return this.birds.length > 0 && this.mood !== "away" && this.mood !== "asleep";
  }

  clear() {
    this.enter("away");
    this.birds = [];
    this.perches = [];
  }

  private enter(m: RoostMood) {
    this.mood = m;
    this.t = 0;
  }

  /** The trunk the bird at perch `i` belongs to, at its own height: where it tucks in for the night. */
  private core(i: number, e: RoostEnv): Goal {
    const p = this.perches[i];
    goal.x = p.x + (e.x - p.x) * 0.55;
    goal.z = p.z + (e.z - p.z) * 0.55;
    goal.y = p.y - 1.2;
    return goal;
  }

  private spawn(e: RoostEnv, home: boolean) {
    this.birds = this.perches.map((_, i): Bird => {
      const seed = this.rand();
      const a = (i / this.perches.length) * Math.PI * 2 + seed;
      const far = 42 + i * 6;
      const at = home ? { ...this.core(i, e) } : { x: e.x + Math.sin(a) * far, y: this.perches[i].y + 6 + seed * 8, z: e.z + Math.cos(a) * far };
      return { ...at, yaw: a + Math.PI, pitch: 0, seed, flap: 1, down: 0, size: home ? 0 : ROOST_SIZE };
    });
  }

  update(dt: number, e: RoostEnv) {
    this.t += dt;
    if (Math.hypot(e.x - e.me.x, e.z - e.me.z) > ROOST_REACH) {
      if (this.mood !== "away") this.clear();
      return;
    }
    if (this.mood === "away") {
      if (e.phase !== "dusk" && e.phase !== "night") return;
      if (!this.perches.length) {
        // look again now and then: the trees may still be loading
        if (this.t < 2) return;
        this.t = 0;
        this.perches = e.perches();
        if (!this.perches.length) return;
      }
      this.spawn(e, e.phase === "night");
      this.enter(e.phase === "night" ? "asleep" : "coming");
    }
    const up = this.mood === "coming" || this.mood === "settled" || this.mood === "tucking";
    if (e.phase === "day" && this.mood === "asleep") return this.clear();
    if ((e.phase === "dawn" && this.mood !== "leaving") || (e.phase === "day" && up)) {
      if (this.mood === "asleep") this.spawn(e, true);
      this.enter("leaving");
      e.flush(e.x, this.perches[0].y, e.z);
      this.cawT = 0.2;
    }
    const under = e.phase === "dusk" && e.players.some((p) => (p.x - e.x) ** 2 + (p.z - e.z) ** 2 < UNDER * UNDER);
    if (this.mood === "settled" && under) {
      this.enter("coming");
      e.flush(e.x, this.perches[0].y, e.z);
      this.cawT = 0.2;
    }
    if (this.mood === "asleep") {
      this.call(dt, e, 25, 35);
      return;
    }
    if (this.mood === "coming" && !under && this.t > 6 && this.birds.every((b) => b.down > 0.9)) this.enter("settled");
    if (this.mood === "settled" && e.phase === "night" && this.t > 4) this.enter("tucking");
    if (this.mood === "tucking" && this.birds.every((b) => b.size === 0)) return this.enter("asleep");
    if (this.mood === "leaving" && this.t > 16) return this.clear();
    this.birds.forEach((b, i) => this.fly(b, i, dt, e, under));
    this.call(dt, e, this.mood === "leaving" && this.t < 5 ? 0.3 : 3.5, this.mood === "leaving" ? 0.6 : 5);
  }

  private fly(b: Bird, i: number, dt: number, e: RoostEnv, under: boolean) {
    const p = this.perches[i];
    const turn = (i / this.perches.length) * Math.PI * 2;
    let land = false;
    if (this.mood === "tucking" && this.t > i * 0.7) {
      this.core(i, e);
      b.size = Math.max(0, (b.size ?? 1) - dt * 1.5);
    } else if (this.mood === "leaving" && this.t < i * 0.22) return; // they go in a ripple, not as one
    else if (this.mood === "leaving" && this.t > 2.6 + b.seed * 2) {
      const a = turn + b.seed * 2;
      goal.x = e.x + Math.sin(a) * 170;
      goal.z = e.z + Math.cos(a) * 170;
      goal.y = p.y + 9 + b.seed * 8;
    } else if (this.mood === "leaving" || (this.mood === "coming" && (under || this.t < 5 + i * 0.8))) {
      // once or twice about the tops before they drop in, or before they go
      const a = turn + this.t * (0.75 + b.seed * 0.2);
      const r = 6 + b.seed * 6;
      goal.x = e.x + Math.sin(a) * r;
      goal.z = e.z + Math.cos(a) * r;
      goal.y = p.y - 1.5 + b.seed * 4;
    } else {
      goal.x = p.x;
      goal.y = p.y;
      goal.z = p.z;
      land = true;
    }
    if (this.mood === "leaving") b.size = Math.min(ROOST_SIZE, (b.size ?? 1) + dt * 6);
    this.steer(b, goal, dt, { t: this.t, top: this.mood === "leaving" ? 10 : 8.5, land, glide: this.mood === "coming" && !under });
    if (b.down > 0.5) {
      // settled: a look about, a shuffle, all at their own pace
      b.yaw += Math.sin(this.t * 0.7 + b.seed * 30) * dt * 0.5;
      b.pitch += ((Math.sin(this.t * (0.9 + b.seed) + b.seed * 11) > 0.93 ? 0.4 : -0.12) - b.pitch) * Math.min(1, dt * 9);
    }
  }

  private call(dt: number, e: RoostEnv, least: number, spread: number) {
    this.cawT -= dt;
    if (this.cawT > 0) return;
    this.cawT = least + this.rand() * spread;
    const b = this.birds[Math.floor(this.rand() * this.birds.length)];
    e.caw(b.x, b.y, b.z);
  }
}
