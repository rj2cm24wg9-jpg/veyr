import test from "node:test";
import assert from "node:assert/strict";
import { doing } from "./doing.ts";

// What others are told a player is doing comes only from the action and its length, which is all that is sent.
test("each job is named by the length Game gives it", () => {
  for (const s of [1.2, 0.9, 0.68]) assert.equal(doing("gather", s), "Chopping"); // the three axe tiers
  assert.equal(doing("gather", 0.7), "Mining");
  for (const s of [0.62, 0.53, 0.5]) assert.equal(doing("gather", s), "Gathering"); // by hand, with or without the forage mark
  for (const s of [1.1, 3.3, 4.3]) assert.equal(doing("gather", s), "Tending"); // a revive or a kill being dressed
});

test("fighting, moving and standing still are not jobs", () => {
  for (const a of ["none", "light1", "heavy", "dodge", "cast", "dead", "hurt"]) assert.equal(doing(a, 0.7), "");
});
