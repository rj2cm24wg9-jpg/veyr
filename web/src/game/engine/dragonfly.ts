/**
 * WATER-01: a dragonfly of the creek pools. It darts and hovers over its bit of water, then settles on a bulrush head or
 * a dry stone of the ford with its wings held out. Walk in close and it is off along the stream with a rattle, hangs
 * there darting till you have gone by, and comes back to settle.
 *
 * Darting, hovering and settling go by the clock, so every player sees the same; the scatter is worked out on each
 * screen from the bodies seen there. Nothing is saved or sent. It is drawn with the trout (engine/riverlife.ts).
 */
import type { Reed } from "./reeds.ts";

/** How near somebody comes before it is off; seconds it keeps away once they have gone; seconds it then settles for; the fastest it goes. */
export const DART = { shy: 3.2, wary: 1.6, settle: 6, speed: 9 };

export type Perch = { x: number; y: number; z: number; /** a bulrush sways under it */ reed?: Reed };
export type Home = { x: number; y: number; z: number; /** along the stream */ ux: number; uz: number; seed: number };
type Point = { x: number; y: number; z: number };

const hash = (n: number) => {
  const s = Math.sin(n * 71.3 + 11.9) * 31415.9265;
  return s - Math.floor(s);
};

/** Where the head of a reed has swayed to: the same reckoning as the reeds' own shader makes when nobody holds them aside. */
export function reedTip(r: Reed, time: number, blow: number, out: Point): Point {
  const ph = r.x * 0.35 + r.z * 0.3, high = r.tall * 1.08 * 0.95; // the top of the brown, not of the spike over it
  const lean = Math.min(1.25, Math.abs(0.05 + 0.055 * Math.sin(time * 1.1 + ph) + 0.03 * Math.sin(time * 2.9 + ph * 4.1)) * (1 + 3 * blow));
  const way = Math.sign(0.05 + 0.055 * Math.sin(time * 1.1 + ph) + 0.03 * Math.sin(time * 2.9 + ph * 4.1));
  out.x = r.x + 0.8 * way * Math.sin(lean * 0.95) * high;
  out.z = r.z + 0.6 * way * Math.sin(lean * 0.95) * high;
  out.y = r.y + high * Math.cos(lean * 0.855);
  return out;
}

export class Dragonfly {
  readonly now = { x: 0, y: 0, z: 0, yaw: 0, /** nose down */ pitch: 0, /** 1 settled, wings still */ still: 0, /** put up this frame */ off: false, /** metres from where it means to be */ astray: 0, /** 0..1, grown into sight */ grown: 0 };
  readonly home: Home;
  readonly perches: readonly Perch[];
  /** seconds till it dares come back, and then how long it settles */
  private wary = 0;
  private settle = 0;
  private side = 1;
  private last = NaN;
  private tip: Point = { x: 0, y: 0, z: 0 };

  constructor(home: Home, perches: readonly Perch[]) {
    this.home = home;
    this.perches = perches;
  }

  /** `air` is where it would be over its water by the clock; `perched` whether what it settles on can be seen from here. */
  update(clock: number, dt: number, air: Point & { yaw: number }, bodies: readonly { x: number; z: number }[], time: number, blow: number, perched: (p: Perch) => boolean) {
    const f = this.now, h = this.home, fresh = !(Math.abs(clock - this.last) < 2);
    this.last = clock;
    f.off = false;
    if (fresh) this.wary = this.settle = f.grown = 0;
    f.grown = Math.min(1, f.grown + dt * 3);
    const cycle = 15 + hash(h.seed) * 9, t = clock + hash(h.seed + 1) * cycle, n = Math.floor(t / cycle);
    const p = this.perches.length ? this.perches[Math.floor(hash(h.seed + (n % 997) * 1.3) * this.perches.length)] : undefined;
    const rest = p && perched(p) && (this.settle > 0 || t - n * cycle < cycle * 0.45) ? p : undefined;
    let to: Point = air;
    if (rest) {
      to = this.tip;
      if (rest.reed) reedTip(rest.reed, time, blow, this.tip); else Object.assign(this.tip, rest);
      this.tip.y += 0.03;
    }
    let near = Infinity, by: { x: number; z: number } | undefined;
    for (const b of bodies) {
      // somebody by it, or by where it wants to be
      const d = Math.min(Math.hypot(f.x - b.x, f.z - b.z), Math.hypot(to.x - b.x, to.z - b.z));
      if (d < near) { near = d; by = b; }
    }
    if (by && near < DART.shy + (this.wary > 0 ? 0.8 : 0)) {
      if (this.wary <= 0) {
        f.off = !fresh;
        this.side = (f.x - by.x) * h.ux + (f.z - by.z) * h.uz >= 0 ? 1 : -1;
      }
      this.wary = DART.wary;
      this.settle = DART.settle;
    }
    if (this.wary > 0) {
      this.wary -= dt;
      // away down the stream and up, darting about there
      const beat = Math.floor(clock / 0.55 + hash(h.seed + 2)), j = (k: number) => hash(h.seed * 1.7 + (beat % 983) * 2.9 + k) * 2 - 1;
      let on = this.side * (4.4 + j(0) * 0.8);
      const at = (d: number, o: number): Point => ({ x: h.x + h.ux * d - h.uz * o, y: h.y + 1.35 + j(2) * 0.3, z: h.z + h.uz * d + h.ux * o });
      let away = at(on, j(1) * 0.7);
      if (bodies.some((b) => Math.hypot(b.x - away.x, b.z - away.z) < DART.shy)) { on = -on; away = at(on, j(1) * 0.7); away.y += 0.8; }
      to = away;
    } else if (this.settle > 0) this.settle -= dt;

    const dx = to.x - f.x, dy = to.y - f.y, dz = to.z - f.z, d = Math.hypot(dx, dy, dz);
    const go = fresh ? 1 : Math.min(1 - Math.exp(-dt * 11), (DART.speed * dt) / Math.max(d, 1e-6));
    f.x += dx * go;
    f.y += dy * go;
    f.z += dz * go;
    f.astray = d * (1 - go);
    const pace = fresh || dt <= 0 ? 0 : (Math.hypot(dx, dz) * go) / dt;
    const down = this.wary <= 0 && !!rest && f.astray < 0.12;
    f.still += ((down ? 1 : 0) - f.still) * (fresh ? 1 : Math.min(1, dt * (down ? 4 : 20)));
    f.pitch += ((down ? -0.22 : Math.min(0.5, pace * 0.07)) - f.pitch) * Math.min(1, dt * 12);
    const face = pace > 0.6 ? Math.atan2(dx, dz) : down ? Math.atan2(h.ux, h.uz) + (hash(h.seed + n) - 0.5) * 2.4 : f.yaw;
    f.yaw = fresh ? air.yaw : f.yaw + Math.atan2(Math.sin(face - f.yaw), Math.cos(face - f.yaw)) * Math.min(1, dt * (pace > 0.6 ? 16 : 3));
    return f;
  }
}
