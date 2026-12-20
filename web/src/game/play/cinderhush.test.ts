import { strict as assert } from "node:assert";
import { test } from "node:test";
import { emberSealUntil, isCinderhush } from "./cinderhush.ts";

test("Cinderhush is opt-in and specific to a single solo Wasteland ghost", () => {
  assert.equal(isCinderhush("1", true, "wg2", "ghost", "waste"), true);
  assert.equal(isCinderhush(null, true, "wg2", "ghost", "waste"), false);
  assert.equal(isCinderhush("0", true, "wg2", "ghost", "waste"), false);
  assert.equal(isCinderhush("1", false, "wg2", "ghost", "waste"), false);
  assert.equal(isCinderhush("1", true, "wg1", "ghost", "waste"), false);
  assert.equal(isCinderhush("1", true, "wg2", "zombie", "waste"), false);
  assert.equal(isCinderhush("1", true, "wg2", "ghost", "citadel"), false);
});

test("the curse seals Ember for four seconds unless invulnerable", () => {
  assert.equal(emberSealUntil(10, 0, 0), 14);
  assert.equal(emberSealUntil(10, 0, 0.1), 0);
  assert.equal(emberSealUntil(10, 15, 0), 15);
});
