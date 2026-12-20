import assert from "node:assert/strict";
import { test } from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { SLOT3_PREVIEW } from "./slot3Identity.ts";
import { SLOT3_SWEEP, slot3Orders, slot3SweepHits } from "./slot3Rules.ts";

test("slot 3 sweep only hits its marked rectangle, including after turning", () => {
  const { length, halfWidth } = SLOT3_SWEEP;
  assert.equal(slot3SweepHits(halfWidth, length, 0), true);
  assert.equal(slot3SweepHits(halfWidth + 0.01, 2, 0), false);
  assert.equal(slot3SweepHits(0, length + 0.01, 0), false);
  assert.equal(slot3SweepHits(0, -0.01, 0), false);
  assert.equal(slot3SweepHits(4, -1.4, Math.PI / 2), true);
});

test("slot 3 adds a wave at phase two, then speeds up the finale at 15 percent", () => {
  assert.deepEqual([67, 66, 33, 32].map(hp => slot3Orders(hp, 100, 1).phase), [1, 2, 2, 3]);
  assert.equal(slot3Orders(16, 100, 1).enrage, false);
  assert.equal(slot3Orders(15, 100, 1).enrage, true);
  assert.ok(slot3Orders(15, 100, 1).rest < slot3Orders(16, 100, 1).rest);
  assert.deepEqual([1, 2, 3, 4].map(party => slot3Orders(50, 100, party).adds), [1, 1, 2, 2]);
});

test("slot 3 preview cannot be seeded, and scales from its proposed solo pool", () => {
  assert.equal(BOSSES[SLOT3_PREVIEW.id], undefined);
  assert.deepEqual(SLOT3_PREVIEW.rewards, []);
  assert.ok(BOSSES.bram.hp < SLOT3_PREVIEW.hp && SLOT3_PREVIEW.hp < BOSSES.boe.hp);
  assert.deepEqual([1, 2, 3, 4].map(n => bossHp(SLOT3_PREVIEW, n)), [660, 1056, 1452, 1848]);
});
