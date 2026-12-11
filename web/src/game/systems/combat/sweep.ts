/**
 * CB-01 swept hit detection. A weapon is a capsule (blade segment `base`→`tip`, thickened by
 * `radius`); a target is an upright capsule. Between two updates the weapon travels from pose
 * `a` to pose `b` and the target from `from` to `to`; `sweepHit` reports the earliest moment the
 * two volumes touch, so a fast swing, a thin blade, a long frame or a foe running through the arc
 * cannot pass through unnoticed.
 *
 * Method: sample the interpolated poses often enough that no point of either volume moves more
 * than half the combined radius between samples, so a crossing cannot fall between two samples.
 * Pure geometry: no timing, damage or feedback numbers live here (timing stays in `cues.ts` /
 * markers; `swingHit` / `hitFeedback` are unchanged). The caller keeps its own once-per-swing rule.
 */
import type { Vec3 } from "./types.ts";

export type WeaponPose = { base: Vec3; tip: Vec3 };
export type Weapon = { radius: number };
/** An upright capsule: `pos` is at the feet, `height` is total, `radius` the body width. */
export type Body = { pos: Vec3; height: number; radius: number };
export type Sweep = { t: number; at: Vec3 };

const MAX_STEPS = 2048;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const finite = (v: Vec3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

/** Closest points between segments p1-q1 and p2-q2 (Ericson, Real-Time Collision Detection). */
export function closestSegments(p1: Vec3, q1: Vec3, p2: Vec3, q2: Vec3): { a: Vec3; b: Vec3; d: number } {
  const d1 = { x: q1.x - p1.x, y: q1.y - p1.y, z: q1.z - p1.z };
  const d2 = { x: q2.x - p2.x, y: q2.y - p2.y, z: q2.z - p2.z };
  const r = { x: p1.x - p2.x, y: p1.y - p2.y, z: p1.z - p2.z };
  const dot = (u: Vec3, v: Vec3) => u.x * v.x + u.y * v.y + u.z * v.z;
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  const EPS = 1e-12;
  let s: number, t: number;
  if (a <= EPS && e <= EPS) { s = 0; t = 0; }
  else if (a <= EPS) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = dot(d1, r);
    if (e <= EPS) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > EPS ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
      else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const A = lerp3(p1, q1, s), Bp = lerp3(p2, q2, t);
  return { a: A, b: Bp, d: dist(A, Bp) };
}

/** Blade pose at t: base moves linearly, the blade direction turns (nlerp) so a swing is an arc, not a chord. */
function poseAt(a: WeaponPose, b: WeaponPose, t: number): WeaponPose {
  const base = lerp3(a.base, b.base, t);
  const da = { x: a.tip.x - a.base.x, y: a.tip.y - a.base.y, z: a.tip.z - a.base.z };
  const db = { x: b.tip.x - b.base.x, y: b.tip.y - b.base.y, z: b.tip.z - b.base.z };
  const la = Math.hypot(da.x, da.y, da.z), lb = Math.hypot(db.x, db.y, db.z);
  const m = lerp3(la > 0 ? { x: da.x / la, y: da.y / la, z: da.z / la } : db, lb > 0 ? { x: db.x / lb, y: db.y / lb, z: db.z / lb } : da, t);
  const lm = Math.hypot(m.x, m.y, m.z), len = lerp(la, lb, t);
  if (lm < 1e-6) return { base, tip: lerp3(a.tip, b.tip, t) }; // opposite directions: fall back to the chord
  return { base, tip: { x: base.x + (m.x / lm) * len, y: base.y + (m.y / lm) * len, z: base.z + (m.z / lm) * len } };
}

/** Upper bound on how far the blade tip travels: the larger of chord and arc length. */
function tipTravel(a: WeaponPose, b: WeaponPose): number {
  const da = { x: a.tip.x - a.base.x, y: a.tip.y - a.base.y, z: a.tip.z - a.base.z };
  const db = { x: b.tip.x - b.base.x, y: b.tip.y - b.base.y, z: b.tip.z - b.base.z };
  const la = Math.hypot(da.x, da.y, da.z), lb = Math.hypot(db.x, db.y, db.z);
  const cos = la > 0 && lb > 0 ? Math.max(-1, Math.min(1, (da.x * db.x + da.y * db.y + da.z * db.z) / (la * lb))) : 1;
  return Math.max(dist(a.tip, b.tip), Math.acos(cos) * Math.max(la, lb) + dist(a.base, b.base));
}

const spine = (b: Body): [Vec3, Vec3] => {
  const lo = Math.min(b.radius, b.height / 2);
  return [{ x: b.pos.x, y: b.pos.y + lo, z: b.pos.z }, { x: b.pos.x, y: b.pos.y + Math.max(lo, b.height - lo), z: b.pos.z }];
};

/**
 * The earliest time `t` in [0, 1] of this update at which the weapon (moving `a`→`b`) touches the
 * body (moving `from`→`to`), with the contact point; null when they never touch. A touch already
 * present at t = 0 returns t = 0.
 */
export function sweepHit(weapon: Weapon, a: WeaponPose, b: WeaponPose, from: Body, to: Body = from): Sweep | null {
  if (![a.base, a.tip, b.base, b.tip, from.pos, to.pos].every(finite)) return null;
  const reach = Math.max(0, weapon.radius) + Math.max(0, from.radius, to.radius);
  const travel = Math.max(dist(a.base, b.base), tipTravel(a, b), dist(from.pos, to.pos) * 2);
  const step = Math.max(reach * 0.5, 1e-4);
  const n = Math.min(MAX_STEPS, Math.max(1, Math.ceil(travel / step)));
  const touch = (t: number): Sweep | null => {
    const body: Body = { pos: lerp3(from.pos, to.pos, t), height: lerp(from.height, to.height, t), radius: lerp(from.radius, to.radius, t) };
    const [s0, s1] = spine(body);
    const wp = poseAt(a, b, t);
    const c = closestSegments(wp.base, wp.tip, s0, s1);
    return c.d <= Math.max(0, weapon.radius) + body.radius ? { t, at: lerp3(c.a, c.b, 0.5) } : null;
  };
  for (let i = 0; i <= n; i++) {
    let hit = touch(i / n);
    if (!hit) continue;
    if (i > 0) {
      // refine: the first touch lies between the last clear sample and this one
      let lo = (i - 1) / n, hi = i / n;
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2, m = touch(mid);
        if (m) { hi = mid; hit = m; } else lo = mid;
      }
    }
    return hit;
  }
  return null;
}

