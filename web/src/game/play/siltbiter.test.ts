import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isSiltbiter, sappedStamina } from "./siltbiter.ts";

test("Siltbiter is opt-in, solo, and specific to the existing mc2 Mire crocodile", () => {
  assert.equal(isSiltbiter("1", true, "mc2", "croc", "mire"), true);
  assert.equal(isSiltbiter(null, true, "mc2", "croc", "mire"), false);
  assert.equal(isSiltbiter("0", true, "mc2", "croc", "mire"), false);
  assert.equal(isSiltbiter("1", false, "mc2", "croc", "mire"), false);
  assert.equal(isSiltbiter("1", true, "mc1", "croc", "mire"), false);
  assert.equal(isSiltbiter("1", true, "mc2", "drowned", "mire"), false);
  assert.equal(isSiltbiter("1", true, "mc2", "croc", "kingdom"), false);
});

test("a landed bite spends 35 stamina, floors at zero and respects invulnerability", () => {
  assert.equal(sappedStamina(100, 0), 65);
  assert.equal(sappedStamina(10, 0), 0);
  assert.equal(sappedStamina(0, 0), 0);
  assert.equal(sappedStamina(80, 0.1), 80);
});
