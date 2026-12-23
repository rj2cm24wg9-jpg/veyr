import * as THREE from "three";
import { CrowdBatch, type Clip, type Costume, type Outfit, type Person } from "../engine/crowd.ts";
import { HAIL_REST, outfit, type Job } from "./village-life.ts";
import { BACK, NOON, NOON_LAST, NOON_LINES, NOON_SPREAD, PLACES, REPLY_LINES, SIT_LINES, type Place } from "./village-noon.ts";
import { DOOR_GAP, DOUSE_LINES, DUSK, EVENINGS, EVENING_LINES, HOMES, LAMP_LINES, LAST_HOME, LEAVE, LEAVE_SPREAD, MORNING_LINES, RISE, STRETCH, WAKE, WAKE_SPREAD, isEvening, isMorning, roundOf, underLamp, villageClock, wayHome, type Evening, type HomeId, type Lantern, type Pt } from "./village-dusk.ts";
import type { DisposeLater } from "../engine/dispose";
import type { Stop } from "./npcs";
import { YardView } from "./yardView.ts";

/**
 * Background villagers: people at the edges of the street scenes who are there when you talk to nobody. Those with
 * a job (play/village-life.ts) hoe, sweep, carry and walk their rounds; the rest stand and talk in small groups and
 * now and then walk a few steps. They greet you and step aside for you. At dusk (play/village-dusk.ts) some go round
 * with the lanterns, everyone walks home, by night they are indoors, and at dawn they come
 * out one by one, the lanterns are put out, and they go to work.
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
  said: string;
  heard: number;
  /** their evening, and where in the day they are: at their round, on the way home, indoors, up and putting lanterns out, or away to eat */
  eve: Evening | null;
  leaves: number;
  wakes: number;
  day: "out" | "going" | "in" | "up" | "noon";
  /** where they eat at midday, how long after noon they stop work, and whether they have sat down to it */
  place: Place | null;
  late: number;
  sat: boolean;
  /** seconds until they answer somebody who has just sat down */
  answer: number;
  /** seconds left of a stretch on the doorstep */
  yawn: number;
  /** the lantern they are going to or reaching up to, and seconds left there once it burns */
  lamp: Lantern | null;
  wick: number;
  /** corners still to walk round before they are where they are going */
  path: Pt[];
  hop: { x: number; z: number; d: number; rise: number } | null;
  /** of an evening and a morning: where they stand by their own door, which way the house is, seconds before they go in (null once they are), and whether they have got there */
  porch: { x: number; z: number; nx: number; nz: number; left: number | null; here: boolean } | null;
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

/** hours before LEAVE that those without a lantern to light start for home, so there is light to see them by;
 * seconds spent by the door once there; and the hour by which everybody turns in */
const EARLY = 0.7, LINGER = 20, TURN_IN = 20.5;
/** to whoever comes by as they stand there, and over the shoulder as they go in. Plain words: no quest or story news. */
const DOORSTEP_LINES = ["That's me home. Good evening.", "Good to be off my feet.", "Lanterns look well tonight.", "Get yourself somewhere warm.", "Quiet evening. I like them quiet."];
const NIGHT_LINES = ["Good night.", "Good night to you.", "Sleep well.", "That's me. Good night."];

/** seconds a morning is looked over from the step before work, by those with no lanterns to put out; and what they say as they go */
const LOOK = 6;
const OFF_LINES = ["Well. Work won't do itself.", "Best make a start.", "I'll be off, then. Mind how you go.", "Right. To it."];

/** lamplighters step out: the round will not wait for them */
const LAMP_PACE = 1.5;

