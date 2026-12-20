import assert from "node:assert/strict";
import test from "node:test";
import { WEST_BLACKWOOD_BOAR_PROPOSAL, selectWestBlackwoodBoarAttack } from "./westBlackwoodBoarRules.ts";

const charge = { name: "charge", tell: 0.8, dmg: 14, shape: 2, size: 8, lunge: 11, recover: 1.2, body: true };
const violetCharge = { ...charge, ...WEST_BLACKWOOD_BOAR_PROPOSAL.charge };

test("only hb3 uses the violet charge, strictly below half health", () => {
  assert.equal(selectWestBlackwoodBoarAttack(charge, violetCharge, "hb3", 36, 70), charge);
  assert.equal(selectWestBlackwoodBoarAttack(charge, violetCharge, "hb3", 35, 70), charge);
  assert.equal(selectWestBlackwoodBoarAttack(charge, violetCharge, "hb3", 34, 70), violetCharge);
  for (const key of ["hb1", "hb2", ""]) {
    assert.equal(selectWestBlackwoodBoarAttack(charge, violetCharge, key, 34, 70), charge);
  }
});

test("gore passes through and the violet charge changes only the tell and color", () => {
  const gore = { ...charge, name: "gore" };
  assert.equal(selectWestBlackwoodBoarAttack(gore, violetCharge, "hb3", 34, 70), gore);
  assert.equal(selectWestBlackwoodBoarAttack(null, violetCharge, "hb3", 34, 70), null);
  assert.deepEqual(violetCharge, { ...charge, tell: 1.15, color: 0xbd7afa });
});
