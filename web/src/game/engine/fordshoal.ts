/**
 * WATER-01: what lives in the pool below the ford: a shoal, the frogs along its edge, and the dragonflies that skim it.
 *
 * Where the other shoals (engine/shoals.ts) go off up the stream in one body, this one lives beside people: it bursts
 * apart round whoever comes through, each fish its own way, and closes again behind them. To somebody who stands still
 * it comes back, gathers at their feet and rises there.
 *
 * Left alone it keeps to the clock, the same for everyone; what it does about people is worked out on each screen from
 * the bodies there. Nothing is saved or sent.
 */
import type { Ford } from "./ford.ts";
import { downstream, type Station } from "./river.ts";
import { DACE, DACE_LOW, type Fish, hash, lens, type Pool, type Shoal, surfacing, UNDER } from "./shoals.ts";

/** How near somebody moving may come, how near somebody who has stood still, and how long they must have stood. */
export const WARY = { moving: 3.1, still: 0.55, over: 4 };
/** Metres below the stones: the nearest the fish come to them, the middle of the pool, the furthest they go. */
export const POOL = { from: 1.1, mid: 3, to: 7.5 };
/** Least water they swim in. */
const SHOAL_WATER = 0.55;
/** Seconds between rises when they are gathered; half as many when they are not. */
const BEAT = 3.4;
const SEED = 2099;

type Seen = { x: number; z: number; still: number };

export class FordShoal implements Pick<Shoal, "fish" | "haste" | "at" | "pool" | "update"> {
  readonly fish: Fish[] = Array.from({ length: DACE }, () => ({ x: 0, y: 0, z: 0, yaw: 0 }));
  haste = 0;
  readonly at = { x: 0, z: 0 };
  readonly pool: Pool;
  /** 0 when they keep their own place, 1 when they are about somebody's feet */
  gathered = 0;
  private o: Station;
  /** how far the water they can use reaches either side of the middle */
  private side: [number, number] = [0, 0];
  /** each fish off its place in the shoal, in metres down and across the stream, and how fast it goes */
  private own = Array.from({ length: DACE }, () => ({ u: 0, v: 0, vu: 0, vv: 0, turned: false }));
  private lure = { u: 0, v: 0 };
  private seen = new WeakMap<object, Seen>();
  private rises = NaN;
  private calm = true;

  constructor(ford: Ford, line: readonly Station[], along: number, heightAt: (x: number, z: number) => number) {
    this.o = downstream(line, along);
    for (const k of [0, 1]) {
      const s = k ? 1 : -1;
      let v = 0;
      const wet = (off: number) => { for (let u = POOL.from; u <= POOL.to; u += 0.8) { const p = this.place(u, off * s); if (downstream(line, along + u).y - heightAt(p.x, p.z) < SHOAL_WATER) return false; } return true; };
      while (v < 3 && wet(v + 0.1)) v += 0.1;
      this.side[k] = v * s;
    }
    const mid = this.place(POOL.mid, 0);
    this.pool = { along: along + POOL.mid, across: 0, ...mid, deep: ford.face - heightAt(mid.x, mid.z), seed: SEED, line };
    Object.assign(this.at, mid);
  }

  place(u: number, v: number) {
    const { x, z, tx, tz } = this.o;
    return { x: x + tx * u - tz * v, z: z + tz * u + tx * v };
  }

  private inside(p: { u: number; v: number }) {
    p.u = Math.max(POOL.from, Math.min(POOL.to, p.u));
    p.v = Math.max(this.side[0], Math.min(this.side[1], p.v));
    return p;
  }

  /** Seconds somebody has stood still. */
  stillness(b: object) {
    return this.seen.get(b)?.still ?? 0;
  }

  /** A long frame is gone through in short steps, so that on a slow phone they are as quick off the mark as anywhere. */
  update(clock: number, dt: number, bodies: readonly { x: number; z: number }[], ring: (x: number, z: number, cue?: "dart") => void) {
    const steps = Math.max(1, Math.min(12, Math.ceil(dt / 0.05)));
    for (let k = steps - 1; k >= 0; k--) this.step(clock - (k * dt) / steps, Math.min(0.1, dt / steps), bodies, ring);
  }

