/**
 * FORD-01: a crossing. Whoever wades leaves rings that spread into a wake, foam behind them and spray at a run; comes
 * out dripping, and prints it on planks and flagstones until it dries. A hard floor that is wet, from the sky or from
 * those feet, is slippery: whoever stops or turns short at a sprint goes on a little way before they have their feet again.
 *
 * Made on each screen from bodies already drawn there: nothing is sent or saved. A slide moves only this screen's own
 * player, by the push a blow would give; others see it as they see all movement, and work out its marks for themselves.
 *
 * Pure: no scene, no clock.
 */
import { CLOD, GRAVITY, MUDDY, PUFF, TINT, type Bit } from "./spray.ts";
import { HEAVY, type Underfoot, type Walker } from "./tracks.ts";

/** Numbers the shader knows these by, after the prints' own (engine/tracks.ts). */
export const RING = 13;
export const FOAM = 14;
export const DAMP = 15;
export const SLICK = 16;
/** Most of each kept at once. */
export const WAKES = 72;
export const DAMPS = 56;
export const DROPS = 72;

export type Mark = { mark: number; x: number; z: number; yaw: number; wide: number; long: number; lasts: number; seed: number; /** a ring a moving body leaves: only its flanks show, and a run of them makes the V of a wake */ flank?: boolean; /** not to be laid where the water ends */ afloat?: boolean };

/** Deeper than this is wading; any less is a puddle. */
export const WADES = 0.06;
/** Seconds that feet stay wet enough to print, and to slip. */
const DRIPS = 10;
const TREACHEROUS = 7;
/** Faster than any walk: only a sprint or a roll is carried on. */
const HASTE = 4.5;
/** Seconds after a slide before the next. */
const WARY = 1.2;
const LEAP = 2.5;
/** Another player seen to stop may only have been held up on the way here: a moment later they are still there, or well on. */
const SURE = 0.45;
const RUNS_ON = 1.5;

type State = { x: number; z: number; at: number; gone: number; left: boolean; /** when it was last in water */ soaked: number; in: boolean; idle: number; down: boolean; /** how it has been going of late */ cx: number; cz: number; /** where it was last at full tilt */ fx: number; fz: number; wary: number; slip: number; /** another player who may have slipped: from where, which way, and when */ maybe?: { x: number; z: number; ux: number; uz: number; c: number; at: number } };
type Who = { cid?: string; vx?: number; dodgeX?: number; kx?: number; kz?: number; alive?: boolean; dead?: boolean };

export class Wading {
  private states = new WeakMap<object, State>();
  private dice = 0;
  private roll = () => {
    const s = Math.sin(++this.dice * 91.345) * 47453.5453;
    return s - Math.floor(s);
  };
  /** Thrown up in the last step, from the water's face or the floor. */
  readonly bits: Bit[] = [];

