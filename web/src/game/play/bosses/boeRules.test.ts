import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { boeDiveHits, boeDiveTracks, BOE_DEFENSE, boeEnraged, boePackSize, boePhase } from "./boeRules.ts";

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

test("Boe locks the dive after 40% of the warning and leaves the rim safe", () => {
  assert.equal(boeDiveTracks(0.399), true);
  assert.equal(boeDiveTracks(0.4), false);
  assert.equal(boeDiveTracks(1), false);
  assert.equal(boeDiveHits(0, -2.79), true);
  assert.equal(boeDiveHits(2.8, 0), false);
  assert.equal(boeDiveHits(-2, 2), false);
});

test("Boe #5 exceeds Bram #2 and Cookie #1 in durability for every party size", () => {
  for (const n of [1, 2, 3, 4]) {
    assert.ok(bossHp(BOSSES.boe, n) > bossHp(BOSSES.bram, n));
    assert.ok(bossHp(BOSSES.bram, n) > bossHp(BOSSES.cookie, n));
  }
});
