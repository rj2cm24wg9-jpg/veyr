import assert from "node:assert/strict";
import test from "node:test";
import { isWaylay, WAYLAY } from "./waylay.ts";

test("Waylay is restricted to the opted-in solo Kingdom Deserter", () => {
  assert.equal(isWaylay("1", true, "kd1", "deserter", "kingdom"), true);
  assert.equal(isWaylay(null, true, "kd1", "deserter", "kingdom"), false);
  assert.equal(isWaylay("0", true, "kd1", "deserter", "kingdom"), false);
  assert.equal(isWaylay("1", false, "kd1", "deserter", "kingdom"), false);
  assert.equal(isWaylay("1", true, "kd2", "deserter", "kingdom"), false);
  assert.equal(isWaylay("1", true, "kd1", "bandit", "kingdom"), false);
  assert.equal(isWaylay("1", true, "kd1", "deserter", "over"), false);
});

test("the blade fan locks early and leaves a recovery opening", () => {
  const { min, range, size, half, tell, trackUntil, recover } = WAYLAY.sweep;
  assert.ok(min < range && range <= size * 0.85 + 0.3);
  assert.ok(half > Math.PI / 4 && half + 0.3 < Math.PI / 2);
  assert.ok(tell * (1 - trackUntil) >= 0.9);
  assert.ok(recover > tell);
});
