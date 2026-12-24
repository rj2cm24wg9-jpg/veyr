import test from "node:test";
import assert from "node:assert/strict";
import { HEALTH_LOW_FRACTION, healthLow } from "./healthLow.ts";

test("health is low only below 30 percent while still above zero", () => {
  assert.equal(HEALTH_LOW_FRACTION, 0.3);
  assert.equal(healthLow(29, 100), true);
  assert.equal(healthLow(29.9, 100), true);
  assert.equal(healthLow(0.01, 100), true);
  assert.equal(healthLow(1, 100), true);
  assert.equal(healthLow(30, 100), false);
  assert.equal(healthLow(30.01, 100), false);
  assert.equal(healthLow(31, 100), false);
  assert.equal(healthLow(100, 100), false);
});

test("the low line is a strict share of max health", () => {
  assert.equal(healthLow(HEALTH_LOW_FRACTION * 10 - 0.001, 10), true);
  assert.equal(healthLow(3, 10), false);
  assert.equal(healthLow(HEALTH_LOW_FRACTION, 1), false);
  assert.equal(healthLow(15, 50), false);
  assert.equal(healthLow(14.999, 50), true);
});

test("zero health is not low", () => {
  assert.equal(healthLow(0, 100), false);
  assert.equal(healthLow(0, 1), false);
  assert.equal(healthLow(-1, 100), false);
  assert.equal(healthLow(-0.01, 40), false);
});

test("health is never low when max health is not positive", () => {
  assert.equal(healthLow(1, 0), false);
  assert.equal(healthLow(0, 0), false);
  assert.equal(healthLow(-4, 0), false);
  assert.equal(healthLow(1, -1), false);
  assert.equal(healthLow(0, -10), false);
  assert.equal(healthLow(50, -5), false);
  assert.equal(healthLow(-4, -1), false);
});
