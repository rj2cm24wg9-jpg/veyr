import assert from "node:assert/strict";
import test from "node:test";
import { WARD_PULSE, insideWardPulse, naveAttackAllowed } from "./citadelNaveGuardRules.ts";

const original = ["cleave", "sweep"];
const available = (kind: string, key: string, hp: number) =>
  [...original, WARD_PULSE.name].filter((attack) => naveAttackAllowed(kind, key, attack, hp / 380));

test("each inner-nave knight independently replaces Cleave at half HP", () => {
  for (const key of ["ck3", "ck4"]) {
    assert.deepEqual(available("undead_knight", key, 380), original);
    assert.deepEqual(available("undead_knight", key, 191), original);
    assert.deepEqual(available("undead_knight", key, 190), ["sweep", WARD_PULSE.name]);
    assert.deepEqual(available("undead_knight", key, 1), ["sweep", WARD_PULSE.name]);
  }
});

test("Bone Gate Watch, outer-nave knights and other kinds keep their own attacks", () => {
  for (const key of ["wk1", "wk2", "ck1", "ck2", ""]) {
    assert.deepEqual(available("undead_knight", key, 1), original);
  }
  for (const kind of ["keep_knight", "black_guard", "necromancer"]) {
    for (const key of ["ck3", "ck4"]) {
      assert.deepEqual(available(kind, key, 1), original);
    }
  }
  assert.equal(naveAttackAllowed("undead_knight", "wk1", "watch-line", 0.5), true);
});

test("the ward uses the exact warning radius without the normal circle padding", () => {
  assert.equal(insideWardPulse(0), true);
  assert.equal(insideWardPulse(WARD_PULSE.size - 0.01), true);
  assert.equal(insideWardPulse(WARD_PULSE.size), false);
  assert.equal(insideWardPulse(WARD_PULSE.size + 0.15), false);
});