  private step(clock: number, dt: number, bodies: readonly { x: number; z: number }[], ring: (x: number, z: number, cue?: "dart") => void) {
    const { x: ox, z: oz, tx, tz } = this.o;
    // who is about, how near each may come, and who has stood longest by the water
    const about: { u: number; v: number; r: number }[] = [];
    let host: { u: number; v: number } | undefined, most = WARY.over;
    for (const b of bodies) {
      const dx = b.x - ox, dz = b.z - oz, u = dx * tx + dz * tz, v = dz * tx - dx * tz;
      let was = this.seen.get(b);
      if (!was) this.seen.set(b, (was = { x: b.x, z: b.z, still: 0 }));
      if (Math.hypot(b.x - was.x, b.z - was.z) > 0.12) Object.assign(was, { x: b.x, z: b.z, still: 0 });
      else was.still += dt;
      const ease = Math.min(1, Math.max(0, (was.still - 0.6) / (WARY.over - 0.6)));
      about.push({ u, v, r: WARY.moving + (WARY.still - WARY.moving) * ease });
      const by = this.inside({ u, v });
      if (was.still >= most && Math.hypot(by.u - u, by.v - v) < 2) { most = was.still; host = by; }
    }

    const q = SEED * 1.37, drift = Math.sin(clock * 0.11 + q) * 0.7, sway = Math.sin(clock * 0.17 + q * 2) * 0.4;
    // the whole shoal eases over to whoever it has got used to, and home when they go
    const want = host ? { u: Math.max(POOL.from + 0.5, host.u) - POOL.mid - drift, v: host.v * 0.85 - sway } : { u: 0, v: 0 };
    const lu = want.u - this.lure.u, lv = want.v - this.lure.v, far = Math.hypot(lu, lv), go = Math.min(1, (dt * 0.7) / (far || 1));
    this.lure.u += lu * go;
    this.lure.v += lv * go;
    this.gathered = host && far < 0.6 ? 1 : 0;

    const { n, up, lift, riser } = surfacing(clock, BEAT, q);
    const rising = this.gathered > 0 || n % 2 === 0;
    let rush = 0, cx = 0, cz = 0, first = -1;
    this.fish.forEach((f, i) => {
      const own = this.own[i], l = lens(clock, i, q);
      const home = { u: POOL.mid + drift + this.lure.u + l.a, v: sway + this.lure.v + l.b };
      let fear = 0;
      for (const b of about) {
        const du = home.u + own.u - b.u, dv = home.v + own.v - b.v, d = Math.hypot(du, dv);
        if (d >= b.r) continue;
        const k = 1 - d / b.r;
        fear = Math.max(fear, k);
        // away, and a little round, so that they part instead of all going one way
        const round = (i % 2 ? 1 : -1) * 0.45, w = (34 * k + 16) * dt / (d || 0.01);
        own.vu += (du - dv * round) * w;
        own.vv += (dv + du * round) * w;
      }
      const fast = Math.hypot(own.vu, own.vv), cap = Math.min(1, 4.6 / (fast || 1));
      own.vu *= cap;
      own.vv *= cap;
      own.u += own.vu * dt;
      own.v += own.vv * dt;
      const p = this.inside({ u: home.u + own.u, v: home.v + own.v });
      own.u = p.u - home.u;
      own.v = p.v - home.v;
      const slow = Math.exp(-dt * 2.4), back = fear ? 1 : Math.exp(-dt * 0.6);
      own.vu *= slow;
      own.vv *= slow;
      own.u *= back;
      own.v *= back;
      const speed = Math.hypot(own.vu, own.vv);
      rush += speed;
      if (first < 0 && fear > 0) first = i;

      const at = this.place(p.u, p.v), s = downstream(this.pool.line, this.pool.along - POOL.mid + p.u);
      f.x = at.x;
      f.z = at.z;
      f.y = s.y - UNDER - hash(i * 5 + q) * 0.16;
      const quiet = speed < 0.25 && fear === 0;
      if (i === riser) {
        if (quiet && rising) f.y += (s.y - 0.03 - f.y) * lift;
        // (one only now come into sight has nothing to catch up on)
        if (up !== this.rises) {
          if (quiet && up === this.rises + 1 && up === n && rising) ring(f.x, f.z);
          this.rises = up;
        }
      }
      // nose to the stream at ease, and the way it is going when it is going; it takes a moment to come about
      const nose = speed > 0.4 ? Math.atan2(tx * own.vu - tz * own.vv, tz * own.vu + tx * own.vv) : Math.atan2(-tx, -tz) + Math.sin(clock * 0.7 + i * 2.1) * 0.16;
      if (speed > 0.4) own.turned = true;
      const by = Math.atan2(Math.sin(nose - f.yaw), Math.cos(nose - f.yaw));
      f.yaw = own.turned ? f.yaw + by * (1 - Math.exp(-dt * (speed > 0.4 ? 14 : 3))) : nose;
      if (own.turned && speed <= 0.4 && Math.abs(by) < 0.02) own.turned = false;
      cx += f.x;
      cz += f.z;
    });
    this.at.x = cx / DACE;
    this.at.z = cz / DACE;
    this.haste += (Math.min(1, rush / DACE / 1.3) - this.haste) * (1 - Math.exp(-dt * 6));
    // one swirl and one sound to a flight
    if (this.calm && this.haste > 0.22 && first >= 0) { this.calm = false; ring(this.fish[first].x, this.fish[first].z, "dart"); }
    else if (this.haste < 0.08) this.calm = true;
  }
}

