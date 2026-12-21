import assert from "node:assert/strict";
import test from "node:test";
import { GLOAMSPOKE_ITEMS } from "./gloamspoke-items.ts";
test("gloamspoke item proposal shape", () => {
  assert.ok(GLOAMSPOKE_ITEMS.length >= 3);
  const seen = new Set();
  for (const it of GLOAMSPOKE_ITEMS) {
    assert.ok(it.id.startsWith("gloamspoke_"), it.id);
    assert.ok(!seen.has(it.id)); seen.add(it.id);
    assert.ok(it.name.length > 0);
    assert.ok(Number.isInteger(it.tier) && it.tier >= 1 && it.tier <= 15);
    assert.ok(it.slot.length > 0);
    assert.ok(it.statBonus > 0);
    assert.equal(it.proposal, true);
  }
});