  /** `wet` is how soaked the ground is (engine/spray.ts). Bodies come with how deep they stand; whoever is sliding is told so. */
  step(bodies: readonly Walker[], now: number, wet: number, under: (x: number, z: number) => Underfoot, ground: (x: number, z: number) => number): Mark[] {
    const out: Mark[] = [];
    this.bits.length = 0;
    for (const b of bodies) {
      if (!b.who || !b.foot || b.foot === "none") continue;
      const m = b.who as Who;
      const wading = (b.wade ?? 0) > WADES;
      const s = this.states.get(b.who);
      if (!s || now - s.at > 1 || now < s.at || Math.hypot(b.x - s.x, b.z - s.z) > LEAP) {
        this.states.set(b.who, { x: b.x, z: b.z, at: now, gone: 0, left: false, soaked: wading ? now : -Infinity, in: wading, idle: 0, down: m.alive === false, cx: 0, cz: 0, fx: b.x, fz: b.z, wary: 0, slip: 0 });
        continue;
      }
      const dt = now - s.at;
      if (dt <= 0) continue;
      const dx = b.x - s.x;
      const dz = b.z - s.z;
      const d = Math.hypot(dx, dz);
      const v = d / dt;
      const big = Math.min(1.8, Math.max(0.6, b.r / 0.5));
      s.at = now;
      s.x = b.x;
      s.z = b.z;
      s.gone += d;
      const down = m.alive === false;
      if (wading) {
        s.soaked = now;
        s.cx = s.cz = 0;
        if (b.far) { s.in = true; continue; }
        const yaw = Math.atan2(dx, dz);
        if ((!s.in && v > 1.2) || (down && !s.down)) this.plunge(b, yaw, v, big, out);
        s.in = true;
        s.down = down;
        s.idle += dt;
        if (s.gone >= 0.42 && v > 0.4) {
          s.gone = 0;
          s.idle = 0;
          s.left = !s.left;
          const side = (s.left ? 1 : -1) * 0.12 * big;
          const reach = Math.min(1.7, (0.5 + v * 0.17) * big);
          out.push({ mark: RING, x: b.x, z: b.z, yaw, wide: reach, long: reach, lasts: 1.2 + v * 0.14, seed: this.roll(), flank: true });
          if (b.eye) this.bow(b, yaw, v, reach, out);
          out.push({ mark: FOAM, x: b.x - Math.sin(yaw) * 0.25, z: b.z - Math.cos(yaw) * 0.25, yaw, wide: 0.42 * big, long: 0.5 * big, lasts: 1.2 + 0.7 * this.roll(), seed: this.roll() });
          if (v > 2.2) this.kick(b.x + Math.cos(yaw) * side, b.z - Math.sin(yaw) * side, yaw, v, big);
        } else if (s.idle > 1.5) {
          // standing, the water still laps at it
          s.idle = 0;
          out.push({ mark: RING, x: b.x, z: b.z, yaw: 0, wide: 0.62 * big, long: 0.62 * big, lasts: 1.7, seed: this.roll() });
        }
        continue;
      }
      s.in = false;
      s.down = down;
      const soft = under(b.x, b.z);
      const hard = soft === "stone" || soft === "wood";
      const since = now - s.soaked;
      const aloft = Math.abs(b.y - ground(b.x, b.z)) > 0.2;
      if (since < DRIPS && !b.far && !aloft && s.gone >= 0.62 * big) {
        s.gone = 0;
        s.left = !s.left;
        const yaw = Math.atan2(dx, dz);
        const side = (s.left ? 1 : -1) * 0.13 * big;
        const x = b.x + Math.cos(yaw) * side;
        const z = b.z - Math.sin(yaw) * side;
        if (hard && wet < MUDDY) out.push({ mark: DAMP, x, z, yaw, wide: 0.115 * big, long: 0.21 * big, lasts: 3 + 13 * (1 - since / DRIPS), seed: this.roll() });
        if (since < 3) this.drip(x, z, big);
      } else if (hard && wet >= MUDDY && !b.far && !aloft && s.gone >= 0.62 * big) {
        // the rain stands on it: each step breaks the film, and says the floor is treacherous before it proves so
        s.gone = 0;
        s.left = !s.left;
        const yaw = Math.atan2(dx, dz);
        const side = (s.left ? 1 : -1) * 0.13 * big;
        const x = b.x + Math.cos(yaw) * side;
        const z = b.z - Math.sin(yaw) * side;
        // your own foot comes down below your sight: show where it is about to
        const on = b.eye ? 0.9 + v * 0.2 : 0;
        const rx = x + Math.sin(yaw) * on;
        const rz = z + Math.cos(yaw) * on;
        if (!on || Math.abs(ground(rx, rz) - b.y) < 0.3) {
          out.push({ mark: RING, x: rx, z: rz, yaw: 0, wide: 0.3 * big, long: 0.3 * big, lasts: 0.55, seed: this.roll() });
          if (v > HASTE) this.drip(rx, rz, big);
        }
      }
      this.slip(b, m, s, { dt, vx: dx / dt, vz: dz / dt }, hard && !aloft && !down && (wet >= MUDDY || since < TREACHEROUS), now, ground, out);
      if (s.slip > now) b.slip = true;
    }
    return out;
  }