/** The points to walk through to get from one place to another without brushing anything; none when the straight way will do. */
function around(from: Pt, to: Pt, clear: (x: number, z: number) => boolean): Pt[] {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
  const open = (a: Pt, b: Pt) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
    for (let i = 1; i < n; i++) if (!clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  };
  // somebody working among the pumpkins squeezes in as they always have
  if (d < 1 || !clear(to.x, to.z) || open(from, to)) return [];
  let first = -1, last = 0;
  for (let s = 0; s < d; s += 0.25) if (!clear(from.x + (dx * s) / d, from.z + (dz * s) / d)) { if (first < 0) first = s; last = s; }
  // one thing in the way: a step to the nearer side as they come up to it, and back as they leave it
  const past = (side: number) => {
    const at = (s: number) => ({ x: from.x + (dx * s - dz * side) / d, z: from.z + (dz * s + dx * side) / d });
    const a = at(Math.max(d * 0.1, first - 0.6)), b = at(Math.min(d * 0.9, last + 0.6));
    return clear(a.x, a.z) && clear(b.x, b.z) && open(from, a) && open(a, b) && open(b, to) ? [a, b, to] : null;
  };
  if (first >= 0) for (let off = 0.2; off <= 3; off += 0.2) for (const side of [1, -1]) {
    // with room to spare where there is any, as people cut their corners
    const way = past(off * side);
    if (way) return past((off + 0.35) * side) ?? way;
  }
  return wayHome(from, to, clear) ?? [];
}

export class Crowd {
  private batches: CrowdBatch[] = [];
  private members: Member[] = [];
  private rand: () => number;
  private clock = 0;
  /** Hearthfen only: the hens and the yard cat, who come and go with the villagers */
  private yard: YardView | null = null;
  readonly people: number;
  readonly zone: string;
  /** the village's lanterns in the order they are lit, those burning now, and those somebody is seeing to */
  private round: Lantern[] = [];
  private burning: readonly Pt[] = [];
  private seen = new Set<Lantern>();
  private morning = false;
  /** when somebody last came out of each door */
  private doors = new Map<HomeId, number>();
  private started = false;
  private hour = 12;

