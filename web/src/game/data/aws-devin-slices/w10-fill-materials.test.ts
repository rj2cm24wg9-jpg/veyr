import assert from "node:assert/strict";
import test from "node:test";
import { W10_FILL_MATERIALS } from "./w10-fill-materials.ts";
test("w10 fill material proposal shape", () => {
  assert.ok(W10_FILL_MATERIALS.length >= 4);
  const seen = new Set();
  for (let i = 0; i < W10_FILL_MATERIALS.length; i++) {
    const m = W10_FILL_MATERIALS[i];
    assert.ok(m.id.startsWith("fill_"), m.id);
    assert.ok(!seen.has(m.id)); seen.add(m.id);
    assert.ok(m.name.length > 0);
    assert.ok(m.hardness > 0);
    assert.ok(Number.isInteger(m.stackLimit) && m.stackLimit > 0);
    assert.ok(m.digSeconds > 0);
    assert.equal(m.proposal, true);
    if (i > 0) assert.ok(m.hardness >= W10_FILL_MATERIALS[i-1].hardness);
  }
});
