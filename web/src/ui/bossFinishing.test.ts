import test from "node:test";
import assert from "node:assert/strict";
import { BOSS_FINISHING_FRACTION, bossFinishing } from "./bossFinishing.ts";

test("a boss is finishing only at or below 10 percent while still above zero", () => {
  assert.equal(BOSS_FINISHING_FRACTION, 0.1);
  assert.equal(bossFinishing(10, 100), true);
  assert.equal(bossFinishing(9.999, 100), true);
  assert.equal(bossFinishing(1, 100), true);
  assert.equal(bossFinishing(0.01, 100), true);
  assert.equal(bossFinishing(10.001, 100), false);
  assert.equal(bossFinishing(11, 100), false);
  assert.equal(bossFinishing(50, 100), false);
  assert.equal(bossFinishing(100, 100), false);
});

test("the finishing line is a share of max health, and the line itself counts", () => {
  assert.equal(bossFinishing(1, 10), true);
  assert.equal(bossFinishing(2, 10), false);
  assert.equal(bossFinishing(5, 50), true);
  assert.equal(bossFinishing(1, 11), true);
  assert.equal(bossFinishing(2, 11), false);
  assert.equal(bossFinishing(BOSS_FINISHING_FRACTION, 1), true);
  assert.equal(bossFinishing(BOSS_FINISHING_FRACTION + 0.0001, 1), false);
  assert.equal(bossFinishing(BOSS_FINISHING_FRACTION * 80, 80), true);
});

test("zero health is beaten, not nearly beaten", () => {
  assert.equal(bossFinishing(0, 100), false);
  assert.equal(bossFinishing(0, 1), false);
  assert.equal(bossFinishing(-1, 100), false);
  assert.equal(bossFinishing(-0.01, 40), false);
});

test("a boss is never finishing when max health is not positive", () => {
  assert.equal(bossFinishing(1, 0), false);
  assert.equal(bossFinishing(0, 0), false);
  assert.equal(bossFinishing(-4, 0), false);
  assert.equal(bossFinishing(1, -1), false);
  assert.equal(bossFinishing(0, -10), false);
  assert.equal(bossFinishing(50, -5), false);
  assert.equal(bossFinishing(-4, -1), false);
});