  private slip(b: Walker, m: Who, s: State, v: { dt: number; vx: number; vz: number }, slick: boolean, now: number, ground: (x: number, z: number) => number, out: Mark[]) {
    const mine = typeof m.vx === "number" && typeof m.dodgeX === "number";
    if ((!mine && !m.cid) || b.foot !== "boot" || b.r >= HEAVY || m.dead) return;
    const c = Math.hypot(s.cx, s.cz);
    const ux = c ? s.cx / c : 0;
    const uz = c ? s.cz / c : 0;
    const on = v.vx * ux + v.vz * uz;
    if (on >= c * 0.85) { s.fx = b.x; s.fz = b.z; }
    if (s.maybe) {
      const p = s.maybe;
      const gone = (b.x - p.x) * p.ux + (b.z - p.z) * p.uz;
      if (gone > RUNS_ON) s.maybe = undefined;
      else if (now - p.at >= SURE) {
        s.maybe = undefined;
        s.wary = now + WARY;
        this.smear(p.x, p.z, p.ux, p.uz, Math.max(0.7, gone), p.c, out);
      }
    } else if (slick && c > HASTE && on < c * 0.4 && now >= s.wary) {
      if (mine) s.wary = now + WARY;
      // nobody is carried over an edge or into a wall of rock
      const level = [0.35, 0.7, 1].every((k) => Math.abs(ground(b.x + ux * k, b.z + uz * k) - b.y) < 0.3);
      if (level) {
        s.slip = now + 0.55;
        if (!mine) s.maybe = { x: s.fx, z: s.fz, ux, uz, c, at: now };
        else {
          m.kx = (m.kx ?? 0) + ux * Math.min(5.4, c * 0.85);
          m.kz = (m.kz ?? 0) + uz * Math.min(5.4, c * 0.85);
          this.smear(s.fx, s.fz, ux, uz, (b.x - s.fx) * ux + (b.z - s.fz) * uz + 0.6, c, out);
          if (b.eye && [1.5, 2.2, 2.9].every((k) => Math.abs(ground(b.x + ux * k, b.z + uz * k) - b.y) < 0.3)) this.sheet(b, ux, uz, c, out);
        }
      }
    }
    // another is seen with the slide already in their stride, which makes a stop look gentle: remember their pace longer
    const k = Math.min(1, v.dt * (mine ? 9 : 3.5));
    s.cx += (v.vx - s.cx) * k;
    s.cz += (v.vz - s.cz) * k;
  }

  /** From where the feet went, `far` on to where they hold. */
  private smear(x: number, z: number, ux: number, uz: number, far: number, c: number, out: Mark[]) {
    const long = Math.max(0.35, Math.min(0.8, far / 2));
    out.push({ mark: SLICK, x: x + ux * (far - long), z: z + uz * (far - long), yaw: Math.atan2(ux, uz), wide: 0.26, long, lasts: 9, seed: this.roll() });
    this.kick(x + ux * far * 0.6, z + uz * far * 0.6, Math.atan2(ux, uz), c, 0.9);
  }

