import assert from "node:assert/strict";
import test from "node:test";
import { ARMOURY_CAPTAIN_PROPOSAL, selectCaptainAttack } from "./keepKnightRules.ts";

const sweep = { name: "sweep", tell: 0.75, dmg: 26, size: 3.6, recover: 1 };
const proposal = { ...sweep, ...ARMOURY_CAPTAIN_PROPOSAL.sweep };

test("only the Armoury Captain's sweep changes at or below half HP", () => {
  assert.equal(selectCaptainAttack(sweep, proposal, "kk1", 131, 260), sweep);
  assert.equal(selectCaptainAttack(sweep, proposal, "kk1", 130, 260), proposal);
  assert.equal(selectCaptainAttack(sweep, proposal, "kk1", 1, 260), proposal);
  for (const key of ["kk2", "kk3", "kk4", ""]) {
    assert.equal(selectCaptainAttack(sweep, proposal, key, 130, 260), sweep);
  }
});

test("the proposal keeps the sweep identity and kit apart from its telegraph", () => {
  const cleave = { ...sweep, name: "cleave" };
  assert.equal(selectCaptainAttack(cleave, proposal, "kk1", 130, 260), cleave);
  assert.equal(selectCaptainAttack(null, proposal, "kk1", 130, 260), null);
  assert.deepEqual(proposal, { ...sweep, tell: 1.1, color: 0x65c6ff });
});
