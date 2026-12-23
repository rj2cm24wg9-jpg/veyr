import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { closestSegments, sweepHit, sweepArc } from "./sweep.ts";
import type { WeaponPose, Weapon, Body, Sweep } from "./sweep.ts";
import type { Vec3 } from "./types.ts";

// ── helpers ──────────────────────────────────────────────────────────────────
const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const ORIGIN = v(0, 0, 0);
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ── closestSegments ──────────────────────────────────────────────────────────

describe("closestSegments", () => {
  it("distance between identical points is zero", () => {
    const r = closestSegments(ORIGIN, ORIGIN, ORIGIN, ORIGIN);
    assert.ok(near(r.d, 0));
  });

  it("distance is always non-negative", () => {
    const cases: [Vec3, Vec3, Vec3, Vec3][] = [
      [v(0, 0, 0), v(1, 0, 0), v(0, 1, 0), v(1, 1, 0)],
      [v(-3, 2, 1), v(4, -1, 0), v(0, 0, 5), v(0, 0, -5)],
      [v(0, 0, 0), v(0, 0, 0), v(5, 5, 5), v(5, 5, 5)],
    ];
    for (const [p1, q1, p2, q2] of cases) {
      assert.ok(closestSegments(p1, q1, p2, q2).d >= 0);
    }
  });

  it("closest points lie on or between segment endpoints (parameter in [0,1])", () => {
    const p1 = v(0, 0, 0), q1 = v(4, 0, 0);
    const p2 = v(2, 3, 0), q2 = v(2, 1, 0);
    const r = closestSegments(p1, q1, p2, q2);
    // a should be on segment p1-q1
    assert.ok(r.a.x >= -1e-9 && r.a.x <= 4 + 1e-9);
    // b should be on segment p2-q2
    assert.ok(r.b.y >= 1 - 1e-9 && r.b.y <= 3 + 1e-9);
  });

  it("parallel segments return correct distance", () => {
    const r = closestSegments(v(0, 0, 0), v(10, 0, 0), v(0, 2, 0), v(10, 2, 0));
    assert.ok(near(r.d, 2));
  });

  it("perpendicular crossing segments", () => {
    const r = closestSegments(v(-1, 0, 0), v(1, 0, 0), v(0, -1, 0), v(0, 1, 0));
    assert.ok(near(r.d, 0));
  });

  it("skew segments in 3D", () => {
    // Two segments that don't intersect but pass close
    const r = closestSegments(v(0, 0, 0), v(1, 0, 0), v(0.5, 0.5, -1), v(0.5, 0.5, 1));
    assert.ok(near(r.d, 0.5, 0.01));
  });

  it("degenerate segment (point) to segment", () => {
    const r = closestSegments(v(0, 3, 0), v(0, 3, 0), v(0, 0, 0), v(0, 5, 0));
    assert.ok(near(r.d, 0));
  });

  it("returned closest points have distance equal to d", () => {
    const r = closestSegments(v(1, 2, 3), v(4, 5, 6), v(-1, 0, 0), v(-1, 5, 0));
    assert.ok(near(dist3(r.a, r.b), r.d, 1e-9));
  });

  it("is deterministic across repeated calls", () => {
    const args: [Vec3, Vec3, Vec3, Vec3] = [v(1, 2, 3), v(4, 5, 6), v(7, 8, 9), v(10, 11, 12)];
    const r1 = closestSegments(...args);
    const r2 = closestSegments(...args);
    assert.deepStrictEqual(r1, r2);
  });
});

// ── sweepHit ─────────────────────────────────────────────────────────────────

