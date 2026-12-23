import * as THREE from "three";
import { CrowdBatch, type Clip, type Costume, type Outfit, type Person } from "../engine/crowd.ts";
import { HAIL_REST, outfit, type Job } from "./village-life.ts";
import type { DisposeLater } from "../engine/dispose";
import type { Stop } from "./npcs";

/**
 * Background villagers: people at the edges of the street scenes who are there when you talk to nobody. Those with
 * a job (play/village-life.ts) hoe, sweep, carry and walk their rounds; the rest stand and talk in small groups and
 * now and then walk a few steps. They greet you, go indoors at night, and step aside for you.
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

/** Body shapes, most needed first: Low draws only the first two. Colours are per person (village-life.ts outfit). */
export const COSTUMES: Costume[] = [
  { boots: 0x3a2c20, cut: "tunic", hat: "cap", height: 1.76 },
  { boots: 0x40301f, cut: "dress", height: 1.66 },
  { boots: 0x3a2c20, cut: "cloak", height: 1.62 },
  { boots: 0x4a3826, cut: "tunic", hat: "straw", height: 1.8 },
  { boots: 0x33271c, cut: "tunic", height: 1.74 },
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
  /** their round, for those with one */
  job: Job | null;
  at: number;
  /** seconds spent walking without getting nearer */
  stuck: number;
  /** seconds left of a greeting, and until they may greet again */
  hail: number;
  rest: number;
  said: number;
};

/** seconds one of a pair speaks before the other answers */
const TURN = 4.5;
/** seconds a greeting stays up, and how much of it they stand still for */
const HAIL = 3.4, HAIL_STILL = 2.2;

const turnTo = (p: Person, want: number, step: number) => {
  const diff = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
  p.yaw += Math.sign(diff) * Math.min(Math.abs(diff), step);
};

/** Which people a tier shows: those with jobs first, in order, then the groups at the spots. */
export function crowdPlan(spots: Spot[], jobs: Job[], tier: CrowdTier, seed: string) {
  const { people, costumes } = CROWD_BUDGET[tier];
  const plan: { spot: Spot; job: Job | null; k: number }[] = [];
  const shapes = COSTUMES.slice(0, costumes);
  for (const job of jobs.slice(0, people)) {
    const s = job.stops[0];
    const fits = shapes.map((c, k) => ({ c, k })).filter((o) => o.c.cut === job.cut);
    const k = fits.length ? fits[hash(job.id) % fits.length].k : 0;
    plan.push({ spot: { x: s.x, z: s.z, r: 0, n: 1 }, job, k });
  }
  for (const spot of spots)
    for (let i = 0; i < spot.n && plan.length < people; i++) plan.push({ spot, job: null, k: (hash(seed + plan.length) >>> 3) % shapes.length });
  return plan;
}

export class Crowd {
  private batches: CrowdBatch[] = [];
  private members: Member[] = [];
  private rand: () => number;
  private clock = 0;
  readonly people: number;
  readonly zone: string;

  constructor(parent: THREE.Object3D, zone: string, spots: Spot[], tier: CrowdTier, seed: string, groundAt: (x: number, z: number) => number, jobs: Job[] = []) {
    this.zone = zone;
    this.rand = stream(hash(seed));
    const plan = crowdPlan(spots, jobs, tier, seed);
    this.people = plan.length;
    const wear: Outfit[][] = COSTUMES.map(() => []);
    plan.forEach(({ spot, job, k }, i) => {
      const slot = wear[k].push(outfit(i, hash(seed), COSTUMES[k].cut)) - 1;
      // stood on a ring around the spot, so a group is a group and not a pile
      const a = this.rand() * Math.PI * 2;
      const d = job ? 0 : 1.6 + this.rand() * Math.max(0.1, spot.r - 1.6);
      const x = spot.x + Math.sin(a) * d, z = spot.z + Math.cos(a) * d;
      this.members.push({
        p: { x, z, y: groundAt(x, z), yaw: job?.stops[0].face ?? this.rand() * Math.PI * 2, scale: 0.94 + this.rand() * 0.12, clip: "idle", phase: this.rand(), show: true, outfit: wear[k][slot] },
        batch: k,
        slot,
        hx: spot.x,
        hz: spot.z,
        r: spot.r,
        tx: x,
        tz: z,
        wait: job ? job.stops[0].wait * this.rand() : 2 + this.rand() * 10,
        speed: 0.95 + this.rand() * 0.35,
        job,
        at: 0,
        stuck: 0,
        hail: 0,
        rest: 0,
        said: 0,
      });
    });
    wear.forEach((w, k) => {
      if (!w.length) return;
      const b = new CrowdBatch(COSTUMES[k], w, tier !== "low");
      parent.add(b.mesh);
      this.batches[k] = b;
    });
  }

  /** what a person does when they are where they mean to be */
  private atRest(m: Member): Clip {
    if (m.job) {
      const clip = m.job.stops[m.at].clip ?? (m.job.gait === "carry" ? "hold" : "idle");
      if (m.job.turn === undefined || clip !== "talk") return clip;
      return Math.floor(this.clock / TURN) % 2 === m.job.turn ? "talk" : "idle";
    }
    return Math.floor(this.clock / TURN + m.p.phase * 3) % 3 === 0 ? "talk" : "idle";
  }

