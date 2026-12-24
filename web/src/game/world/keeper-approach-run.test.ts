// The Keeper of Tolls' price by the Kingsroad: asked, paid, or walked away from.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BOSSES } from "../data/bosses.ts";
import { GATE, HANG, PANS, PRICE, REACH, RUTS, TOLL, TollRun, from, kept, panAt, type Spot, type TollEvent } from "./keeper-approach-run.ts";

const DT = 1 / 60, ROAD: Spot = { x: -113, z: -1 }, FAR: Spot = { x: -146, z: 0 }, BY: Spot = { x: -114.4, z: 2.4 };
const run = (r: TollRun, s: number, ...spots: Spot[]) => {
  const out: TollEvent[] = [];
  for (let t = 0; t < s; t += DT) out.push(...r.step(DT, spots));
  return out;
};

test("the bell tolls once as somebody comes up the road, and again only after they have been right away", () => {
  const r = new TollRun();
  assert.deepEqual(run(r, 1, FAR), []);
  assert.deepEqual(run(r, 1, { x: -133, z: 0 }), ["hail"]);
  assert.deepEqual(run(r, 1, { x: -141, z: 0 }), []);
  assert.deepEqual(run(r, 1, { x: -133, z: 0 }), []);
  run(r, 0.1, { x: -152, z: 0 });
  assert.deepEqual(run(r, 1, { x: -133, z: 0 }), ["hail"]);
});

test("two stamps pay it, in either order, and it stays paid", () => {
  for (const order of [[0, 1], [1, 0]]) {
    const r = new TollRun();
    run(r, 1, BY);
    assert.equal(r.st, "offer");
    assert.deepEqual(run(r, REACH.stamp + 0.1, PANS[order[0]]), ["stamp" + order[0]]);
    assert.ok(order[0] ? r.tilt > 0.9 : r.tilt < -0.9, "it goes down under you");
    assert.deepEqual(run(r, 5, PANS[order[0]]), [], "one pan is one stamp, however long you stand");
    assert.deepEqual(run(r, REACH.stamp + 0.1, PANS[order[1]]), ["stamp" + order[1], "paid"]);
    assert.ok(!run(r, 30, FAR).includes("back"));
    r.leave();
    run(r, 1, BY);
    assert.equal(r.st, "paid");
  }
});

test("turning back wipes what was given, and the price is asked afresh", () => {
  const r = new TollRun();
  run(r, 1, BY);
  run(r, 2, PANS[0]);
  assert.equal(r.given, 1);
  assert.deepEqual(run(r, 1, { x: -126, z: 0 }), ["back"]);
  assert.deepEqual([r.st, r.given], ["wait", 0]);
  run(r, 1, BY);
  assert.equal(r.st, "offer");
});

test("stepping over a pan strikes nothing, and a half-struck stamp fades", () => {
  const r = new TollRun();
  run(r, 0.5, BY);
  assert.deepEqual(run(r, 0.5, PANS[1]), []);
  run(r, 1, BY);
  assert.deepEqual(r.stamp, [0, 0]);
});

test("two friends pay it at once, one to a pan, the beam level; one may leave while the other stays", () => {
  const r = new TollRun();
  run(r, 0.5, BY, ROAD);
  assert.deepEqual(run(r, REACH.stamp + 0.1, PANS[0], PANS[1]), ["stamp0", "stamp1", "paid"]);
  assert.ok(Math.abs(r.tilt) < 0.01);
  const q = new TollRun();
  run(q, 1.5, PANS[0], BY);
  assert.deepEqual(run(q, 2, PANS[0], FAR), []);
  assert.equal(q.given, 1);
});

test("two games stepped at different rates agree", () => {
  const a = new TollRun(), b = new TollRun();
  const day: [number, Spot][] = [[1, BY], [2, PANS[1]], [1, BY], [2, PANS[0]], [2, ROAD]];
  for (const [s, p] of day) {
    for (let t = 0; t < s; t += 1 / 60) a.step(1 / 60, [p]);
    for (let t = 0; t < s; t += 1 / 20) b.step(1 / 20, [p]);
  }
  assert.deepEqual([a.st, a.given], [b.st, b.given]);
  assert.equal(a.st, "paid");
});

test("it stands clear of the road, with no wheat on it, and bars nobody", () => {
  for (const p of [...PANS, TOLL, PRICE, GATE]) {
    assert.ok(p.z > 2.2 || p.z < -4, "clear of the road");
    assert.ok(kept(p.x, p.z), "no wheat on it");
  }
  for (const p of RUTS.slice(1)) assert.ok(kept(p.x, p.z));
  assert.ok(Math.hypot(PANS[0].x - PANS[1].x, PANS[0].z - PANS[1].z) > HANG.r * 4, "a step from one to the other");
  assert.ok(from(ROAD) > REACH.price, "the middle of the road is not at his counter");
  assert.equal(panAt(TOLL), -1);
  assert.equal(BOSSES.keeper_tolls, undefined, "once his fight is registered this gives way to it: look at both together");
});