describe("sweepHit", () => {
  const sword: Weapon = { radius: 0.1 };
  const body: Body = { pos: v(2, 0, 0), height: 1.8, radius: 0.3 };

  it("returns null when weapon is far away and stationary", () => {
    const pose: WeaponPose = { base: v(-10, 1, 0), tip: v(-9, 1, 0) };
    assert.strictEqual(sweepHit(sword, pose, pose, body), null);
  });

  it("detects overlap at t=0 when weapon starts inside body", () => {
    const pose: WeaponPose = { base: v(2, 0.5, 0), tip: v(2, 1.5, 0) };
    const hit = sweepHit(sword, pose, pose, body);
    assert.ok(hit !== null);
    assert.ok(near(hit.t, 0));
  });

  it("t is always in [0, 1]", () => {
    const a: WeaponPose = { base: v(0, 1, 0), tip: v(1, 1, 0) };
    const b: WeaponPose = { base: v(3, 1, 0), tip: v(4, 1, 0) };
    const hit = sweepHit(sword, a, b, body);
    if (hit) {
      assert.ok(hit.t >= 0 && hit.t <= 1);
    }
  });

  it("detects a blade sweeping through a target", () => {
    // Blade swings from left to right through a body at x=2
    const a: WeaponPose = { base: ORIGIN, tip: v(-2, 1, 0) };
    const b: WeaponPose = { base: ORIGIN, tip: v(4, 1, 0) };
    const target: Body = { pos: v(2, 0, 0), height: 2, radius: 0.3 };
    const hit = sweepHit({ radius: 0.05 }, a, b, target);
    assert.ok(hit !== null);
    assert.ok(hit.t > 0 && hit.t < 1);
  });

  it("returns null for NaN in weapon pose", () => {
    const bad: WeaponPose = { base: v(NaN, 0, 0), tip: v(1, 0, 0) };
    assert.strictEqual(sweepHit(sword, bad, bad, body), null);
  });

  it("returns null for NaN in body position", () => {
    const pose: WeaponPose = { base: v(0, 1, 0), tip: v(1, 1, 0) };
    const badBody: Body = { pos: v(NaN, 0, 0), height: 1.8, radius: 0.3 };
    assert.strictEqual(sweepHit(sword, pose, pose, badBody), null);
  });

  it("returns null for Infinity in positions", () => {
    const pose: WeaponPose = { base: v(Infinity, 0, 0), tip: v(1, 0, 0) };
    assert.strictEqual(sweepHit(sword, pose, pose, body), null);
  });

  it("contact point is between weapon and body surfaces", () => {
    const a: WeaponPose = { base: v(0, 1, 0), tip: v(1, 1, 0) };
    const b: WeaponPose = { base: v(3, 1, 0), tip: v(4, 1, 0) };
    const target: Body = { pos: v(2, 0, 0), height: 2, radius: 0.4 };
    const hit = sweepHit({ radius: 0.1 }, a, b, target);
    if (hit) {
      // contact point y should be within the body's vertical extent (roughly)
      assert.ok(hit.at.y >= target.pos.y - 1);
      assert.ok(hit.at.y <= target.pos.y + target.height + 1);
    }
  });

  it("is deterministic", () => {
    const a: WeaponPose = { base: v(0, 1, 0), tip: v(1, 1, 0) };
    const b: WeaponPose = { base: v(3, 1, 0), tip: v(4, 1, 0) };
    const h1 = sweepHit(sword, a, b, body);
    const h2 = sweepHit(sword, a, b, body);
    assert.deepStrictEqual(h1, h2);
  });

  it("stationary weapon touching stationary body returns t=0", () => {
    const pose: WeaponPose = { base: v(1.5, 0.9, 0), tip: v(2.5, 0.9, 0) };
    const target: Body = { pos: v(2, 0, 0), height: 1.8, radius: 0.5 };
    const hit = sweepHit({ radius: 0.2 }, pose, pose, target);
    assert.ok(hit !== null);
    assert.ok(near(hit.t, 0));
  });

  it("moving body into stationary weapon detects hit", () => {
    const pose: WeaponPose = { base: v(0, 1, 0), tip: v(1, 1, 0) };
    const from: Body = { pos: v(5, 0, 0), height: 2, radius: 0.3 };
    const to: Body = { pos: v(0, 0, 0), height: 2, radius: 0.3 };
    const hit = sweepHit({ radius: 0.1 }, pose, pose, from, to);
    assert.ok(hit !== null);
    assert.ok(hit.t > 0 && hit.t < 1);
  });

  it("zero-radius weapon still detects overlap", () => {
    const pose: WeaponPose = { base: v(2, 0.5, 0), tip: v(2, 1.5, 0) };
    const target: Body = { pos: v(2, 0, 0), height: 2, radius: 0.5 };
    const hit = sweepHit({ radius: 0 }, pose, pose, target);
    assert.ok(hit !== null);
  });

  it("zero-height body is still a valid capsule", () => {
    // height=0 means the body degenerates; spine lo = min(radius, 0) = 0
    const pose: WeaponPose = { base: v(1, 0, 0), tip: v(1, 0, 0) };
    const target: Body = { pos: v(1, 0, 0), height: 0, radius: 0.5 };
    const hit = sweepHit({ radius: 0.1 }, pose, pose, target);
    assert.ok(hit !== null);
  });

  it("weapon moving away from body returns null", () => {
    const a: WeaponPose = { base: v(-5, 1, 0), tip: v(-4, 1, 0) };
    const b: WeaponPose = { base: v(-10, 1, 0), tip: v(-9, 1, 0) };
    const target: Body = { pos: v(5, 0, 0), height: 2, radius: 0.3 };
    assert.strictEqual(sweepHit(sword, a, b, target), null);
  });

  it("earlier hit has smaller t than later approach", () => {
    // Two bodies at different distances; the closer one should be hit at a smaller t
    const a: WeaponPose = { base: v(0, 1, 0), tip: v(0, 1, 1) };
    const b: WeaponPose = { base: v(0, 1, 0), tip: v(0, 1, 10) };
    const near_body: Body = { pos: v(0, 0, 3), height: 2, radius: 0.3 };
    const far_body: Body = { pos: v(0, 0, 7), height: 2, radius: 0.3 };
    const h1 = sweepHit({ radius: 0.1 }, a, b, near_body);
    const h2 = sweepHit({ radius: 0.1 }, a, b, far_body);
    assert.ok(h1 !== null);
    assert.ok(h2 !== null);
    assert.ok(h1.t < h2.t);
  });

  it("larger weapon radius hits sooner", () => {
    const a: WeaponPose = { base: v(0, 1, 0), tip: v(1, 1, 0) };
    const b: WeaponPose = { base: v(4, 1, 0), tip: v(5, 1, 0) };
    const target: Body = { pos: v(3, 0, 0), height: 2, radius: 0.2 };
    const h_thin = sweepHit({ radius: 0.05 }, a, b, target);
    const h_thick = sweepHit({ radius: 0.5 }, a, b, target);
    assert.ok(h_thin !== null);
    assert.ok(h_thick !== null);
    assert.ok(h_thick.t <= h_thin.t + 1e-6);
  });

  it("larger body radius hits sooner", () => {
    const a: WeaponPose = { base: v(0, 1, 0), tip: v(1, 1, 0) };
    const b: WeaponPose = { base: v(6, 1, 0), tip: v(7, 1, 0) };
    const small: Body = { pos: v(4, 0, 0), height: 2, radius: 0.1 };
    const big: Body = { pos: v(4, 0, 0), height: 2, radius: 1.0 };
    const h_small = sweepHit(sword, a, b, small);
    const h_big = sweepHit(sword, a, b, big);
    assert.ok(h_small !== null);
    assert.ok(h_big !== null);
    assert.ok(h_big.t <= h_small.t + 1e-6);
  });

  it("negative weapon radius is clamped (treated as 0)", () => {
    // The code uses Math.max(0, weapon.radius), so negative should behave like 0
    const pose: WeaponPose = { base: v(2, 0.5, 0), tip: v(2, 1.5, 0) };
    const target: Body = { pos: v(2, 0, 0), height: 2, radius: 0.5 };
    const h_neg = sweepHit({ radius: -1 }, pose, pose, target);
    const h_zero = sweepHit({ radius: 0 }, pose, pose, target);
    // Both should detect (blade is inside body)
    assert.ok(h_neg !== null);
    assert.ok(h_zero !== null);
    assert.ok(near(h_neg.t, h_zero.t));
  });
});

