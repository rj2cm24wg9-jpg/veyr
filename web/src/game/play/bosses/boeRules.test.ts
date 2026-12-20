import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { BOE_DEFENSE, boeEnraged, boePackSize, boePhase } from "./boeRules.ts";

test("Boe transitions at recovery without replacing a live attack or skipping a phase", () => {
  assert.equal(boePhase(1, 66, 100, true), 1);
  assert.equal(boePhase(1, 15, 100, false), 1);
  assert.equal(boePhase(1, 15, 100, true), 2);
  assert.equal(boePhase(2, 33, 100, true), 2);
  assert.equal(boePhase(2, 32, 100, true), 3);
  assert.equal(boePhase(3, 5, 100, true), 3);
});

test("Boe's final-phase enrage is relative to the party-scaled health pool", () => {
  const max = bossHp(BOSSES.boe, 4);
  assert.equal(boeEnraged(2, 1, max), false);
  assert.equal(boeEnraged(3, Math.floor(max * 0.15) + 1, max), false);
  assert.equal(boeEnraged(3, Math.floor(max * 0.15), max), true);
});

test("Boe's charge can be guarded, nip parried and red hazards cannot be guarded", () => {
  assert.deepEqual(BOE_DEFENSE, {
    charge: "block", nip: "parry", pounce: "dodge", pulse: "dodge", dive: "dodge", stick: "dodge",
  });
});

test("Boe caps pack pressure at two adds without replacing co-op health or unique rewards", () => {
  assert.deepEqual([1, 2, 3, 4].map(boePackSize), [1, 1, 2, 2]);
  assert.equal(bossHp(BOSSES.boe, 1), 720);
  assert.equal(bossHp(BOSSES.boe, 4), 2016);
  assert.equal(BOSSES.boe.rewards.find(([id]) => id === "mat_boe_fang")?.[1], 1);
});