  /** Out of your own eyes the ground nearer than two metres is below the view, and the wake with it: what the shins push ahead is not. */
  private bow(b: Walker, yaw: number, v: number, reach: number, out: Mark[]) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const on = 0.8 + v * 0.18;
    const arm = (this.roll() < 0.5 ? -1 : 1) * (0.75 + 0.3 * this.roll());
    out.push({ mark: RING, x: b.x + fx * on, z: b.z + fz * on, yaw, wide: reach * 1.15, long: reach * 1.3, lasts: 0.7 + v * 0.05, seed: this.roll(), flank: true, afloat: true });
    // it parts round you: foam to either hand, between the wake's two edges and open water
    out.push({ mark: FOAM, x: b.x + fx * (on + 0.5) + fz * arm, z: b.z + fz * (on + 0.5) - fx * arm, yaw, wide: 0.42, long: 0.6, lasts: 0.9, seed: this.roll(), afloat: true });
    if (v > 2.2) for (let i = 0; i < 4; i++) {
      const side = (i % 2 ? 1 : -1) * (0.5 + 0.9 * this.roll());
      this.drop(b.x + fx * 1.2 + fz * side * 0.4, b.z + fz * 1.2 - fx * side * 0.4, fx * v * 1.1 + fz * side, 1.8 + 1.3 * this.roll(), fz * v * 1.1 - fx * side, 0.035);
    }
  }

  /** The same for a slide: the film the feet drive before them. */
  private sheet(b: Walker, ux: number, uz: number, c: number, out: Mark[]) {
    out.push({ mark: SLICK, x: b.x + ux * 2, z: b.z + uz * 2, yaw: Math.atan2(ux, uz), wide: 0.3, long: 0.9, lasts: 2.5, seed: this.roll() });
    for (let i = 0; i < 8; i++) {
      const side = (i % 2 ? 1 : -1) * (0.3 + 1.2 * this.roll());
      this.drop(b.x + ux * 1.1 + uz * side * 0.3, b.z + uz * 1.1 - ux * side * 0.3, ux * c * 0.6 + uz * side, 1.2 + 1.2 * this.roll(), uz * c * 0.6 - ux * side, 0.035);
    }
  }

  /** A leg comes through the water: a sheet thrown forward, and drops off it. */
  private kick(x: number, z: number, yaw: number, v: number, big: number) {
    const hard = Math.min(1, v / 5);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    if (v > 3) this.puff(x, z, fx * v * 0.45, 0.7, fz * v * 0.45, 0.17 * big);
    const n = Math.round(2 + 4 * hard);
    for (let i = 0; i < n; i++) {
      const side = (i % 2 ? 1 : -1) * (0.4 + 1.1 * this.roll());
      const on = v * (0.25 + 0.4 * this.roll());
      this.drop(x, z, fx * on + fz * side, 1.3 + 1.6 * hard * this.roll(), fz * on - fx * side, 0.05 * big);
    }
  }

  /** In at a run, or down for good: a crown, and one great ring. */
  private plunge(b: Walker, yaw: number, v: number, big: number, out: Mark[]) {
    const hard = Math.min(1, 0.4 + v / 7);
    const reach = Math.min(2.1, (1 + hard * 0.5) * big);
    out.push({ mark: RING, x: b.x, z: b.z, yaw: 0, wide: reach, long: reach, lasts: 1.7, seed: this.roll() });
    out.push({ mark: FOAM, x: b.x, z: b.z, yaw, wide: 0.75 * big, long: 0.75 * big, lasts: 1.9, seed: this.roll() });
    const n = Math.round(6 + 6 * hard);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.7 * this.roll()) / n) * 6.283;
      const w = 0.7 + 1.1 * this.roll();
      this.drop(b.x + Math.sin(a) * 0.25 * big, b.z + Math.cos(a) * 0.25 * big, Math.sin(a) * w + Math.sin(yaw) * v * 0.2, 1.9 + 1.7 * hard * this.roll(), Math.cos(a) * w + Math.cos(yaw) * v * 0.2, 0.062 * big);
    }
    for (let i = 0; i < 4; i++) { const a = yaw + i * 1.571; this.puff(b.x + Math.sin(a) * 0.2, b.z + Math.cos(a) * 0.2, Math.sin(a) * 0.9, 0.8, Math.cos(a) * 0.9, 0.2 * big); }
  }

  private drip(x: number, z: number, big: number) {
    for (let i = 0; i < 2; i++) this.drop(x, z, this.roll() - 0.5, 0.6 + 0.5 * this.roll(), this.roll() - 0.5, 0.032 * big);
  }

  private drop(x: number, z: number, vx: number, vy: number, vz: number, size: number) {
    this.bits.push({ mark: CLOD, tint: TINT.water, x, y: 0.05, z, vx, vy, vz, size: size * (0.7 + 0.7 * this.roll()), grow: 0, lasts: (2 * vy) / GRAVITY + 0.03, seed: this.roll() });
  }

  private puff(x: number, z: number, vx: number, vy: number, vz: number, size: number) {
    this.bits.push({ mark: PUFF, tint: TINT.water, x, y: size * 0.6, z, vx, vy, vz, size, grow: size * 1.2, lasts: 0.34 + 0.12 * this.roll(), seed: this.roll() });
  }
}