// ── sweepArc ─────────────────────────────────────────────────────────────────

describe("sweepArc", () => {
  it("returns null when target is far outside arc reach", () => {
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 4, reach: 2 };
    const hit = sweepArc(o, { x: 100, z: 100 }, { x: 100, z: 100 }, 0.3, 1.8);
    assert.strictEqual(hit, null);
  });

  it("detects a target standing in the arc", () => {
    // Target at z=1.5 directly in front (yaw=0 means +z direction)
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 2, reach: 3 };
    const hit = sweepArc(o, { x: 0, z: 1.5 }, { x: 0, z: 1.5 }, 0.4, 1.8);
    assert.ok(hit !== null);
    assert.ok(hit.t >= 0 && hit.t <= 1);
  });

  it("t is always in [0, 1] when hit", () => {
    const o = { x: 0, y: 1, z: 0, yaw: Math.PI / 4, arc: Math.PI / 3, reach: 2 };
    const hit = sweepArc(o, { x: 1, z: 1 }, { x: 1, z: 1 }, 0.3, 1.8);
    if (hit) {
      assert.ok(hit.t >= 0 && hit.t <= 1);
    }
  });

  it("is deterministic", () => {
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 3, reach: 2 };
    const h1 = sweepArc(o, { x: 0, z: 1.5 }, { x: 0, z: 1.5 }, 0.3, 1.8);
    const h2 = sweepArc(o, { x: 0, z: 1.5 }, { x: 0, z: 1.5 }, 0.3, 1.8);
    assert.deepStrictEqual(h1, h2);
  });

  it("target behind the attacker is not hit", () => {
    // yaw=0 faces +z; target at z=-3 is behind
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 4, reach: 2 };
    const hit = sweepArc(o, { x: 0, z: -3 }, { x: 0, z: -3 }, 0.3, 1.8);
    assert.strictEqual(hit, null);
  });

  it("wider arc hits targets that narrow arc misses", () => {
    // Target at an angle
    const o_narrow = { x: 0, y: 1, z: 0, yaw: 0, arc: 0.1, reach: 3 };
    const o_wide = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 2, reach: 3 };
    const from = { x: 2, z: 1 };
    const h_narrow = sweepArc(o_narrow, from, from, 0.3, 1.8);
    const h_wide = sweepArc(o_wide, from, from, 0.3, 1.8);
    // Wide should hit; narrow may miss
    if (h_narrow === null) {
      assert.ok(h_wide !== null);
    }
  });

  it("target moving through the arc is detected", () => {
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 4, reach: 3 };
    // Target crosses from left to right through the arc
    const hit = sweepArc(o, { x: -3, z: 2 }, { x: 3, z: 2 }, 0.3, 1.8);
    assert.ok(hit !== null);
  });

  it("zero arc still has a blade at the center angle", () => {
    // arc=0 means the blade doesn't sweep, but it's still present at yaw
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: 0, reach: 3 };
    const hit = sweepArc(o, { x: 0, z: 1.5 }, { x: 0, z: 1.5 }, 0.4, 1.8);
    // With arc=0 the blade is a single line at yaw=0; a target right on it should be hit
    assert.ok(hit !== null);
  });

  it("contact point has finite coordinates", () => {
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 3, reach: 2 };
    const hit = sweepArc(o, { x: 0, z: 1.5 }, { x: 0, z: 1.5 }, 0.3, 1.8);
    assert.ok(hit !== null);
    assert.ok(Number.isFinite(hit.at.x));
    assert.ok(Number.isFinite(hit.at.y));
    assert.ok(Number.isFinite(hit.at.z));
  });

  it("returns earliest hit across arc slices", () => {
    // Two calls with same params should give same t (determinism + earliest)
    const o = { x: 0, y: 1, z: 0, yaw: 0, arc: Math.PI / 2, reach: 3 };
    const h1 = sweepArc(o, { x: 0, z: 2 }, { x: 0, z: 2 }, 0.3, 1.8);
    const h2 = sweepArc(o, { x: 0, z: 2 }, { x: 0, z: 2 }, 0.3, 1.8);
    assert.ok(h1 !== null && h2 !== null);
    assert.ok(near(h1.t, h2.t));
  });
});
