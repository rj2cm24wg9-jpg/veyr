import * as THREE from "three";
import { CrowdBatch, type Costume, type Person } from "../engine/crowd.ts";
import type { DisposeLater } from "../engine/dispose";
import type { Stop } from "./npcs";
import { YardView } from "./yardView.ts";

/**
 * Background villagers: people at the edges of the street scenes who are there when you talk to nobody. They
 * stand and talk in small groups, now and then walk a few steps, go indoors at night, and step aside for you.
 * They are scenery: not in the NPC table, not on the minimap, not interactable, never saved, and nothing in
 * combat, quests or the server can see them. Where they gather comes from the stops the named NPCs already use
 * (those spots are known to be walkable), so no zone geometry is read or changed.
 */

export type Spot = { x: number; z: number; r: number; n: number };

export type CrowdTier = "low" | "medium" | "high";

/** people per zone, and the costumes drawn, by tier */
export const CROWD_BUDGET: Record<CrowdTier, { people: number; costumes: number }> = {
  low: { people: 6, costumes: 2 },
  medium: { people: 16, costumes: 4 },
  high: { people: 24, costumes: 5 },
};

const COSTUMES: Costume[] = [
  { skin: 0xd8b8a0, hair: 0x4a3426, top: 0x8a7a62, bottom: 0x4a4036, boots: 0x2a2018, cut: "tunic", height: 1.76 },
  { skin: 0xc8a088, hair: 0x2a2118, top: 0x5e6b45, bottom: 0x3a3026, boots: 0x231d18, cut: "tunic", hat: "cap", height: 1.72 },
  { skin: 0xe2c8b0, hair: 0x8a5a2a, top: 0xa8654a, bottom: 0x6a5238, boots: 0x2a2018, cut: "dress", height: 1.64 },
  { skin: 0xdcc0a8, hair: 0xcdc4b4, top: 0x5a5a6a, bottom: 0x4a4a52, boots: 0x2a2018, cut: "cloak", height: 1.6 },
  { skin: 0xb88a6a, hair: 0x1c1916, top: 0xb59a55, bottom: 0x3a3026, boots: 0x2a2018, cut: "tunic", hat: "straw", height: 1.8 },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** mulberry32 */
function stream(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gathering spots from a zone's NPC stops: places somebody lingers at least six seconds, thinned so no two are
 * within `gap` metres. Each gets a group of two or three, stood a couple of metres off the named person.
 */
export function crowdSpots(stops: Stop[], total: number, gap = 7): Spot[] {
  const lingers = stops.filter((s) => s.wait >= 6);
  const out: Spot[] = [];
  for (const s of lingers) {
    if (out.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < gap)) continue;
    out.push({ x: s.x, z: s.z, r: 3.2, n: 2 });
  }
  // fill the budget evenly: 2 each, then a third where there is still room
  let left = total - out.reduce((a, s) => a + s.n, 0);
  for (let i = 0; left > 0 && out.length; i = (i + 1) % out.length) {
    if (out[i].n < 3) {
      out[i].n++;
      left--;
    } else if (out.every((s) => s.n >= 3)) break;
  }
  // too many spots for the budget: keep the first ones
  let used = 0;
  return out.filter((s) => (used + s.n <= total ? ((used += s.n), true) : false));
}

type Member = {
  p: Person;
  batch: number;
  slot: number;
  hx: number;
  hz: number;
  r: number;
  tx: number;
  tz: number;
  wait: number;
  speed: number;
};

export class Crowd {
  private batches: CrowdBatch[] = [];
  private members: Member[] = [];
  private rand: () => number;
  private clock = 0;
  /** Hearthfen only: the hens and the yard cat, who come and go with the villagers */
  private yard: YardView | null = null;
  readonly people: number;
  readonly zone: string;

  constructor(parent: THREE.Object3D, zone: string, spots: Spot[], tier: CrowdTier, seed: string, groundAt: (x: number, z: number) => number) {
    this.zone = zone;
    if (zone === "over") this.yard = new YardView(parent, tier, groundAt);
    const budget = CROWD_BUDGET[tier];
    this.rand = stream(hash(seed));
    const costumes = COSTUMES.slice(0, budget.costumes);
    const counts = new Array(costumes.length).fill(0) as number[];
    const plan: { spot: Spot; k: number }[] = [];
    let made = 0;
    for (const spot of spots) {
      for (let i = 0; i < spot.n && made < budget.people; i++, made++) {
        const k = (hash(seed + made) >>> 3) % costumes.length;
        counts[k]++;
        plan.push({ spot, k });
      }
    }
    this.people = made;
    costumes.forEach((c, k) => {
      if (!counts[k]) return void this.batches.push(null as unknown as CrowdBatch);
      const b = new CrowdBatch(c, counts[k], tier !== "low");
      parent.add(b.mesh);
      this.batches[k] = b;
    });
    const slot = new Array(costumes.length).fill(0) as number[];
    for (const { spot, k } of plan) {
      // stood on a ring around the spot, so a group is a group and not a pile
      const a = this.rand() * Math.PI * 2;
      const d = 1.6 + this.rand() * Math.max(0.1, spot.r - 1.6);
      const x = spot.x + Math.sin(a) * d, z = spot.z + Math.cos(a) * d;
      const shade = new THREE.Color().setHSL(0.08 + this.rand() * 0.05, 0.1 * this.rand(), 0.88 + this.rand() * 0.12);
      this.members.push({
        p: { x, z, y: groundAt(x, z), yaw: this.rand() * Math.PI * 2, scale: 0.94 + this.rand() * 0.12, walking: false, phase: this.rand(), show: true, shade },
        batch: k,
        slot: slot[k]++,
        hx: spot.x,
        hz: spot.z,
        r: spot.r,
        tx: x,
        tz: z,
        wait: 2 + this.rand() * 10,
        speed: 0.8 + this.rand() * 0.35,
      });
    }
  }

  update(dt: number, night: boolean, visible: boolean, groundAt: (x: number, z: number) => number, resolve: (x: number, z: number) => { x: number; z: number }, player: { x: number; z: number }, cam: { x: number; z: number }) {
    this.clock += dt;
    const live = new Array(this.batches.length).fill(0) as number[];
    for (const m of this.members) {
      const p = m.p;
      const dc = Math.hypot(p.x - cam.x, p.z - cam.z);
      // beyond the draw distance, or indoors at night: not shown and not simulated
      p.show = visible && !night && dc < 90;
      live[m.batch] = Math.max(live[m.batch], m.slot + 1);
      if (!p.show) {
        this.batches[m.batch]?.set(m.slot, p, m.speed);
        continue;
      }
      const dx = m.tx - p.x, dz = m.tz - p.z;
      const dist = Math.hypot(dx, dz);
      const dpl = Math.hypot(player.x - p.x, player.z - p.z);
      let pace = m.speed;
      if (dpl < 1.3) {
        // step aside from the player rather than stand in their way
        const ax = (p.x - player.x) / (dpl || 1), az = (p.z - player.z) / (dpl || 1);
        pace = 1.6;
        const s = resolve(p.x + ax * 1.6 * dt, p.z + az * 1.6 * dt);
        p.x = s.x;
        p.z = s.z;
        p.walking = true;
        p.yaw = Math.atan2(ax, az);
      } else if (dist > 0.3) {
        const step = Math.min(dist, m.speed * dt);
        const s = resolve(p.x + (dx / dist) * step, p.z + (dz / dist) * step);
        // blocked by a wall or a post: give up on that target
        if (Math.hypot(s.x - (p.x + (dx / dist) * step), s.z - (p.z + (dz / dist) * step)) > 0.05) {
          m.tx = p.x;
          m.tz = p.z;
        }
        p.x = s.x;
        p.z = s.z;
        p.walking = true;
        const want = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
        p.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 4);
      } else {
        p.walking = false;
        m.wait -= dt;
        // those at rest turn to face their neighbours, or you when you are near
        if (dpl < 6) {
          const want = Math.atan2(player.x - p.x, player.z - p.z);
          const diff = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
          p.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.5);
        }
        if (m.wait <= 0) {
          m.wait = 6 + this.rand() * 14;
          const a = this.rand() * Math.PI * 2;
          const d = 1.2 + this.rand() * m.r;
          const to = resolve(m.hx + Math.sin(a) * d, m.hz + Math.cos(a) * d);
          m.tx = to.x;
          m.tz = to.z;
        }
      }
      p.y = groundAt(p.x, p.z);
      this.batches[m.batch]?.set(m.slot, p, pace);
    }
    this.batches.forEach((b, k) => b?.flush(this.clock, live[k]));
    this.yard?.update(dt, night, visible, groundAt, resolve, player, cam);
  }

  triangles() {
    return this.members.reduce((a, m) => a + (this.batches[m.batch]?.triangles ?? 0), 0);
  }

  drawCalls() {
    return this.batches.filter((b) => b && b.mesh.count > 0).length;
  }

  dispose(defer?: DisposeLater) {
    for (const b of this.batches) b?.dispose(defer);
    this.yard?.dispose(defer);
    this.yard = null;
    this.batches = [];
    this.members = [];
  }
}
