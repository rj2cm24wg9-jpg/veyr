/**
 * WATER-01: the shoal in the pool below the ford. Where the other shoals (engine/shoals.ts) go off up the stream in one
 * body, this one lives beside people: it bursts apart round whoever comes through, each fish its own way, and closes
 * again behind them. To somebody who stands still it comes back, gathers at their feet and rises there.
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

  private place(u: number, v: number) {
    const { x, z, tx, tz } = this.o;
    return { x: x + tx * u - tz * v, z: z + tz * u + tx * v };
  }

  private inside(p: { u: number; v: number }) {
    p.u = Math.max(POOL.from, Math.min(POOL.to, p.u));
    p.v = Math.max(this.side[0], Math.min(this.side[1], p.v));
    return p;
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
