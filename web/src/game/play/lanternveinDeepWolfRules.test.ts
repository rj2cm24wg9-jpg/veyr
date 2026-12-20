import assert from "node:assert/strict";
import { test } from "node:test";
import { CAVE_SNAP, deepWolfAttackAllowed, insideCaveSnap } from "./lanternveinDeepWolfRules.ts";

test("mn3 replaces only Rend at exactly 40 of 80 HP", () => {
  for (const hp of [80, 41, 40, 1]) {
    const allowed = (attack: string) => deepWolfAttackAllowed("blackwolf", "mn3", attack, hp / 80);
    assert.equal(allowed("rend"), hp > 40);
    assert.equal(allowed(CAVE_SNAP.name), hp <= 40);
    assert.equal(allowed("pounce"), true);
    assert.equal(allowed("bite"), true);
  }
});

test("other wolf keys and kinds never get Cave Snap or lose Rend", () => {
  for (const key of ["mn1", "mn2", "hw1", "hw2", "hw3", "hw4", "hw5", "hw6", ""]) {
    assert.equal(deepWolfAttackAllowed("blackwolf", key, CAVE_SNAP.name, 0.25), false);
    assert.equal(deepWolfAttackAllowed("blackwolf", key, "rend", 0.25), true);
  }
  for (const kind of ["wolf", "kennel_hound", "undead_knight"]) {
    assert.equal(deepWolfAttackAllowed(kind, "mn3", CAVE_SNAP.name, 0.25), false);
    assert.equal(deepWolfAttackAllowed(kind, "mn3", "rend", 0.25), true);
  }
});

test("Cave Snap hits up to the rendered radius and both cone edges, but not beyond", () => {
  const { size, half } = CAVE_SNAP;
  assert.equal(insideCaveSnap(size, half), true);
  assert.equal(insideCaveSnap(size, -half), true);
  assert.equal(insideCaveSnap(size + 0.001, 0), false);
  assert.equal(insideCaveSnap(size / 2, half + 0.001), false);
  assert.equal(insideCaveSnap(size / 2, -half - 0.001), false);
  assert.equal(insideCaveSnap(size / 2, Math.PI), false);
});
