import assert from "node:assert/strict";
import test from "node:test";
import { THRONE_GUARD_PROPOSAL, selectThroneGuardAttack } from "./throneGuardRules.ts";

const cleave = { name: "cleave", tell: 0.9, dmg: 32, shape: 2, range: 3.6, recover: 1.2 };
const amberCleave = { ...cleave, ...THRONE_GUARD_PROPOSAL.cleave };

test("only kk4 uses the amber cleave at or below half HP", () => {
  assert.equal(selectThroneGuardAttack(cleave, amberCleave, "kk4", 131, 260), cleave);
  assert.equal(selectThroneGuardAttack(cleave, amberCleave, "kk4", 130, 260), amberCleave);
  assert.equal(selectThroneGuardAttack(cleave, amberCleave, "kk4", 1, 260), amberCleave);
  for (const key of ["kk1", "kk2", "kk3"]) {
    assert.equal(selectThroneGuardAttack(cleave, amberCleave, key, 130, 260), cleave);
  }
});

test("the cleave keeps its identity and hit; the original or Captain sweep passes through", () => {
  const sweep = { ...cleave, name: "sweep" };
  const captainSweep = { ...sweep, tell: 1.1, color: 0x65c6ff };
  assert.equal(selectThroneGuardAttack(sweep, amberCleave, "kk4", 130, 260), sweep);
  assert.equal(selectThroneGuardAttack(captainSweep, amberCleave, "kk1", 130, 260), captainSweep);
  assert.equal(selectThroneGuardAttack(null, amberCleave, "kk4", 130, 260), null);
  assert.deepEqual(amberCleave, { ...cleave, tell: 1.2, color: 0xffd269 });
});