  update(dt: number, night: boolean, visible: boolean, groundAt: (x: number, z: number) => number, resolve: (x: number, z: number) => { x: number; z: number }, player: { x: number; z: number }, cam: { x: number; z: number }) {
    this.clock += dt;
    const live = new Array(COSTUMES.length).fill(0) as number[];
    for (const m of this.members) {
      const p = m.p;
      const dc = Math.hypot(p.x - cam.x, p.z - cam.z);
      // beyond the draw distance, or indoors at night: not shown and not simulated
      p.show = visible && !night && dc < 90;
      live[m.batch] = Math.max(live[m.batch], m.slot + 1);
      if (!p.show) {
        m.hail = 0;
        this.batches[m.batch]?.set(m.slot, p, m.speed);
        continue;
      }
      const dx = m.tx - p.x, dz = m.tz - p.z;
      const dist = Math.hypot(dx, dz);
      const dpl = Math.hypot(player.x - p.x, player.z - p.z);
      const toPlayer = Math.atan2(player.x - p.x, player.z - p.z);
      const walk: Clip = m.job?.gait ?? "walk";
      let pace = m.speed;
      m.rest -= dt;
      m.hail -= dt;
      if (m.job && dpl < 3.6 && m.rest <= 0) {
        m.hail = HAIL;
        m.rest = HAIL_REST;
        m.said = (m.said + 1) % m.job.lines.length;
      }
      if (dpl < 1) {
        // step aside from the player rather than stand in their way
        const ax = (p.x - player.x) / (dpl || 1), az = (p.z - player.z) / (dpl || 1);
        pace = 1.6;
        const s = resolve(p.x + ax * 1.6 * dt, p.z + az * 1.6 * dt);
        p.x = s.x;
        p.z = s.z;
        p.clip = walk;
        turnTo(p, Math.atan2(ax, az), dt * 8);
      } else if (m.hail > HAIL - HAIL_STILL) {
        // a word with whoever has come up to them, then back to it
        p.clip = m.job?.gait === "carry" ? "hold" : "talk";
        turnTo(p, toPlayer, dt * 5);
      } else if (dist > 0.3) {
        const step = Math.min(dist, m.speed * dt);
        const s = resolve(p.x + (dx / dist) * step, p.z + (dz / dist) * step);
        // blocked by a wall or a post: slide along it for a moment, then give up on that target
        const gain = dist - Math.hypot(m.tx - s.x, m.tz - s.z);
        m.stuck = gain < step * 0.3 ? m.stuck + dt : Math.max(0, m.stuck - dt);
        p.x = s.x;
        p.z = s.z;
        p.clip = walk;
        if (m.stuck > (m.job ? 1.5 : 0.1)) {
          m.stuck = 0;
          if (m.job) this.next(m);
          else {
            m.tx = p.x;
            m.tz = p.z;
          }
        }
        turnTo(p, Math.atan2(dx, dz), dt * 4);
      } else if (m.job) {
        m.stuck = 0;
        const stop = m.job.stops[m.at];
        m.wait -= dt;
        if (m.wait <= 0 && m.job.stops.length > 1) this.next(m);
        // somebody close by gets their attention; otherwise they mind their work
        if (stop.wait > 0) {
          p.clip = dpl < 2.6 ? (m.job.gait === "carry" ? "hold" : "idle") : this.atRest(m);
          if (dpl < 2.6) turnTo(p, toPlayer, dt * 3);
          else if (stop.face !== undefined) turnTo(p, stop.face, dt * 2.5);
        }
      } else {
        m.wait -= dt;
        p.clip = this.atRest(m);
        // those at rest turn to face the middle of their group, or you when you are near
        turnTo(p, dpl < 6 ? toPlayer : Math.atan2(m.hx - p.x, m.hz - p.z), dt * 1.5);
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
  }

  /** set off for the next stop of the round */
  private next(m: Member) {
    m.at = (m.at + 1) % m.job!.stops.length;
    const s = m.job!.stops[m.at];
    m.tx = s.x;
    m.tz = s.z;
    m.wait = s.wait * (0.8 + this.rand() * 0.4);
  }

  /** call `say` for everyone greeting the player just now */
  eachSpeech(say: (id: string, x: number, y: number, z: number, text: string) => void) {
    for (const m of this.members) if (m.job && m.hail > 0 && m.p.show) say(m.job.id, m.p.x, m.p.y + COSTUMES[m.batch].height * m.p.scale, m.p.z, m.job.lines[m.said]);
  }

  /** for the browser checks: where everyone is, what they are doing and which stop they are on */
  roll() {
    return this.members.map((m) => ({ id: m.job?.id ?? "group", x: m.p.x, z: m.p.z, clip: m.p.clip, at: m.at, show: m.p.show }));
  }

  triangles() {
    return this.members.reduce((a, m) => a + (this.batches[m.batch]?.triangles ?? 0), 0);
  }

  drawCalls() {
    return this.batches.filter((b) => b && b.mesh.count > 0).length;
  }

  dispose(defer?: DisposeLater) {
    for (const b of this.batches) b?.dispose(defer);
    this.batches = [];
    this.members = [];
  }
}
