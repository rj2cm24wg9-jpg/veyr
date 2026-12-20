import test from "node:test";
import assert from "node:assert/strict";
import { countLabel } from "./countLabel.ts";

// Counts in App.tsx were always plural: "1 recipes undiscovered",
// "1 hidden caches opened", "1 crowns".
test("count label agrees in number", () => {
  assert.equal(countLabel(1, "recipe"), "1 recipe");
  assert.equal(countLabel(2, "recipe"), "2 recipes");
  assert.equal(countLabel(0, "recipe"), "0 recipes");
  assert.equal(countLabel(1, "hidden cache"), "1 hidden cache");
  assert.equal(countLabel(3, "hidden cache"), "3 hidden caches");
  assert.equal(countLabel(1, "rune stone"), "1 rune stone");
  assert.equal(countLabel(1, "crown"), "1 crown");
  assert.equal(countLabel(12, "crown"), "12 crowns");
});