/**
 * A swing's blade sweeping the arc `yaw ± arc` out to `reach` from `o`, against a round foe of
 * radius `r` and real `height` (m.cfg.height) walking `from`→`to` during the update. The blade is cut into slices of at most 0.6 rad
 * so each slice turns by a small angle; returns the earliest touch (t in [0, 1] of the update).
 */
export function sweepArc(o: { x: number; y: number; z: number; yaw: number; arc: number; reach: number }, from: { x: number; z: number }, to: { x: number; z: number }, r: number, height: number): Sweep | null {
  const half = Math.min(Math.max(o.arc, 0), Math.PI - 1e-3);
  const n = Math.max(1, Math.ceil((2 * half) / 0.6));
  const dir = (a: number): Vec3 => ({ x: o.x + Math.sin(a) * o.reach, y: o.y, z: o.z + Math.cos(a) * o.reach });
  const base: Vec3 = { x: o.x, y: o.y, z: o.z };
  const y0 = o.y - 1.2;
  const b0: Body = { pos: { x: from.x, y: y0, z: from.z }, height, radius: r };
  const b1: Body = { pos: { x: to.x, y: y0, z: to.z }, height, radius: r };
  let best: Sweep | null = null;
  for (let k = 0; k < n; k++) {
    const a0 = o.yaw - half + (2 * half * k) / n, a1 = o.yaw - half + (2 * half * (k + 1)) / n;
    const h = sweepHit({ radius: 0 }, { base, tip: dir(a0) }, { base, tip: dir(a1) }, b0, b1);
    if (h && (!best || h.t < best.t)) best = h;
  }
  return best;
}
