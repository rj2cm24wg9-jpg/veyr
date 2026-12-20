import assert from "node:assert/strict";
import test from "node:test";
import { FLINTFANG, isFlintfang } from "./flintfang.ts";

test("Flintfang replaces exactly one encounter only in an opted-in solo realm", () => {
  assert.equal(isFlintfang("1", true, "hw1", "blackwolf", "hunt"), true);
  assert.equal(isFlintfang(null, true, "hw1", "blackwolf", "hunt"), false);
  assert.equal(isFlintfang("0", true, "hw1", "blackwolf", "hunt"), false);
  assert.equal(isFlintfang("1", false, "hw1", "blackwolf", "hunt"), false);
  assert.equal(isFlintfang("1", true, "hw2", "blackwolf", "hunt"), false);
  assert.equal(isFlintfang("1", true, "hw1", "wolf", "hunt"), false);
  assert.equal(isFlintfang("1", true, "hw1", "blackwolf", "mine"), false);
});

test("Flintfang covers melee without a gap and leaves a longer opening after the pounce", () => {
  const { pounce, bite } = FLINTFANG;
  assert.ok(bite.range >= pounce.min);
  assert.ok(pounce.range > bite.range);
  assert.ok(pounce.tell > bite.tell);
  assert.ok(pounce.recover > bite.recover);
});
