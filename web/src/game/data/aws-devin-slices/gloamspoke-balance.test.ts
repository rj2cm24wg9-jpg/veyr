import assert from "node:assert/strict";
import test from "node:test";
import { GLOAMSPOKE_BALANCE } from "./gloamspoke-balance.ts";
test("gloamspoke balance proposal shape", () => {
  const b = GLOAMSPOKE_BALANCE;
  assert.equal(b.id, "gloamspoke");
  assert.equal(b.proposal, true);
  assert.ok(b.soloHp > 0);
  assert.ok(b.coopHpPerExtraPlayer > 0 && b.coopHpPerExtraPlayer < b.soloHp);
  assert.ok(b.phases.length >= 2);
  assert.equal(b.phases[0].hpFraction, 1);
  for (let i = 0; i < b.phases.length; i++) {
    const p = b.phases[i];
    assert.ok(p.name.length > 0);
    assert.ok(p.hpFraction > 0 && p.hpFraction <= 1);
    assert.ok(p.damageMultiplier >= 1 && p.damageMultiplier <= 2);
    assert.ok(p.speedMultiplier >= 0.5 && p.speedMultiplier <= 1.5);
    if (i > 0) assert.ok(p.hpFraction < b.phases[i-1].hpFraction);
  }
});
