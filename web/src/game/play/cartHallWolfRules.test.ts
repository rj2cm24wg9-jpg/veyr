import assert from "node:assert/strict";
import test from "node:test";
import { CART_HALL_WOLF_PROPOSAL, selectCartHallWolfAttack } from "./cartHallWolfRules.ts";

const pounce = { name: "pounce", tell: 0.55, dmg: 17, shape: 2, size: 5.4, lunge: 12, recover: 0.8, body: true };
const bluePounce = { ...pounce, ...CART_HALL_WOLF_PROPOSAL.pounce };

test("only mn2 uses the blue pounce, strictly below half health", () => {
  assert.equal(selectCartHallWolfAttack(pounce, bluePounce, "mn2", 41, 80), pounce);
  assert.equal(selectCartHallWolfAttack(pounce, bluePounce, "mn2", 40, 80), pounce);
  assert.equal(selectCartHallWolfAttack(pounce, bluePounce, "mn2", 39, 80), bluePounce);
  for (const key of ["mn1", "mn3", "hw1", "w6"]) {
    assert.equal(selectCartHallWolfAttack(pounce, bluePounce, key, 39, 80), pounce);
  }
});

test("other attacks pass through and the blue pounce changes only tell and color", () => {
  for (const name of ["bite", "rend", "cave-snap", "mend"]) {
    const attack = { ...pounce, name };
    assert.equal(selectCartHallWolfAttack(attack, bluePounce, "mn2", 39, 80), attack);
  }
  assert.equal(selectCartHallWolfAttack(null, bluePounce, "mn2", 39, 80), null);
  assert.deepEqual(bluePounce, { ...pounce, tell: 0.9, color: 0x79baff });
});
