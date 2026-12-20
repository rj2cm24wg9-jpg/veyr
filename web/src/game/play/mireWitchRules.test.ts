import test from "node:test";
import assert from "node:assert/strict";
import { inWitchCircle, witchAttackAllowed, WITCH_POOL } from "./mireWitchRules.ts";

test("Mire Witch exchanges the ranged hex for a pool at half health, retaining the melee claw", () => {
  for (const hp of [1, 0.501, 0.5, 0.01]) {
    assert.equal(witchAttackAllowed("claw", hp), true);
    assert.equal(witchAttackAllowed("hex", hp), hp > 0.5);
    assert.equal(witchAttackAllowed(WITCH_POOL.name, hp), hp <= 0.5);
  }
});

test("Mire Witch ground spells hit the marked circle with no invisible outer margin", () => {
  const r = WITCH_POOL.size;
  assert.equal(inWitchCircle(0, 0, r), true);
  assert.equal(inWitchCircle(0, r, r), true);
  assert.equal(inWitchCircle(0, r + 0.01, r), false);
  assert.equal(inWitchCircle(r * 0.8, r * 0.8, r), false);
});
