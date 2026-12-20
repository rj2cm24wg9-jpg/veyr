import assert from "node:assert/strict";
import test from "node:test";
import { DIRGE, isDirge } from "./dirge.ts";

test("Dirge is restricted to the opted-in solo Citadel Ghost", () => {
  assert.equal(isDirge("1", true, "cg1", "ghost", "citadel"), true);
  assert.equal(isDirge(null, true, "cg1", "ghost", "citadel"), false);
  assert.equal(isDirge("0", true, "cg1", "ghost", "citadel"), false);
  assert.equal(isDirge("1", false, "cg1", "ghost", "citadel"), false);
  assert.equal(isDirge("1", true, "cg2", "ghost", "citadel"), false);
  assert.equal(isDirge("1", true, "cg1", "skeleton", "citadel"), false);
  assert.equal(isDirge("1", true, "cg1", "ghost", "waste"), false);
});

test("the curse leaves clear ground, an escape warning, and a recovery window", () => {
  const { min, range, size, tell, active, recover, color, lingerColor } = DIRGE.curse;
  assert.ok(size + 0.3 < min && min < range);
  assert.ok(tell >= 1.25);
  assert.ok(active > tell);
  assert.ok(recover >= 1.5);
  assert.notEqual(color, lingerColor);
});
