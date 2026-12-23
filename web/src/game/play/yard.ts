/**
 * Hearthfen's hens and yard cat: what they do, with no three.js and no network.
 *
 * Where an undisturbed animal is comes from the clock alone, so two players looking at the yard see the same hens in
 * the same places without a message being sent, and somebody who has just arrived sees them too. A fright is worked out
 * by each client from the people it can see: the birds run, stand and look, then walk back into that shared pattern.
 * They are scenery like the background villagers (play/crowd.ts): never saved, never a target, not on the map.
 */

export type Pt = { x: number; z: number };
/** somebody who might frighten an animal, and how fast they are moving (m/s) */
export type Threat = Pt & { speed: number };
export type Act = "idle" | "walk" | "run" | "forage" | "sit" | "groom" | "loaf";
export type Beast = Pt & {
  yaw: number;
  act: Act;
  /** seconds into a standing act, or metres walked in a moving one: the renderer turns either into a frame */
  at: number;
  /** gone indoors for the night */
  hidden: boolean;
  mood: "calm" | "flee" | "wary" | "back";
};

/** the open grass west of the well, between the thatched houses */
export const YARD = { x: -11.2, z: -4.9, r: 3.6, flee: 6 } as const;
export const HENS = 6;
/** house doors the villagers already use at night */
const ROOST: Pt = { x: -15.4, z: -1 };
const CAT_DOOR: Pt = { x: -7.6, z: 9.7 };

const HEN_SLOT = 13;
const HEN_PACE = 0.5;
export const CAT_SLOT = 75;
const CAT_PACE = 0.85;
/** walking briskly or running; a player easing the stick forward does not send the hens off */
export const STARTLE_SPEED = 3.2;

/** places the cat likes to lie; it uses the ones the sun is on */
export const SUN_SPOTS: readonly Pt[] = [
  { x: -7.6, z: -7.4 }, { x: -14.2, z: -7.4 }, { x: -8.4, z: -0.4 }, { x: -9.6, z: 3.6 }, { x: -5.4, z: 2.2 }, { x: -10.4, z: -9.2 },
];
/** the houses around the yard (world/overworld.ts), as posts tall and wide enough to throw their shade */
const HOUSES: readonly (Pt & { r: number; h: number })[] = [
  { x: -12, z: -13, r: 3.4, h: 5.2 }, { x: -11.5, z: 10, r: 3.7, h: 5.6 }, { x: -18.5, z: -1, r: 3, h: 5 }, { x: -19, z: 16.5, r: 3.3, h: 5 }, { x: 14.5, z: -7, r: 3.4, h: 5.4 },
];

