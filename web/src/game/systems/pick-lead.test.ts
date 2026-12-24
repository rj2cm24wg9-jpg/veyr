import { test } from "node:test";
import assert from "node:assert/strict";
import { CACHES } from "../data/world.ts";
import { PICK_RECIPE, pickCard, pickNext, pickStep } from "./pick-lead.ts";

const bag = (have: Record<string, number>) => (id: string) => have[id] ?? 0;
const chest = Object.fromEntries(CACHES.chest);

test("from what the chest holds: flint, then one more wood, then the bench, then stone", () => {
  const at = (have: Record<string, number>, hasPick = false) => pickStep({ hasPick, count: bag(have) });
  assert.equal(at(chest), "flint");
  assert.equal(at({ ...chest, mat_flint: 3 }), "wood");
  assert.equal(at({ mat_flint: 3, mat_wood: 2 }), "fibre");
  assert.equal(at({ mat_flint: 3, mat_wood: 2, mat_fibre: 2 }), "make");
  assert.equal(at({}, true), "stone");
  assert.equal(at({ mat_stone: 1 }, true), null);
  assert.deepEqual(PICK_RECIPE.inputs.map((i) => i.id), ["mat_flint", "mat_wood", "mat_fibre"]);
});

test("the trail starts after the chest, once, and ends with the first stone", () => {
  const v = { ember: true, level: 1, chest: true, hasPick: false, count: bag({}) };
  assert.equal(pickNext("", v), "read");
  for (const off of [{ chest: false }, { ember: false }, { level: 9 }, { hasPick: true }]) assert.equal(pickNext("", { ...v, ...off }), "");
  assert.equal(pickNext("read", v), "read");
  assert.equal(pickNext("read", { ...v, hasPick: true, count: bag({ mat_stone: 2 }) }), "done");
  assert.equal(pickNext("over", v), "over");
});

test("the card counts what is carried and changes at the bench", () => {
  assert.match(pickCard("read", { hasPick: false, count: bag({ mat_flint: 1 }) }, false)!.sub, /1 of 3/);
  const all = { hasPick: false, count: bag({ mat_flint: 3, mat_wood: 2, mat_fibre: 1 }) };
  assert.notEqual(pickCard("read", all, true)!.sub, pickCard("read", all, false)!.sub);
  assert.equal(pickCard("over", all, false), null);
  // where the ground can be dug, the trail says so; in a shared realm it does not
  const picked = { hasPick: true, count: () => 0 };
  assert.match(pickCard("read", picked, false, true)!.sub, /dig down/);
  assert.doesNotMatch(pickCard("read", picked, false)!.sub, /dig/);
});
