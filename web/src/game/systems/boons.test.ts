import assert from "node:assert/strict";
import { test } from "node:test";
import { BOONS, MEAL_BOONS, boonEffects, boonOfFood, eatBoon, readBoon, tickBoon } from "./boons.ts";
import { FOODS } from "./hunger.ts";
import { readFileSync } from "node:fs";

test("SURV-01: every boon dish is a real food item, and plain staples carry none", () => {
  const items = readFileSync(new URL("../data/items.ts", import.meta.url), "utf8");
  for (const id of Object.keys(MEAL_BOONS)) assert.match(items, new RegExp(`food\\("${id}"`), id + " is a food item");
  for (const id of ["cons_bread", "cons_roast", "cons_home_flatbread", "mat_meat", "mat_wheat"]) assert.equal(boonOfFood(id), null, id);
  for (const id of Object.keys(FOODS)) if (FOODS[id].kind === "meal") assert.ok(boonOfFood(id), "every hearty meal in the hunger table leaves a boon: " + id);
});

test("SURV-01: boons are modest, and each one helps a different kind of trip", () => {
  for (const b of Object.values(BOONS)) {
    assert.ok(b.mins >= 5 && b.mins <= 20, b.id + " lasts minutes, not hours");
    const e = boonEffects({ id: b.id, left: 1 });
    assert.ok(e.stamRegen <= 1.3 && e.hpRegen <= 1.5 && e.guard >= 0.9 && e.drain >= 0.6, b.id + " is not a combat trivialiser");
  }
  const kinds = Object.values(BOONS).map((b) => JSON.stringify(boonEffects({ id: b.id, left: 1 })));
  assert.equal(new Set(kinds).size, kinds.length, "no two boons do the same thing");
});

test("SURV-01: one boon at a time; a new meal replaces it, a staple leaves it running", () => {
  let s = eatBoon(null, "cons_stew");
  assert.deepEqual(s, { id: "hearty", left: 600 });
  s = tickBoon(s, 100);
  assert.equal(s?.left, 500);
  assert.deepEqual(eatBoon(s, "cons_bread"), s, "bread keeps the stew's boon");
  assert.deepEqual(eatBoon(s, "cons_jerky"), { id: "trail", left: 900 }, "jerky replaces it");
  assert.deepEqual(eatBoon(s, "cons_stew"), { id: "hearty", left: 600 }, "the same dish starts it afresh, not stacked");
  assert.equal(tickBoon(s, 500), null, "it runs out");
  assert.deepEqual(boonEffects(null), { stamRegen: 1, hpRegen: 1, guard: 1, drain: 1 });
  assert.deepEqual(boonEffects({ id: "hearthkept", left: 5 }), { stamRegen: 1.15, hpRegen: 1.25, guard: 0.92, drain: 1 });
});

test("SURV-01: a saved boon is read back safely", () => {
  assert.deepEqual(readBoon({ id: "stout", left: 120 }), { id: "stout", left: 120 });
  assert.deepEqual(readBoon({ id: "stout", left: 1e9 }), { id: "stout", left: 600 }, "never longer than the boon lasts");
  for (const bad of [null, 3, "x", { id: "godmode", left: 50 }, { id: "stout", left: -1 }, { id: "stout", left: NaN }, { id: "toString", left: 5 }]) assert.equal(readBoon(bad), null);
});