/** 0..1 from three whole numbers; the same on every device */
export function chance(a: number, b: number, c: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** where hen `i` feeds in its slot `k`: anywhere in its own wedge of the yard, so no two ever share a spot */
function feedAt(i: number, k: number): Pt {
  const a = ((i + 0.5 + (chance(i, k, 3) - 0.5) * 0.6) / HENS) * Math.PI * 2, r = 1 + chance(i, k, 4) * (YARD.r - 1);
  return { x: YARD.x + Math.sin(a) * r, z: YARD.z + Math.cos(a) * r };
}

/** Hen `i` at clock time `t` (seconds) when nothing has disturbed it. */
export function henAt(i: number, t: number): Pt & { yaw: number; act: Act; at: number } {
  const own = t + i * 2.9, k = Math.floor(own / HEN_SLOT), u = own - k * HEN_SLOT;
  const a = feedAt(i, k - 1), b = feedAt(i, k);
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-6, yaw = Math.atan2(dx, dz), gone = u * HEN_PACE;
  if (gone < d) return { x: a.x + (dx / d) * gone, z: a.z + (dz / d) * gone, yaw, act: "walk", at: gone };
  return { x: b.x, z: b.z, yaw, act: chance(i, k, 5) < 0.8 ? "forage" : "idle", at: u - d / HEN_PACE };
}

/** Is the sun on this spot, given the direction towards it? */
export function sunlit(p: Pt, sun: { x: number; y: number; z: number }): boolean {
  const flat = Math.hypot(sun.x, sun.z);
  if (sun.y < 0.05) return false;
  if (flat < 1e-3) return true;
  const ux = sun.x / flat, uz = sun.z / flat;
  return !HOUSES.some((h) => {
    const dx = h.x - p.x, dz = h.z - p.z, along = dx * ux + dz * uz;
    return along > 0 && Math.abs(dx * uz - dz * ux) < h.r && (along * sun.y) / flat < h.h;
  });
}

/**
 * The spot the cat has chosen in clock slot `k`: one of the odd or the even ones by turns, so it always moves on, and the
 * first of those with the sun on it. Shade creeping over some other spot never makes it get up.
 */
export function catSpot(k: number, sun: { x: number; y: number; z: number }): Pt {
  const n = SUN_SPOTS.length / 2, side = k & 1, from = (((k >> 1) % n) + n) % n;
  const mine = Array.from({ length: n }, (_, j) => SUN_SPOTS[((from + j) % n) * 2 + side]);
  return mine.find((p) => sunlit(p, sun)) ?? SUN_SPOTS.find((p) => sunlit(p, sun)) ?? mine[0];
}

type Mind = Beast & { t: number; dx: number; dz: number; pace: number; ox: number; oz: number; fresh: boolean; stuck: number; round: number; side: number };
type Resolve = (x: number, z: number) => Pt;

const turn = (from: number, to: number, max: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.sign(d) * Math.min(Math.abs(d), max);
};

export class Yard {
  readonly hens: Beast[];
  readonly cat: Beast;
  private minds: Mind[];
  private last = 0;

  constructor() {
    const mind = (): Mind => ({ x: 0, z: 0, yaw: 0, act: "idle", at: 0, hidden: false, mood: "calm", t: 0, dx: 0, dz: 0, pace: 0, ox: 0, oz: 0, fresh: true, stuck: 0, round: 0, side: 1 });
    this.minds = Array.from({ length: HENS + 1 }, mind);
    this.hens = this.minds.slice(0, HENS);
    this.cat = this.minds[HENS];
  }

  /** Nobody is there to see: the next update puts every animal straight where the clock says. */
  sleep() {
    for (const m of this.minds) m.fresh = true;
  }

  /**
   * Bring the yard up to `clock`. Time here is the clock's own, not the game's frame time, which is capped when frames
   * are slow: a bird walking home on capped time would never catch up with the pattern on a struggling phone.
   */
  follow(clock: number, night: boolean, sun: { x: number; y: number; z: number }, threats: readonly Threat[], resolve: Resolve) {
    const gone = clock - this.last;
    // a tab left in the background, or a clock put right: nobody saw the gap, so start afresh
    if (gone < 0 || gone > 2) this.sleep();
    const steps = gone < 0 || gone > 2 ? 1 : Math.max(1, Math.ceil(gone / 0.1)), dt = gone < 0 || gone > 2 ? 0 : gone / steps;
    for (let i = 1; i <= steps; i++) this.update(dt, clock - dt * (steps - i), night, sun, threats, resolve);
    this.last = clock;
  }

  update(dt: number, clock: number, night: boolean, sun: { x: number; y: number; z: number }, threats: readonly Threat[], resolve: Resolve) {
    this.minds.forEach((m, i) => {
      const isCat = i === HENS;
      if (night) return this.home(m, dt, isCat ? CAT_DOOR : ROOST, resolve);
      if (m.hidden) {
        // out of the door in the morning, and back to the yard on foot
        m.hidden = false;
        m.mood = "back";
      }
      if (!m.fresh) this.startle(m, i, threats, isCat);
      const plan = isCat ? this.catPlan(m, clock, sun) : henAt(i, clock);
      if (m.fresh) {
        Object.assign(m, plan, { mood: "calm", ox: 0, oz: 0, fresh: false });
        return;
      }
      if (m.mood === "flee") this.flee(m, dt, resolve);
      else if (m.mood === "wary") {
        m.t -= dt;
        m.act = "idle";
        m.at += dt;
        if (m.t <= 0) m.mood = "back";
      } else if (m.mood === "back") {
        const d = Math.hypot(plan.x - m.x, plan.z - m.z);
        if (d < 0.3) {
          m.mood = "calm";
          m.ox = m.x - plan.x;
          m.oz = m.z - plan.z;
        } else this.walkTo(m, plan, isCat ? CAT_PACE : 0.95, dt, resolve);
      }
      if (m.mood === "calm") {
        // the last few centimetres back into the shared pattern are eased, never jumped
        const o = Math.hypot(m.ox, m.oz), k = o > 1e-4 ? Math.max(0, 1 - (0.25 * dt) / o) : 0;
        m.ox *= k;
        m.oz *= k;
        m.x = plan.x + m.ox;
        m.z = plan.z + m.oz;
        m.yaw = turn(m.yaw, plan.yaw, dt * 4);
        m.act = plan.act;
        m.at = plan.at;
      }
    });
  }

  private startle(m: Mind, i: number, threats: readonly Threat[], isCat: boolean) {
    for (const p of threats) {
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz) || 1e-6;
      const runs = p.speed >= STARTLE_SPEED;
      // a runner is noticed from further off the faster they come; somebody strolling only has to be stepped around
      const reach = runs ? (isCat ? 2.4 : 2.2 + 0.42 * Math.min(p.speed, 8)) : isCat ? 0 : 0.8;
      if (d > reach || (m.mood === "flee" && m.t > 0.25)) continue;
      const a = Math.atan2(dx, dz) + (chance(i, 11, 1) - 0.5) * 1.3;
      m.dx = Math.sin(a);
      m.dz = Math.cos(a);
      m.pace = runs ? 3.1 + chance(i, 12, 1) * 0.6 : 1.1;
      m.t = runs ? 0.9 + chance(i, 13, 1) * 0.5 : 0.45;
      m.mood = "flee";
      return;
    }
  }

  private flee(m: Mind, dt: number, resolve: Resolve) {
    m.t -= dt;
    const cx = m.x - YARD.x, cz = m.z - YARD.z, c = Math.hypot(cx, cz);
    if (c > YARD.flee && cx * m.dx + cz * m.dz > 0) {
      // at the edge of the yard they turn along it instead of leaving
      const side = Math.sign(cx * m.dz - cz * m.dx) || 1;
      m.dx = (-cz / c) * side;
      m.dz = (cx / c) * side;
    }
    this.step(m, { x: m.x + m.dx, z: m.z + m.dz }, m.pace, dt, resolve, 14);
    if (m.t <= 0) {
      m.mood = "wary";
      m.t = 1.2 + (m.pace % 1) * 1.6;
      m.at = 0;
    }
  }

  /**
   * Walks to a place, going round whatever stands in the way: along it one way, and further the other way if that fails.
   * `resolve` keeps a person's width clear; a bird still shut in after that squeezes through a gap no person could.
   */
  private walkTo(m: Mind, to: Pt, pace: number, dt: number, resolve: Resolve) {
    if (dt <= 0) return;
    const { x, z } = m, was = Math.hypot(to.x - x, to.z - z);
    if (m.round > 0) {
      m.round -= dt;
      const a = Math.atan2(to.x - x, to.z - z) + m.side * 1.75;
      this.step(m, { x: x + Math.sin(a), z: z + Math.cos(a) }, pace, dt, resolve);
      return;
    }
    if (m.stuck >= 4) {
      m.stuck = Math.max(3, m.stuck - dt * 0.4);
      if (m.stuck === 3) m.stuck = 0;
      this.step(m, to, pace, dt, (x, z) => ({ x, z }));
      return;
    }
    this.step(m, to, pace, dt, resolve);
    if (was - Math.hypot(to.x - m.x, to.z - m.z) > pace * dt * 0.3) return void (m.stuck = Math.max(0, m.stuck - dt * 0.2));
    m.stuck += 1;
    m.side = -m.side;
    m.round = Math.min(4, 0.6 + m.stuck * 0.5);
  }

  private step(m: Mind, to: Pt, pace: number, dt: number, resolve: Resolve, spin = 7) {
    const dx = to.x - m.x, dz = to.z - m.z, d = Math.hypot(dx, dz) || 1e-6, go = Math.min(d, pace * dt);
    const s = resolve(m.x + (dx / d) * go, m.z + (dz / d) * go);
    const act: Act = pace > 1.6 ? "run" : "walk";
    m.at = m.act === act ? m.at + go : 0;
    m.act = act;
    m.x = s.x;
    m.z = s.z;
    m.yaw = turn(m.yaw, Math.atan2(dx, dz), dt * spin);
  }

  private home(m: Mind, dt: number, door: Pt, resolve: Resolve) {
    if (m.hidden) return;
    if (m.fresh || Math.hypot(door.x - m.x, door.z - m.z) < 0.7) {
      Object.assign(m, door, { hidden: true, fresh: false });
      return;
    }
    m.mood = "back";
    this.walkTo(m, door, 0.95, dt, resolve);
  }

  private catPlan(m: Mind, clock: number, sun: { x: number; y: number; z: number }): Pt & { yaw: number; act: Act; at: number } {
    const k = Math.floor(clock / CAT_SLOT), u = clock - k * CAT_SLOT, to = catSpot(k, sun);
    const d = Math.hypot(to.x - m.x, to.z - m.z);
    if (!m.fresh && m.mood === "calm" && d > 0.3) m.mood = "back";
    // settled: it looks about, washes, then tucks its paws under until the next spot calls
    const act: Act = u < 20 ? "sit" : u < 48 ? "groom" : "loaf";
    return { x: to.x, z: to.z, yaw: m.fresh ? chance(k, 3, 9) * Math.PI * 2 : m.yaw, act, at: u };
  }
}
