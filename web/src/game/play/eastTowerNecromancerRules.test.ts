import assert from "node:assert/strict";
import test from "node:test";
import { EAST_TOWER_PYRE, eastTowerAttackAllowed, insideEastTowerPyre } from "./eastTowerNecromancerRules.ts";

test("only the east-tower spawn switches to Cinder Pyre at or below 130 HP", () => {
  for (const hp of [260, 131, 130, 1]) {
    assert.equal(eastTowerAttackAllowed("wn1", "claw", hp / 260), true);
    assert.equal(eastTowerAttackAllowed("wn1", "soulfire", hp / 260), hp > 130);
    assert.equal(eastTowerAttackAllowed("wn1", EAST_TOWER_PYRE.name, hp / 260), hp <= 130);
  }
});

test("other necromancer spawns retain both original attacks at every phase", () => {
  const attacks = ["claw", "soulfire", EAST_TOWER_PYRE.name];
  for (const key of ["wn2", "wn3", "cn1", ""]) {
    for (const hp of [260, 130, 1]) {
      assert.deepEqual(attacks.filter((name) => eastTowerAttackAllowed(key, name, hp / 260)), ["claw", "soulfire"]);
    }
  }
});

test("Cinder Pyre strikes only inside the displayed target circle", () => {
  assert.equal(EAST_TOWER_PYRE.shape, 0);
  assert.equal(EAST_TOWER_PYRE.target, true);
  assert.equal(insideEastTowerPyre(0), true);
  assert.equal(insideEastTowerPyre(EAST_TOWER_PYRE.size - 0.01), true);
  assert.equal(insideEastTowerPyre(EAST_TOWER_PYRE.size), false);
  assert.equal(insideEastTowerPyre(EAST_TOWER_PYRE.size + 0.01), false);
});
