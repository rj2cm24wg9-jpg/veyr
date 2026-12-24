/**
 * WATER-01: shoals of dace in the pools of Hearthfen's creek and river.
 *
 * A shoal hangs in the deepest water of its stretch, nose to the stream, weaving about its place by the clock on the
 * wall, so two players on one bank look down on the same fish. Whoever comes too near sends it off along the stream in a
 * burst; it closes up again, waits, and drifts home. Now and then one fish of a quiet shoal comes up for a fly and
 * leaves a ring. That ring is the only mark they make on the water.
 *
 * Reckoning only: they are drawn with the trout (engine/riverlife.ts), at no draw call of their own. Nothing is saved or
 * sent. `Shoal.fish` says where each one is, for whatever may one day want to catch it.
 */
import { downstream, type Station } from "./river.ts";

/** Fish in a shoal, and how many of them a phone draws. Only those are ever seen to rise. */
export const DACE = 14;
export const DACE_LOW = 9;
/** Shoals drawn at once at most. */
export const SHOALS = 3;
/** How near somebody comes to a shoal before it goes; how fast; how far from home it will be driven. */
export const BOLT = { shy: 3.9, speed: 6.2, reach: 7 };
/** Metres under the face the uppermost swim. */
export const UNDER = 0.2;
/** Seconds a fish takes to come up and go down again, and when in that it breaks the face. */
const RISE = { time: 1.5, at: 0.7 };

export type Pool = { /** metres down the course */ along: number; /** metres off its middle */ across: number; x: number; z: number; deep: number; seed: number; line: readonly Station[] };
export type Fish = { x: number; y: number; z: number; yaw: number };

export const hash = (n: number) => {
  const s = Math.sin(n * 57.3 + 19.1) * 35193.713;
  return s - Math.floor(s);
};

/** The deepest, stillest water in every `gap` metres of a course, `outs` metres off its middle, where `free` allows. */
export function pools(line: readonly Station[], outs: readonly number[], gap: number, seed: number, heightAt: (x: number, z: number) => number, free: (x: number, z: number) => boolean): Pool[] {
  const out: Pool[] = [];
  const length = line[line.length - 1].along;
  for (let from = 4, n = 0; from + gap < length; from += gap, n++) {
    let best: Pool | undefined, most = -Infinity;
    // not up against the next stretch, or two shoals would be one
    for (let along = from; along < from + gap * 0.7; along += 1) for (const across of outs) {
      const s = downstream(line, along);
      const x = s.x - s.tz * across, z = s.z + s.tx * across;
      if (!free(x, z)) continue;
      let deep = Infinity;
      for (const o of [-1.1, 0, 1.1]) deep = Math.min(deep, s.y - heightAt(x - s.tz * o, z + s.tx * o));
      const fall = Math.abs(downstream(line, along - 2).y - downstream(line, along + 2).y) / 4;
      const worth = deep - fall * 5 + hash(seed + n * 7 + across) * 0.1;
      if (deep > 0.75 && fall < 0.12 && worth > most) { most = worth; best = { along, across, x, z, deep, seed: seed + n, line }; }
    }
    if (best) out.push(best);
  }
  return out;
}

/** Where a fish hangs in its shoal, metres along and across: a loose lens of them, longer than it is wide. */
export function lens(clock: number, i: number, q: number) {
  const turn = i * 2.39996, out = Math.sqrt((i + 0.5) / DACE);
  return {
    a: Math.cos(turn) * out * 1.15 + Math.sin(clock * (0.4 + hash(i + q) * 0.3) + i * 1.9) * 0.13,
    b: Math.sin(turn) * out * 0.62 + Math.sin(clock * (0.5 + hash(i * 3 + q) * 0.35) + i * 2.7) * 0.09,
  };
}