/** Frogs about the pool. */
export const FROGS = 3;
/** How near somebody moving, or standing still, may come to a frog; and how long it stays down once all is quiet. */
export const FROG = { moving: 3.9, still: 1.1, down: 3.5 };
/** Seconds a leap takes, in or out, and how high it goes. */
const HOP = { time: 0.5, up: 0.45 };
/**
 * Where they sit: metres below the stones (so above them, if less than nothing), and on which bank. In the open to one
 * side of the way: on the stones, or below them behind the trees, nobody who comes to cross would see them.
 */
const SEATS: [number, -1 | 1][] = [[-3.4, -1], [-2.7, 1], [-5, -1]];
/** How far over the water the ground is where they sit: up on the grass, not under the brow of the bank. */
const PERCH = 0.17;
/** The ground is drawn from heights this far apart, and a frog sits on what is drawn. */
const GRID = 2;

type Spot = { x: number; y: number; z: number };

/** The ground as it is drawn, not as it is reckoned. */
export function drawnGround(heightAt: (x: number, z: number) => number, x: number, z: number) {
  const i = Math.floor(x / GRID), j = Math.floor(z / GRID), a = x / GRID - i, b = z / GRID - j;
  const h = (p: number, q: number) => heightAt((i + p) * GRID, (j + q) * GRID);
  return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b;
}

/**
 * A frog at the water's edge. It sits facing the pool, plops in when somebody comes by, and swims down out of sight; when
 * all has been quiet for a while, whoever is there standing still, it comes up and hops out where it sat.
 */
