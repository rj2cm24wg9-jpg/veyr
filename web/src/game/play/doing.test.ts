import test from "node:test";
import assert from "node:assert/strict";
import { doing, gotUp, tagSays } from "./doing.ts";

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

// The one shared step a partner can be watched through from what is sent: down, tended, up again, then nothing.
test("the tag asks for help while they are down, says so when they rise, and then settles", () => {
  assert.equal(tagSays(true, 0, 0, ""), "Needs help");
  assert.equal(tagSays(true, 2, 1, "Mining"), "Needs help"); // down comes before anything older
  assert.equal(tagSays(false, 2.5, 0, ""), "Up again");
  assert.equal(tagSays(false, 0, 1, "Tending"), "Tending");
  assert.equal(tagSays(false, 0, 0, "Tending"), "");
});

test("rising where they fell is being helped up; waking somewhere else is not", () => {
  assert.equal(gotUp(10, 5, 10.4, 5.2), true);
  assert.equal(gotUp(10, 5, 0, -6), false);
  assert.equal(gotUp(null, null, 10, 5), false); // never seen down
});