/** Which fish is on its way up, how far (0..1), and how many times one has broken the face: the same for everybody. */
export function surfacing(clock: number, every: number, q: number) {
  const t = clock + hash(q + 2) * every, n = Math.floor(t / every), u = t - n * every;
  const k = u >= RISE.time ? 0 : u < RISE.at ? u / RISE.at : 1 - (u - RISE.at) / (RISE.time - RISE.at);
  return { n, up: u >= RISE.at ? n : n - 1, lift: k * k * (3 - 2 * k), riser: Math.floor(hash(q + (n % 997) * 1.7) * DACE_LOW) };
}

export class Shoal {
  readonly fish: Fish[] = Array.from({ length: DACE }, () => ({ x: 0, y: 0, z: 0, yaw: 0 }));
  /** 0 at ease, 1 in full flight */
  haste = 0;
  /** the middle of it */
  readonly at = { x: 0, z: 0 };
  readonly pool: Pool;
  private off = 0;
  private run = 0;
  private calm = 0;
  private rises = NaN;

  constructor(pool: Pool) {
    this.pool = pool;
    this.at.x = pool.x;
    this.at.z = pool.z;
  }

  /** Moves it on, and tells `ring` where a fish has broken the face. */
  update(clock: number, dt: number, bodies: readonly { x: number; z: number }[], ring: (x: number, z: number) => void) {
    const p = this.pool, q = p.seed * 1.37;
    this.calm = Math.max(0, this.calm - dt);
    let near = BOLT.shy, way = 0, home = true;
    const here = downstream(p.line, p.along + this.off);
    for (const b of bodies) {
      const dx = this.at.x - b.x, dz = this.at.z - b.z, d = Math.hypot(dx, dz);
      if (d < near) { near = d; way = dx * here.tx + dz * here.tz >= 0 ? 1 : -1; }
      if (Math.hypot(p.x - b.x, p.z - b.z) < BOLT.shy + 1) home = false;
    }
    if (way && this.calm < 3) {
      // driven to the end of its water it doubles back past them
      if (Math.abs(this.off + way * 2) > BOLT.reach) way = -way;
      this.run = way * BOLT.speed;
      this.calm = 5;
    }
    this.off = Math.max(-BOLT.reach, Math.min(BOLT.reach, this.off + this.run * dt));
    this.run *= Math.exp(-dt * 1.9);
    // (eased: they burst apart, but not between one frame and the next)
    this.haste += (Math.min(1, Math.abs(this.run) / 2.2) - this.haste) * (1 - Math.exp(-dt * 5));
    if (this.haste < 0.03 && this.calm <= 0 && home) this.off -= Math.sign(this.off) * Math.min(Math.abs(this.off), dt * 0.5);

    // which fish is up, if any: the same for everybody
    const { up, lift, riser } = surfacing(clock, 6 + hash(q + 1) * 7, q);
    const quiet = this.haste < 0.03 && this.calm <= 0;

    const drift = Math.sin(clock * 0.11 + q) * 1.3, sway = Math.sin(clock * 0.17 + q * 2) * 0.35;
    const loose = 1 + this.haste * 0.9;
    let cx = 0, cz = 0;
    this.fish.forEach((f, i) => {
      const { a, b } = lens(clock, i, q);
      const s = downstream(p.line, p.along + this.off + drift + a * loose);
      const across = p.across + sway + b * loose;
      f.x = s.x - s.tz * across;
      f.z = s.z + s.tx * across;
      f.y = s.y - UNDER - hash(i * 5 + q) * 0.16;
      if (quiet && i === riser) f.y += (s.y - 0.03 - f.y) * lift;
      // nose to the stream at ease, and the way it is going when it is going
      const go = this.haste > 0.12 && this.run > 0 ? 1 : -1;
      f.yaw = Math.atan2(s.tx * go, s.tz * go) + Math.sin(clock * 0.7 + i * 2.1) * 0.16 + (hash(i + 40) - 0.5) * this.haste * 0.7;
      cx += f.x;
      cz += f.z;
    });
    this.at.x = cx / DACE;
    this.at.z = cz / DACE;
    if (up !== this.rises) {
      // (a shoal only now come into sight has nothing to catch up on)
      if (quiet && up === this.rises + 1) ring(this.fish[riser].x, this.fish[riser].z);
      this.rises = up;
    }
  }
}
