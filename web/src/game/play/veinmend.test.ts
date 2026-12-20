import assert from "node:assert/strict";
import test from "node:test";
import { canMend, isVeinmend, VEINMEND } from "./veinmend.ts";

test("Veinmend replaces only the opted-in solo wolf in Lanternvein", () => {
  assert.equal(isVeinmend("1", true, "mn1", "blackwolf", "mine"), true);
  assert.equal(isVeinmend(null, true, "mn1", "blackwolf", "mine"), false);
  assert.equal(isVeinmend("0", true, "mn1", "blackwolf", "mine"), false);
  assert.equal(isVeinmend("1", false, "mn1", "blackwolf", "mine"), false);
  assert.equal(isVeinmend("1", true, "mn2", "blackwolf", "mine"), false);
  assert.equal(isVeinmend("1", true, "mn1", "wolf", "mine"), false);
  assert.equal(isVeinmend("1", true, "mn1", "blackwolf", "hunt"), false);
});

test("the heal requires a full heal's worth of missing HP on a living wolf", () => {
  const { hp, mend } = VEINMEND;
  assert.equal(canMend(hp, hp, mend.heal), false);
  assert.equal(canMend(hp - mend.heal + 1, hp, mend.heal), false);
  assert.equal(canMend(hp - mend.heal, hp, mend.heal), true);
  assert.equal(canMend(1, hp, mend.heal), true);
  assert.equal(canMend(0, hp, mend.heal), false);
});