export class Frog {
  /** `sunk` is 1 under the water, `legs` 0 folded to 1 stretched, `size` 0 when there is nothing to see */
  readonly now = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, legs: 0, sunk: 0, size: 1 };
  state: "sits" | "in" | "down" | "out" = "sits";
  readonly seat: Spot;
  /** where it strikes the water, and where it lies hidden */
  private dive: Spot;
  private deep: Spot;
  private t = 0;
  private calm = 0;
  private seed: number;
  private out: number;

  constructor(shoal: FordShoal, n: number, heightAt: (x: number, z: number) => number) {
    const face = (u: number) => downstream(shoal.pool.line, shoal.pool.along - POOL.mid + u).y;
    const [u, side] = SEATS[n], at = (off: number) => shoal.place(u, off * side), ground = (off: number) => drawnGround(heightAt, at(off).x, at(off).z);
    // the edge of the water, and the grass above it
    let edge = 1.5;
    while (edge < 5 && ground(edge) < face(u)) edge += 0.05;
    let v = edge;
    while (v < edge + 1 && ground(v) < face(u) + PERCH) v += 0.05;
    const s = this.seat = { ...at(v), y: ground(v) };
    const d = this.dive = { ...at(edge - 0.75), y: face(u) };
    this.deep = { ...shoal.place(u - 0.7, (edge - 1.7) * side), y: face(u - 0.7) - 0.45 };
    this.out = Math.atan2(d.x - s.x, d.z - s.z);
    this.seed = 31 + n * 7;
    Object.assign(this.now, this.seat, { yaw: this.out });
  }

  /** `still` says how long somebody has stood; `mark` hears of the water broken, going in and coming out. */
  update(clock: number, dt: number, bodies: readonly { x: number; z: number }[], still: (b: object) => number, mark: (x: number, z: number, into: boolean) => void) {
    const f = this.now, s = this.seat, d = this.dive, h = this.deep;
    let scared = false;
    for (const b of bodies) if (Math.hypot(b.x - s.x, b.z - s.z) < (still(b) > WARY.over ? FROG.still : FROG.moving)) scared = true;
    this.calm = scared ? 0 : this.calm + dt;
    this.t += dt;
    if (this.state === "sits") {
      if (scared) { this.state = "in"; this.t = 0; }
      else {
        // it shifts about now and then, the same for everybody
        const n = Math.floor(clock / 5 + this.seed);
        const want = this.out + (hash(this.seed + (n % 991) * 1.3) - 0.5) * 1.7;
        f.yaw += Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)) * (1 - Math.exp(-dt * 5));
        Object.assign(f, s, { pitch: 0, legs: 0, sunk: 0, size: 1 });
      }
    }
    if (this.state === "in") {
      const k = Math.min(1, this.t / HOP.time);
      this.arc(s, d, k);
      f.yaw = this.out;
      if (k === 1) { this.state = "down"; this.t = 0; mark(d.x, d.z, true); }
    } else if (this.state === "down") {
      // two strokes and it is gone
      const k = Math.min(1, this.t / 1.1), e = 1 - (1 - k) ** 2;
      f.x = d.x + (h.x - d.x) * e;
      f.z = d.z + (h.z - d.z) * e;
      f.y = d.y - 0.1 + (h.y - d.y + 0.1) * e;
      f.yaw = Math.atan2(h.x - d.x, h.z - d.z);
      f.pitch = -0.25 * (1 - k);
      f.sunk = 1;
      f.legs = 0.5 + 0.5 * Math.cos(this.t * 11);
      f.size = Math.max(0, Math.min(1, (1.25 - this.t) * 5));
      if (this.t > 1.5 && this.calm > FROG.down) { this.state = "out"; this.t = 0; }
    } else if (this.state === "out") {
      // up to the edge first, then out of the water in one hop
      const swim = 1.3, k = Math.min(1, this.t / swim), hop = Math.min(1, Math.max(0, this.t - swim) / HOP.time);
      if (scared && hop === 0) { this.state = "down"; this.t = 0.5; }
      else if (hop === 0) {
        f.x = h.x + (d.x - h.x) * k;
        f.z = h.z + (d.z - h.z) * k;
        f.y = h.y + (d.y - 0.03 - h.y) * k;
        f.yaw = Math.atan2(d.x - h.x, d.z - h.z);
        f.pitch = 0.15;
        f.sunk = k < 0.85 ? 1 : 0;
        f.legs = 0.5 + 0.5 * Math.cos(this.t * 8);
        f.size = Math.min(1, this.t * 4);
      } else {
        if (f.sunk >= 0 && this.t - dt < swim) mark(d.x, d.z, false);
        this.arc(d, s, hop);
        f.yaw = this.out + Math.PI;
        if (hop === 1) { this.state = "sits"; this.t = 0; }
      }
    }
    return f;
  }

  private arc(a: Spot, b: Spot, k: number) {
    const f = this.now;
    f.x = a.x + (b.x - a.x) * k;
    f.z = a.z + (b.z - a.z) * k;
    f.y = a.y + (b.y - a.y) * k + 4 * k * (1 - k) * HOP.up;
    f.pitch = 0.75 * (1 - 2 * k);
    f.legs = Math.sin(Math.min(1, k * 1.4) * Math.PI) ** 0.5;
    f.sunk = 0;
    f.size = 1;
  }
}

/** Where a dragonfly that skims the pool is: long passes over it in a figure of eight, touching the water at the turns. */
export function skimming(h: { x: number; y: number; z: number; ux: number; uz: number; seed: number }, now: number, out: { x: number; y: number; z: number; yaw: number; dips: number }) {
  const w = 0.62 + hash(h.seed) * 0.16, t = now * w + hash(h.seed + 1) * 40;
  const at = (q: number) => { const a = Math.sin(q) * 1.8, o = Math.sin(q * 2 + h.seed) * 1.15; return [h.x + h.ux * a - h.uz * o, h.z + h.uz * a + h.ux * o]; };
  const [x, z] = at(t), [x1, z1] = at(t + 0.05), beat = (t / Math.PI) * 2, near = Math.abs(beat - Math.round(beat));
  out.x = x;
  out.z = z;
  out.y = h.y + 0.03 + 0.34 * Math.min(1, near * 3.2) ** 1.5 + Math.sin(now * 5 + h.seed) * 0.012;
  out.yaw = Math.atan2(x1 - x, z1 - z);
  out.dips = near < 0.1 ? Math.round(beat) : -1;
  return out;
}
