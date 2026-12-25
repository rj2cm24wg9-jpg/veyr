import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bagItemLabel } from "./bagItemLabel.ts";

// Bag item buttons announced only the name; the stack count, equipped
// "E" and rarity border were visual-only.
test("bag item label carries count, equipped and rarity", () => {
  assert.equal(bagItemLabel({ name: "Flint", count: 1, equipped: false, rarity: "common" }), "Flint");
  assert.equal(bagItemLabel({ name: "Flint", count: 12, equipped: false, rarity: "common" }), "Flint ×12");
  assert.equal(bagItemLabel({ name: "Iron Sword", count: 1, equipped: true, rarity: "rare" }), "Iron Sword, rare, equipped");
  assert.equal(bagItemLabel({ name: "Draught", count: 3, equipped: false, rarity: "uncommon" }), "Draught ×3, uncommon");
});

test("bag grid uses the label", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("aria-label={bagItemLabel(i)}"), "bag item button still name-only");
  assert.ok(app.includes("title={bagItemLabel(i)}"), "bag item hover title does not share the spoken label");
});
