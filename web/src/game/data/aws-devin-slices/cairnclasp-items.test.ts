import assert from "node:assert/strict";
import test from "node:test";
import { CAIRNCLASP_ITEMS } from "./cairnclasp-items.ts";
test("cairnclasp item proposal shape", () => {
  assert.ok(CAIRNCLASP_ITEMS.length >= 3);
  const seen = new Set();
  for (const it of CAIRNCLASP_ITEMS) {
    assert.ok(it.id.startsWith("cairnclasp_"), it.id);
    assert.ok(!seen.has(it.id)); seen.add(it.id);
    assert.ok(it.name.length > 0);
    assert.ok(Number.isInteger(it.tier) && it.tier >= 1 && it.tier <= 15);
    assert.ok(it.slot.length > 0);
    assert.ok(it.statBonus > 0);
    assert.equal(it.proposal, true);
  }
});
