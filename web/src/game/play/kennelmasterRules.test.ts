import assert from "node:assert/strict";
import test from "node:test";
import { KENNELMASTER_PROPOSAL, selectKennelmasterAttack } from "./kennelmasterRules.ts";

const slam = { name: "slam", tell: 1, dmg: 22, shape: 0, size: 2.8, recover: 1.3, ground: true };
const proposal = { ...slam, ...KENNELMASTER_PROPOSAL.slam };

test("only the Kennelmaster's slam changes at or below half HP", () => {
  assert.equal(selectKennelmasterAttack(slam, proposal, "knm", 211, 420), slam);
  assert.equal(selectKennelmasterAttack(slam, proposal, "knm", 210, 420), proposal);
  assert.equal(selectKennelmasterAttack(slam, proposal, "knm", 1, 420), proposal);
  assert.equal(selectKennelmasterAttack(slam, proposal, "kn1", 210, 420), slam);
});

test("the proposed tell preserves the slam identity, damage, hit region and recovery", () => {
  const whip = { ...slam, name: "whip" };
  assert.equal(selectKennelmasterAttack(whip, proposal, "knm", 210, 420), whip);
  assert.equal(selectKennelmasterAttack(null, proposal, "knm", 210, 420), null);
  assert.deepEqual(proposal, { ...slam, tell: 1.35, color: 0xbe82ff });
});
