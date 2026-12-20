import assert from "node:assert/strict";
import { test } from "node:test";
import { GRIDDLE_SWEEP, griddleSweepHits, stevieOrders } from "./stevieRules.ts";

test("Stevie's locked sweep hits the whole marked rectangle and nothing outside it", () => {
  const { length, halfWidth } = GRIDDLE_SWEEP;
  assert.equal(griddleSweepHits(halfWidth, length, 0), true);
  assert.equal(griddleSweepHits(halfWidth + 0.01, length, 0), false);
  assert.equal(griddleSweepHits(0, length + 0.01, 0), false);
  assert.equal(griddleSweepHits(0, -0.01, 0), false);
  assert.equal(griddleSweepHits(length - 0.01, 0, Math.PI / 2), true);
});

test("Stevie overlaps heat and sweeps only in phase three, then speeds up at Full Heat", () => {
  const early = stevieOrders(2, 100, 900, 1);
  const final = stevieOrders(3, 163, 900, 1);
  const full = stevieOrders(3, 162, 900, 1);
  assert.equal(early.heat, false);
  assert.equal(early.enraged, false);
  assert.equal(final.heat, true);
  assert.equal(final.enraged, false);
  assert.equal(full.enraged, true);
  assert.ok(full.nextSweep < final.nextSweep && final.nextSweep < early.nextSweep);
  assert.ok(full.sweepDamage > final.sweepDamage);
});

test("Stevie's single crew wave scales with the locked party", () => {
  assert.deepEqual([1, 2, 3, 4].map((n) => stevieOrders(2, 450, 900, n).crew), [1, 1, 2, 2]);
});
