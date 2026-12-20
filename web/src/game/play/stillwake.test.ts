import assert from "node:assert/strict";
import { test } from "node:test";
import { brokeStillness, isStillwake, STILLWAKE } from "./stillwake.ts";

test("Stillwake only replaces the exact opted-in solo Wasteland zombie", () => {
  assert.equal(isStillwake("1", true, "wz1", "zombie", "waste"), true);
  assert.equal(isStillwake(null, true, "wz1", "zombie", "waste"), false);
  assert.equal(isStillwake("true", true, "wz1", "zombie", "waste"), false);
  assert.equal(isStillwake("1", false, "wz1", "zombie", "waste"), false);
  assert.equal(isStillwake("1", true, "wz2", "zombie", "waste"), false);
  assert.equal(isStillwake("1", true, "wz1", "skeleton", "waste"), false);
  assert.equal(isStillwake("1", true, "wz1", "zombie", "citadel"), false);
});

test("small movements are tolerated and returning to the starting point does not hide a breach", () => {
  assert.equal(brokeStillness(false, 0, 0), false);
  assert.equal(brokeStillness(false, 0, STILLWAKE.listen.threshold), false);
  const crossed = brokeStillness(false, -0.5, 0.5);
  assert.equal(crossed, true);
  assert.equal(brokeStillness(crossed, 0, 0), true);
});
