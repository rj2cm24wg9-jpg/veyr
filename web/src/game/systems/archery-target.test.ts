import { test } from "node:test";
import assert from "node:assert/strict";
import { TARGET, endOver, newEnd, ringPoints, score, shootTarget, shotWord, targetLabel, targetTally, type Archer } from "./archery-target.ts";

const still = [0, 0] as const;
/** Straight in front of a target facing `facing`, `d` from its face, looking at its middle. */
const before = (facing: number, d: number, up = 0): Archer => ({
  x: Math.sin(facing) * (d + TARGET.face), z: Math.cos(facing) * (d + TARGET.face), eye: 1.67, yaw: facing + Math.PI, pitch: Math.atan2(1.67 - TARGET.high - up, d),
});
test("a level sight at the middle strikes low, and lower from farther back", () => {
  for (const facing of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const near = shootTarget(before(facing, 6), facing, false, true, still)!, far = shootTarget(before(facing, 14), facing, false, true, still)!;
    assert.ok(Math.abs(near.u) < 1e-9 && near.v < 0 && far.v < near.v - 0.5, facing + "");
    assert.ok(Math.abs(near.v + near.drop) < 1e-9);
    // held over by what it falls, it is gold
    assert.equal(shootTarget(before(facing, 14, far.drop), facing, false, true, still)!.points, 10);
  }
});
test("a full draw flies flatter", () => {
  const at = before(0, 12);
  assert.ok(shootTarget(at, 0, true, true, still)!.drop < shootTarget(at, 0, false, true, still)!.drop * 0.6);
});
test("aiming aside moves it that way; well aside, behind or beyond its carry it is not a shot at the target", () => {
  const at = before(0, 8, 0.125); // held over by what a full draw falls in 8 m
  // the archer looks along -z at a face looking along +z: turning towards +x sends it to +x
  assert.ok(shootTarget({ ...at, yaw: Math.PI - 0.05 }, 0, true, true, still)!.u > 0.3);
  assert.equal(shootTarget({ ...at, yaw: Math.PI - 0.05 }, 0, true, true, still)!.points, 5);
  const wide = shootTarget({ ...at, yaw: Math.PI - 0.1 }, 0, true, true, still)!;
  assert.equal(wide.points, 0);
  assert.equal(shootTarget({ ...at, yaw: Math.PI - 0.3 }, 0, true, true, still), null);
  assert.equal(shootTarget({ ...at, z: -8, yaw: 0 }, 0, true, true, still), null);
  assert.equal(shootTarget(before(0, 30), 0, true, true, still), null);
});
test("in third person the height is found for them, but the hand is less steady than by eye", () => {
  const at = { ...before(0, 14), pitch: 0.4 };
  assert.equal(shootTarget(at, 0, false, false, still)!.points, 10);
  assert.ok(Math.abs(shootTarget(at, 0, false, false, [1, 0])!.u) > Math.abs(shootTarget(before(0, 14), 0, false, true, [1, 0])!.u) * 3);
});
test("the archer is told which way it was out, as they see it", () => {
  const at = before(0, 8, 0.13);
  // facing -z, +x is on the archer's right
  const right = shootTarget({ ...at, yaw: Math.PI - 0.05 }, 0, true, true, still)!;
  assert.match(shotWord(right), /^(Red 5|Outer 2), right$/);
  assert.match(shotWord(shootTarget({ ...at, yaw: Math.PI + 0.05 }, 0, true, true, still)!), /left$/);
  assert.match(shotWord(shootTarget(before(0, 12), 0, false, true, still)!), /^Outer 2, low$/);
  assert.equal(shotWord({ u: 0, v: 0, points: 10 }), "Gold 10");
  assert.equal(shotWord({ u: 0, v: 1, points: 0 }), "Miss, high");
});
test("rings, ends and what the target says", () => {
  assert.deepEqual([0, 0.1, 0.2, 0.4, 0.58, 0.7].map(ringPoints), [10, 10, 8, 5, 2, 0]);
  const e = newEnd();
  for (const [i, p] of [10, 8, 5, 2, 0, 10].entries()) assert.equal(score(e, p), i === 5);
  assert.equal(e.total, 35);
  assert.ok(endOver(e));
  assert.match(targetLabel(e, 5, undefined, true), /35 of 60/);
  assert.match(targetLabel(null, 0, { best: 35, gold: 9 }, true), /best end 35/);
  assert.match(targetLabel(null, 0, undefined, false), /bring a bow/);
  assert.match(targetTally({ best: 35, gold: 9 }), /35 of 60.*9 metres/);
});
