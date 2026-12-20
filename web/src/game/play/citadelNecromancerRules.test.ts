import assert from "node:assert/strict";
import test from "node:test";
import { CITADEL_NECROMANCER_PROPOSAL, selectCitadelNecromancerAttack } from "./citadelNecromancerRules.ts";

const soulfire = { name: "soulfire", tell: 0.85, dmg: 36, shape: 0, size: 2.8, recover: 0.8, ground: true, target: true };
const violetSoulfire = { ...soulfire, ...CITADEL_NECROMANCER_PROPOSAL.soulfire };

test("only cn1 uses the violet soulfire and only below half HP", () => {
  assert.equal(selectCitadelNecromancerAttack(soulfire, violetSoulfire, "cn1", 131, 260), soulfire);
  assert.equal(selectCitadelNecromancerAttack(soulfire, violetSoulfire, "cn1", 130, 260), soulfire);
  assert.equal(selectCitadelNecromancerAttack(soulfire, violetSoulfire, "cn1", 129, 260), violetSoulfire);
  for (const key of ["wn1", "wn2", "wn3"]) {
    assert.equal(selectCitadelNecromancerAttack(soulfire, violetSoulfire, key, 129, 260), soulfire);
  }
});

test("the variant preserves the cast's identity, hit and targeting, without changing other moves", () => {
  const claw = { ...soulfire, name: "claw" };
  const towerPyre = { ...soulfire, name: "cinder-pyre" };
  assert.equal(selectCitadelNecromancerAttack(claw, violetSoulfire, "cn1", 129, 260), claw);
  assert.equal(selectCitadelNecromancerAttack(towerPyre, violetSoulfire, "wn1", 129, 260), towerPyre);
  assert.equal(selectCitadelNecromancerAttack(null, violetSoulfire, "cn1", 129, 260), null);
  assert.deepEqual(violetSoulfire, { ...soulfire, tell: 1.25, color: 0xc491ff });
});
