import assert from "node:assert/strict";
import test from "node:test";
import { REEDSHANK_ITEMS } from "./reedshank-items.ts";
test("reedshank item proposal shape", () => {
  assert.ok(REEDSHANK_ITEMS.length >= 3);
  const seen = new Set();
  for (const it of REEDSHANK_ITEMS) {
    assert.ok(it.id.startsWith("reedshank_"), it.id);
    assert.ok(!seen.has(it.id)); seen.add(it.id);
    assert.ok(it.name.length > 0);
    assert.ok(Number.isInteger(it.tier) && it.tier >= 1 && it.tier <= 15);
    assert.ok(it.slot.length > 0);
    assert.ok(it.statBonus > 0);
    assert.equal(it.proposal, true);
  }
});
