import test from "node:test";
import assert from "node:assert/strict";
import { closestSegments, sweepHit, type Body, type WeaponPose } from "./sweep.ts";

const V = (x: number, y = 1, z = 0) => ({ x, y, z });
const foe: Body = { pos: V(0, 0, 0), height: 1.8, radius: 0.4 };
const blade = (x: number, z = 0): WeaponPose => ({ base: V(x, 1, z), tip: V(x, 1, z + 1.2) });
const point = (x: number, z = 0): WeaponPose => ({ base: V(x, 1, z), tip: V(x, 1, z) });
const discrete = (w: { radius: number }, p: WeaponPose, b: Body) => sweepHit(w, p, p, b) !== null;

test("segment distance basics", () => {
  assert.ok(Math.abs(closestSegments(V(0, 0, 0), V(1, 0, 0), V(0, 1, 0), V(1, 1, 0)).d - 1) < 1e-9);
  assert.equal(closestSegments(V(0, 0, 0), V(0, 0, 0), V(3, 4, 0), V(3, 4, 0)).d, 5);
  assert.equal(closestSegments(V(-1, 0, 0), V(1, 0, 0), V(0, -1, 0), V(0, 1, 0)).d, 0);
});

test("a fast swing that jumps clean over the foe between frames still hits", () => {
  const w = { radius: 0.05 };
  const a = blade(-5), b = blade(5);
  assert.equal(discrete(w, a, foe), false);
  assert.equal(discrete(w, b, foe), false); // the old end-pose-only check misses
  const h = sweepHit(w, a, b, foe)!;
  assert.ok(h && h.t > 0.3 && h.t < 0.5, `t ${h?.t}`);
  assert.ok(Math.abs(h.at.x) < 0.6);
});

test("a thin, very fast weapon (thin as a needle) is not tunnelled", () => {
  const w = { radius: 0.005 };
  const h = sweepHit(w, point(-20), point(20), { pos: V(0, 0, 0), height: 1.8, radius: 0.1 });
  assert.ok(h);
  assert.ok(h!.t > 0.45 && h!.t < 0.5);
});

test("a low frame rate (huge step) finds the same first contact as many small steps", () => {
  const w = { radius: 0.05 };
  const coarse = sweepHit(w, blade(-3), blade(3), foe)!;
  let fineX = NaN;
  for (let i = 0; i < 600 && Number.isNaN(fineX); i++) if (sweepHit(w, blade(-3 + i * 0.01), blade(-3 + (i + 1) * 0.01), foe)) fineX = -3 + i * 0.01;
  assert.ok(coarse && !Number.isNaN(fineX));
  assert.ok(Math.abs(-3 + 6 * coarse.t - fineX) < 0.1);
});

test("a rotating swing sweeps its arc, not the chord between end poses", () => {
  const w = { radius: 0.05 };
  const A: WeaponPose = { base: V(0, 1, 0), tip: V(1.5, 1, 0) };   // pointing +x
  const B: WeaponPose = { base: V(0, 1, 0), tip: V(-1.5, 1, 0) };  // pointing -x
  const ahead: Body = { pos: V(0, 0, 1.2), height: 1.8, radius: 0.3 }; // in front, on the arc through +z? only if the arc bulges there
  // nlerp of +x and -x is degenerate (opposite): use a quarter turn each way instead
  const Q1: WeaponPose = { base: V(0, 1, 0), tip: V(1.06, 1, -1.06) };
  const Q2: WeaponPose = { base: V(0, 1, 0), tip: V(1.06, 1, 1.06) };
  const foeAtX: Body = { pos: V(1.5, 0, 0), height: 1.8, radius: 0.3 };
  assert.equal(discrete(w, Q1, foeAtX), false);
  assert.equal(discrete(w, Q2, foeAtX), false);
  assert.ok(sweepHit(w, Q1, Q2, foeAtX)); // the blade passes through +x mid-swing
  void A; void B; void ahead;
});

test("a moving target running through a stationary weapon is caught", () => {
  const w = { radius: 0.05 };
  const p = blade(0);
  const from: Body = { pos: V(-6, 0, 0.5), height: 1.8, radius: 0.4 };
  const to: Body = { ...from, pos: V(6, 0, 0.5) };
  assert.equal(sweepHit(w, p, p, from), null);
  assert.equal(sweepHit(w, p, p, to), null);
  const h = sweepHit(w, p, p, from, to)!;
  assert.ok(h && h.t > 0.4 && h.t < 0.6);
});

test("no false hits: misses by height, side, or pass-by stay misses", () => {
  const w = { radius: 0.05 };
  assert.equal(sweepHit(w, blade(-5, 3), blade(5, 3), foe), null); // 3m off to the side
  const high: WeaponPose = { base: V(-5, 4, 0), tip: V(-5, 4, 1) };
  assert.equal(sweepHit(w, high, { base: V(5, 4, 0), tip: V(5, 4, 1) }, foe), null); // over the head
  assert.equal(sweepHit(w, blade(-1), blade(-1), foe), null); // standing short
  assert.equal(sweepHit(w, blade(-1), blade(-1.5), foe), null); // moving away
});

test("a touch already present returns t = 0; bad input and zero motion are safe", () => {
  const w = { radius: 0.05 };
  assert.equal(sweepHit(w, blade(0), blade(0), foe)!.t, 0);
  assert.equal(sweepHit(w, point(NaN), point(1), foe), null);
  assert.equal(sweepHit(w, point(-0.2), point(-0.2), { pos: V(9, 0, 9), height: 0, radius: 0 }), null);
});

test("the earliest contact is reported", () => {
  const w = { radius: 0.05 };
  const two = sweepHit(w, blade(-5), blade(5), foe)!;
  const later = sweepHit(w, blade(-5), blade(5), { ...foe, pos: V(3, 0, 0) })!;
  assert.ok(two.t < later.t);
});

import { sweepArc } from "./sweep.ts";

test("sweepArc: a foe walking across the swing arc between frames is caught; one outside is not", () => {
  const o = { x: 0, y: 1.2, z: 0, yaw: 0, arc: 1.2, reach: 2.4 };
  // starts left of the arc, ends right of it, crossing in front at 1.5 m
  assert.ok(sweepArc(o, { x: -6, z: 1.5 }, { x: 6, z: 1.5 }, 0.4, 1.8));
  assert.equal(sweepArc(o, { x: -6, z: 1.5 }, { x: -5, z: 1.5 }, 0.4, 1.8), null);
  assert.equal(sweepArc(o, { x: -6, z: 6 }, { x: 6, z: 6 }, 0.4, 1.8), null); // beyond reach
  assert.equal(sweepArc(o, { x: 0, z: -3 }, { x: 0, z: -3 }, 0.4, 1.8), null); // behind
  assert.ok(sweepArc(o, { x: 0, z: 2 }, { x: 0, z: 2 }, 0.4, 1.8)); // in front, standing
  // a short foe (mouse, 0.4 m) stands under a blade at P.y + 1.2: no hit; a 2 m body there would be hit
  assert.equal(sweepArc(o, { x: 0, z: 2 }, { x: 0, z: 2 }, 0.4, 0.4), null);
  assert.ok(sweepArc(o, { x: 0, z: 2 }, { x: 0, z: 2 }, 0.4, 2));
  // a wide axe arc reaches around to the side
  assert.ok(sweepArc({ ...o, arc: 2.3 }, { x: 2, z: -0.5 }, { x: 2, z: -0.5 }, 0.4, 1.8));
});