  constructor(parent: THREE.Object3D, zone: string, spots: Spot[], tier: CrowdTier, seed: string, groundAt: (x: number, z: number) => number, jobs: Job[] = []) {
    this.zone = zone;
    if (zone === "over") this.yard = new YardView(parent, tier, groundAt);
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
        said: "",
        heard: 0,
        eve: (job && EVENINGS[job.id]) ?? null,
        leaves: job && EVENINGS[job.id]?.lamps ? DUSK : LEAVE - EARLY + LEAVE_SPREAD * ((hash(seed + i) >>> 5) % 100) / 100,
        wakes: job && EVENINGS[job.id]?.lamps ? RISE + i * 0.02 : WAKE + WAKE_SPREAD * ((hash(seed + i) >>> 9) % 100) / 100,
        day: "out",
        yawn: 0,
        porch: null,
        place: (job && PLACES[job.id]) ?? null,
        late: NOON_SPREAD * ((hash(seed + i) >>> 13) % 100) / 100,
        sat: false,
        answer: 0,
        lamp: null,
        wick: 0,
        path: [],
        hop: null,
      });
    });
    wear.forEach((w, k) => {
      if (!w.length) return;
      const b = new CrowdBatch(COSTUMES[k], w, tier !== "low");
      parent.add(b.mesh);
      this.batches[k] = b;
    });
  }

  /** somebody who takes turns talking, close enough to talk to: not while the other is away at work */
  private company(m: Member) {
    return this.members.some((o) => o !== m && o.job?.turn !== undefined && o.day === "out" && Math.hypot(o.p.x - m.p.x, o.p.z - m.p.z) < 2.6);
  }

  /** what a person does when they are where they mean to be */
  private atRest(m: Member): Clip {
    if (m.job) {
      const clip = m.job.stops[m.at].clip ?? (m.job.gait === "carry" ? "hold" : "idle");
      if (m.job.turn === undefined || clip !== "talk") return clip;
      return Math.floor(this.clock / TURN) % 2 === m.job.turn && this.company(m) ? "talk" : "idle";
    }
    return Math.floor(this.clock / TURN + m.p.phase * 3) % 3 === 0 ? "talk" : "idle";
  }

  update(dt: number, night: boolean, visible: boolean, groundAt: (x: number, z: number) => number, resolve: (x: number, z: number) => { x: number; z: number }, player: { x: number; z: number }, cam: { x: number; z: number }, hour = 12, lamps?: readonly Pt[]) {
    this.clock += dt;
    this.hour = hour;
    if (lamps) {
      villageClock.hour = hour;
      this.burning = lamps;
      this.round = roundOf(lamps);
    }
    const clear = (x: number, z: number) => {
      const s = resolve(x, z);
      return Math.hypot(s.x - x, s.z - z) < 0.02;
    };
    // each half of the day has a lantern round of its own
    if (this.morning !== hour < 12) {
      this.morning = hour < 12;
      this.seen.clear();
    }
    // the realm puts the clock right now and then: a small step back must not send people in and out again
    const slack = this.started ? 0.3 : 0, fresh = !this.started;
    this.started = true;
    const live = new Array(COSTUMES.length).fill(0) as number[];
    for (const m of this.members) {
      const p = m.p;
      const dc = Math.hypot(p.x - cam.x, p.z - cam.z);
      // beyond the draw distance, or indoors at night: not shown and not simulated
      p.show = visible && !night && dc < 90;
      if (m.eve) {
        // whoever is still walking home in front of you when night falls is let get there
        const late = night && m.day === "going" && visible && hour >= DUSK && hour < LAST_HOME && dc < 45;
        if (night && !late) this.indoors(m);
        else if (hour >= m.leaves && m.day === "out" && !night) this.leave(m, clear);
        else if (m.day === "out" && hour >= 4 && hour < m.wakes - slack) this.indoors(m);
        else if (!night && hour < DUSK - slack) {
          if (m.day === "going") this.setOut(m, clear);
          else if (m.day === "in" && hour >= m.wakes) this.rise(m, clear);
        }
        if (m.place && m.day === "out" && hour >= NOON + m.late && hour < (fresh ? BACK : NOON_LAST)) this.dine(m, clear, fresh && hour > NOON + 0.3);
        else if (m.day === "noon" && (hour < NOON - slack || hour >= BACK + m.late)) this.setOut(m, clear);
        p.show = visible && dc < 90 && m.day !== "in";
      }
      live[m.batch] = Math.max(live[m.batch], m.slot + 1);
      if (!p.show) {
        m.hail = 0;
        this.batches[m.batch]?.set(m.slot, p, m.speed);
        continue;
      }
      if (m.path.length && Math.hypot(m.tx - p.x, m.tz - p.z) <= 0.3) this.corner(m);
      const dx = m.tx - p.x, dz = m.tz - p.z;
      const dist = Math.hypot(dx, dz);
      const dpl = Math.hypot(player.x - p.x, player.z - p.z);
      const toPlayer = Math.atan2(player.x - p.x, player.z - p.z);
      const walk: Clip = m.eve?.lamps && m.day !== "out" && m.day !== "noon" ? "walk" : m.job?.gait ?? "walk";
      let pace = m.lamp ? LAMP_PACE : m.speed;
      m.rest -= dt;
      m.hail -= dt;
      const seated = m.sat && !!m.place?.from;
      // at work, and which work: a passer-by gets a word, and then they get on with it
      const stop = m.job && m.day === "out" && !m.path.length ? m.job.stops[m.at] : null;
      // work is done at the thing itself, not a step short of it
      const near = stop?.clip ? 0.08 : 0.3;
      const task = dist <= near ? stop : null;
      const busy = !!task?.clip && task.clip !== "talk";
      if (m.answer > 0 && (m.answer -= dt) <= 0 && m.sat) this.say(m, REPLY_LINES);
      if (m.job && dpl < 3.6 && m.rest <= 0 && m.hail <= 0 && m.yawn <= 0) {
        m.hail = HAIL;
        m.rest = HAIL_REST;
        const early = isMorning(hour), late = isEvening(hour);
        const lines = m.day === "noon" ? NOON_LINES : early ? (m.lamp ? DOUSE_LINES : MORNING_LINES) : late ? (m.lamp ? LAMP_LINES : m.porch?.here ? DOORSTEP_LINES : EVENING_LINES) : task?.say ?? m.job.lines;
        m.said = lines[(m.heard++ + (early || late || m.day === "noon" ? this.members.indexOf(m) : 1)) % lines.length];
      }
      if (seated) {
        // a seat is a seat: they neither get up for you nor turn round in it
        const ease = Math.min(1, dt * 6);
        p.x += (m.tx - p.x) * ease;
        p.z += (m.tz - p.z) * ease;
        turnTo(p, m.place!.face, dt * 6);
        p.clip = m.hail > 0 || Math.floor(this.clock / TURN) % 3 === m.slot % 3 ? "sit" : "eat";
      } else if (task?.clip === "weave") {
        // sat to it on a bench: they talk without getting up
        const ease = Math.min(1, dt * 6);
        p.x += dx * ease;
        p.z += dz * ease;
        turnTo(p, task.face ?? p.yaw, dt * 6);
        p.clip = "weave";
        m.wait -= dt;
        if (m.wait <= 0) this.next(m, clear);
      } else if (dpl < 1 && !m.hop && m.p.clip !== "light") {
        // step aside from the player rather than stand in their way
        let ax = (p.x - player.x) / (dpl || 1), az = (p.z - player.z) / (dpl || 1);
        const then = m.path[0];
        if (stop && !stop.wait && dist < 1.6) this.next(m, clear); // stood on the corner they were turning at: near enough
        else if (m.porch && !then && dist < 1.6) {
          // you are stood in their place by the door: beside you will do
          m.tx = p.x;
          m.tz = p.z;
        } else if (then && !then.hop && !then.step && dist < 1.6) this.corner(m);
        else if (dist > near) {
          // on their way somewhere: round the player on the side that gets them there, not back and forth
          const side = az * dx - ax * dz < 0 ? -1 : 1;
          [ax, az] = [ax * 0.5 + az * side * 0.87, az * 0.5 - ax * side * 0.87];
        }
        pace = 1.6;
        const s = resolve(p.x + ax * 1.6 * dt, p.z + az * 1.6 * dt);
        p.x = s.x;
        p.z = s.z;
        p.clip = walk;
        turnTo(p, Math.atan2(ax, az), dt * 8);
      } else if (m.hail > HAIL - HAIL_STILL && dpl < 5 && !m.hop && m.yawn <= 0 && p.clip !== "light") {
        // a word with whoever has come up to them, then back to it
        p.clip = walk === "carry" ? "hold" : "talk";
        turnTo(p, toPlayer, dt * 5);
      } else if (m.yawn > 0) {
        m.yawn -= dt;
        p.clip = "wake";
        turnTo(p, m.porch?.here ? Math.atan2(-m.porch.nx, -m.porch.nz) : Math.atan2(dx, dz), dt * 3);
      } else if (dist > near) {
        const step = Math.min(dist, pace * dt);
        const nx = p.x + (dx / dist) * step, nz = p.z + (dz / dist) * step;
        const s = m.hop ? { x: nx, z: nz } : resolve(nx, nz);
        // blocked by a wall or a post: slide along it for a moment, then give up on that target
        const gain = dist - Math.hypot(m.tx - s.x, m.tz - s.z);
        m.stuck = gain < step * 0.3 ? m.stuck + dt : Math.max(0, m.stuck - dt);
        p.x = s.x;
        p.z = s.z;
        p.clip = walk;
        if (m.stuck > (m.job ? 1.5 : 0.1)) {
          m.stuck = 0;
          if (this.detour(m, clear)) this.corner(m);
          else if (m.path.length) this.corner(m);
          else if (m.job && m.day === "out") this.next(m, clear);
          else {
            m.tx = p.x;
            m.tz = p.z;
          }
        }
        turnTo(p, Math.atan2(dx, dz), dt * 4);
      } else if (m.day === "going" || m.day === "up") {
        this.arrive(m, dt, dpl, toPlayer, clear);
      } else if (m.day === "noon") {
        this.settle(m, dt, dpl);
      } else if (m.job) {
        m.stuck = 0;
        const stop = m.job.stops[m.at];
        m.wait -= dt;
        if (m.wait <= 0 && m.job.stops.length > 1) this.next(m, clear);
        // somebody close by gets the attention of anyone with nothing in hand
        if (stop.wait > 0) {
          p.clip = dpl < 2.6 && !busy ? (m.job.gait === "carry" ? "hold" : "idle") : this.atRest(m);
          if (dpl < 2.6 && !busy) turnTo(p, toPlayer, dt * 3);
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
      if (m.hop) p.y += m.hop.rise * Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - Math.hypot(m.hop.x - p.x, m.hop.z - p.z) / m.hop.d)));
      this.batches[m.batch]?.set(m.slot, p, pace);
    }
    this.batches.forEach((b, k) => b?.flush(this.clock, live[k]));
    this.yard?.update(dt, night, visible, groundAt, resolve, player, cam);
  }

  /** caught on something: the way round it to where they were going, if there is one that is not the way they tried */
  private detour(m: Member, clear: (x: number, z: number) => boolean) {
    if (!m.job || m.hop) return false;
    const way = wayHome(m.p, { x: m.tx, z: m.tz }, clear);
    if (!way || way.length < 2) return false;
    m.path.unshift(...way);
    return true;
  }

  private corner(m: Member) {
    const c = m.path.shift()!;
    m.stuck = 0;
    m.tx = c.x;
    m.tz = c.z;
    m.hop = c.hop || c.step ? { rise: c.hop ? 0.85 : 0, x: c.x, z: c.z, d: Math.max(0.5, Math.hypot(c.x - m.p.x, c.z - m.p.z)) } : null;
  }

  /** the working day is over: lanterns first for those who see to them, then home */
  private leave(m: Member, clear: (x: number, z: number) => boolean) {
    // caught at work rather than between two jobs: they straighten up from it and stretch before they go
    const done = !m.path.length && !["idle", "walk", "carry", "hold", "talk"].includes(m.p.clip);
    m.day = "going";
    m.rest = 0;
    const at = this.stand(m);
    // over the rail only if they are still inside it: from there no way round exists
    this.onward(m, this.over(m, at, clear), clear);
    if (done) m.yawn = STRETCH;
  }

  /** drop whatever way they were on; the way starts from the side of their seat if they are in one */
  private stand(m: Member): Pt {
    const s = m.place;
    m.path = [];
    m.hop = null;
    m.sat = false;
    m.answer = 0;
    if (!s?.from || Math.hypot(m.p.x - s.x, m.p.z - s.z) > 0.4) return m.p;
    m.path.push({ ...s.from, step: true });
    return s.from;
  }

  /** over the garden rail, if they are inside it */
  private over(m: Member, at: Pt, clear: (x: number, z: number) => boolean): Pt {
    const hop = m.eve?.hop;
    if (!hop || wayHome(at, hop, clear)) return at;
    m.path.push({ ...hop, hop: true });
    return hop;
  }

  /** midday: down tools and off to eat, or there already when the village is first seen halfway through it */
  private dine(m: Member, clear: (x: number, z: number) => boolean, there: boolean) {
    const s = m.place!, to = s.from ?? s;
    const at = this.stand(m);
    m.day = "noon";
    if (there) {
      m.p.x = m.tx = s.x;
      m.p.z = m.tz = s.z;
      m.p.yaw = s.face;
      m.sat = true;
      return;
    }
    const from = this.over(m, at, clear);
    m.path.push(...(wayHome(from, to, clear) ?? [to]));
    if (s.from) m.path.push({ x: s.x, z: s.z, step: true });
    this.corner(m);
  }

  /** where they eat: down on the bench, or stood in the ring, with a word for whoever is there already */
  private settle(m: Member, dt: number, dpl: number) {
    const s = m.place!;
    m.hop = null;
    if (!m.sat && Math.hypot(m.p.x - s.x, m.p.z - s.z) < 0.5) {
      m.sat = true;
      m.tx = s.x;
      m.tz = s.z;
      const near = this.members.filter((o) => o !== m && o.sat && Math.hypot(o.p.x - s.x, o.p.z - s.z) < 2.6);
      if (near.length && dpl < 12) {
        this.say(m, SIT_LINES);
        near[m.heard % near.length].answer = 1.6;
      }
    }
    m.p.clip = Math.floor(this.clock / TURN) % 4 === m.slot % 4 ? "talk" : "idle";
    turnTo(m.p, s.face, dt * 3);
  }

  private say(m: Member, lines: string[]) {
    m.said = lines[(m.heard++ + this.members.indexOf(m)) % lines.length];
    m.hail = HAIL;
  }

  /** to the next lantern they can be at before its turn, or home (to work, of a morning) when there is none left for them */
  private onward(m: Member, from: Pt, clear: (x: number, z: number) => boolean) {
    const eve = m.eve!, up = m.day === "up";
    m.wick = 0;
    m.lamp = null;
    if (eve.lamps) for (const l of up ? [...this.round].reverse() : this.round) {
      // a way round is longer than the straight line, and the hour is 90 seconds long
      const there = this.hour + (Math.hypot(l.x - from.x, l.z - from.z) * 1.25) / LAMP_PACE / 90;
      if (this.seen.has(l) || there > (up ? l.out : l.due)) continue;
      const at = underLamp(l, from, clear), way = at && wayHome(from, at, clear);
      if (!way) continue;
      this.seen.add(l);
      m.lamp = l;
      m.path.push(...way);
      return this.corner(m);
    }
    if (up) return this.setOut(m, clear);
    const { door } = HOMES[eve.home];
    m.porch = this.doorstep(m, clear);
    m.path.push(...(wayHome(from, m.porch, clear) ?? wayHome(from, door, clear) ?? [door]));
    this.corner(m);
  }

  /** a place of their own by the door they live behind: beside it, not in the way of it, and not on anybody's toes */
  private doorstep(m: Member, clear: (x: number, z: number) => boolean): NonNullable<Member["porch"]> {
    const { home } = m.eve!, { door } = HOMES[home];
    let nx = 0, nz = 0;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) if (!clear(door.x + Math.sin(a) * 0.9, door.z + Math.cos(a) * 0.9)) { nx += Math.sin(a); nz += Math.cos(a); }
    if (Math.hypot(nx, nz) < 0.5) { nx = door.x; nz = door.z; }
    const n = Math.hypot(nx, nz);
    nx /= n;
    nz /= n;
    const left = LINGER + this.rand() * 10;
    for (const side of [1.1, -1.1, 2, -2]) for (const out of [0.2, 0.6, 1]) {
      const x = door.x - nx * out - nz * side, z = door.z - nz * out + nx * side;
      if (clear(x, z) && !this.members.some((o) => o !== m && o.porch && Math.hypot(o.porch.x - x, o.porch.z - z) < 0.8)) return { x, z, nx, nz, left, here: false };
    }
    return { x: door.x - nx * 0.6, z: door.z - nz * 0.6, nx, nz, left, here: false };
  }

  /** stood by the door: out at the day, half turned to whoever is beside them, and to you if you come up */
  private byDoor(m: Member, dt: number, dpl: number, toPlayer: number) {
    const s = m.porch!;
    const mate = this.members.find((o) => o !== m && o.porch?.here && o.porch.left !== null && o.eve!.home === m.eve!.home && Math.hypot(o.p.x - m.p.x, o.p.z - m.p.z) < 3.4);
    m.p.clip = mate && Math.floor(this.clock / TURN) % 2 === (m.slot < mate.slot || (m.slot === mate.slot && m.batch < mate.batch) ? 0 : 1) ? "talk" : m.job!.gait === "carry" && !m.eve!.lamps ? "hold" : "idle";
    // out at the evening or the morning, half turned to whoever is beside them
    const fx = -s.nx + (mate ? (mate.p.x - m.p.x) / 2.4 : 0), fz = -s.nz + (mate ? (mate.p.z - m.p.z) / 2.4 : 0);
    turnTo(m.p, dpl < 4 ? toPlayer : Math.atan2(fx, fz), dt * 3);
  }

  /** home for the night: by the door until the last of the household is back, a word between them, then in, one at a time */
  private atDoor(m: Member, dt: number, dpl: number, toPlayer: number) {
    const { home } = m.eve!, { door } = HOMES[home], s = m.porch!;
    if (s.left === null) return this.indoors(m);
    if (!s.here) { s.here = true; m.rest = 0; } // home: they have a word for you again
    s.left -= dt;
    this.byDoor(m, dt, dpl, toPlayer);
    const waiting = this.members.some((o) => o !== m && o.eve?.home === home && (o.day === "out" || (o.day === "going" && !o.porch?.here)));
    if (((s.left > 0 || waiting) && this.hour < TURN_IN) || m.hail > 0 || this.clock - (this.doors.get(home) ?? -DOOR_GAP) < DOOR_GAP) return;
    this.doors.set(home, this.clock);
    if (dpl < 9) this.say(m, NIGHT_LINES);
    s.left = null;
    m.path = [{ x: door.x, z: door.z, step: true }, { x: door.x + s.nx, z: door.z + s.nz, step: true }];
    this.corner(m);
  }

  /** at a lantern: reach up until it has caught (or gone out), then on to the next, or home; at the door: in */
  private arrive(m: Member, dt: number, dpl: number, toPlayer: number, clear: (x: number, z: number) => boolean) {
    m.hop = null;
    const l = m.lamp, up = m.day === "up";
    if (!l) return !up ? this.atDoor(m, dt, dpl, toPlayer) : m.porch ? this.onStep(m, dt, dpl, toPlayer, clear) : this.setOut(m, clear);
    const turn = up ? l.out : l.due;
    turnTo(m.p, Math.atan2(l.x - m.p.x, l.z - m.p.z), dt * 5);
    // hands up a few seconds before its turn; waiting under it until then
    const soon = this.hour > turn - 3 / 90;
    m.p.clip = soon ? "light" : "idle";
    if (!soon) return;
    m.wick += this.burning.includes(l.lamp) !== up ? dt : 0;
    if (m.wick > 1.2 || this.hour > turn + 8 / 90) this.onward(m, m.p, clear);
  }

  private indoors(m: Member) {
    if (m.day === "in") return;
    const { door } = HOMES[m.eve!.home];
    m.day = "in";
    m.p.x = m.tx = door.x;
    m.p.z = m.tz = door.z;
    m.path = [];
    m.lamp = null;
    m.hop = null;
    m.porch = null;
    m.sat = false;
    m.wick = m.hail = m.yawn = 0;
  }

  /** morning: out through the door when nobody else is in it, to their own side of the step */
  private rise(m: Member, clear: (x: number, z: number) => boolean) {
    const { home } = m.eve!;
    if (this.clock - (this.doors.get(home) ?? -DOOR_GAP) < DOOR_GAP) return;
    this.doors.set(home, this.clock);
    m.day = "up";
    const { door } = HOMES[home], s = (m.porch = this.doorstep(m, clear));
    m.rest = 20; // not a word until they are out on the step
    s.left = m.eve!.lamps ? 0 : LOOK + this.rand() * 5;
    m.p.x = door.x + s.nx;
    m.p.z = door.z + s.nz;
    m.p.yaw = Math.atan2(-s.nx, -s.nz);
    m.path = [{ x: door.x, z: door.z, step: true }, { x: s.x, z: s.z, step: true }];
    this.corner(m);
  }

  /** out on the step of a morning: a stretch, a word for whoever is there, and off */
  private onStep(m: Member, dt: number, dpl: number, toPlayer: number, clear: (x: number, z: number) => boolean) {
    const s = m.porch!;
    if (!s.here) {
      s.here = true;
      m.yawn = STRETCH; // the stretch first, then good morning
      m.rest = 0;
      return;
    }
    s.left! -= dt;
    this.byDoor(m, dt, dpl, toPlayer);
    if (s.left! > 0 || (m.hail > 0 && !m.eve!.lamps)) return;
    m.porch = null;
    if (dpl < 5 && !m.eve!.lamps) this.say(m, OFF_LINES);
    this.onward(m, m.p, clear);
  }

  /** off to work, from wherever they are */
  private setOut(m: Member, clear: (x: number, z: number) => boolean) {
    const stop = m.job!.stops[0], hop = m.eve!.hop;
    const at = this.stand(m);
    m.day = "out";
    m.porch = null;
    m.at = 0;
    m.wait = stop.wait;
    m.wick = 0;
    m.lamp = null;
    m.path.push(...(wayHome(at, hop ?? stop, clear) ?? [hop ?? stop]));
    if (hop) m.path.push({ ...stop, hop: true });
    this.corner(m);
  }

  /** set off for the next stop of the round, round whatever stands in the way: the better tiers put out things Low does not */
  private next(m: Member, clear: (x: number, z: number) => boolean) {
    m.at = (m.at + 1) % m.job!.stops.length;
    const s = m.job!.stops[m.at];
    m.tx = s.x;
    m.tz = s.z;
    m.wait = s.wait * (0.8 + this.rand() * 0.4);
    m.path = around(m.p, s, clear);
    if (m.path.length) this.corner(m);
  }

  /** call `say` for everyone greeting the player just now */
  eachSpeech(say: (id: string, x: number, y: number, z: number, text: string) => void) {
    for (const m of this.members) if (m.job && m.hail > 0 && m.p.show) say(m.job.id, m.p.x, m.p.y + COSTUMES[m.batch].height * m.p.scale, m.p.z, m.said);
  }

  /** for the browser checks: where everyone is, what they are doing and which stop they are on */
  roll() {
    return this.members.map((m) => ({ id: m.job?.id ?? "group", x: m.p.x, z: m.p.z, clip: m.p.clip, at: m.at, show: m.p.show, day: m.day, lamp: m.lamp ? [m.lamp.x, m.lamp.z] : null }));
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
