import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVEL_CAP, levelUnlocks, levelUpLine } from "./progression.ts";
import { RECIPES } from "./items.ts";
import { ZONES } from "./zones.ts";

const lands = Object.values(ZONES);

test("every deep land opens on a level the banner can announce", () => {
  for (const id of ["sump", "wyrm", "heart"] as const) {
    const z = ZONES[id];
    assert.ok(z.level > 1 && z.level <= LEVEL_CAP, `${id} at ${z.level}`);
    assert.ok(levelUnlocks(z.level, RECIPES, lands).lands.includes(z.name), id);
  }
});

test("recipe unlocks are counted at the level they open, and every one is counted once", () => {
  let total = 0;
  for (let l = 1; l <= LEVEL_CAP; l++) total += levelUnlocks(l, RECIPES, lands).recipes;
  assert.equal(total, RECIPES.filter((r) => (r.level ?? 1) <= LEVEL_CAP).length);
  assert.ok(levelUnlocks(22, RECIPES, lands).recipes + levelUnlocks(32, RECIPES, lands).recipes + levelUnlocks(45, RECIPES, lands).recipes > 0, "the deep tiers bring recipes with them");
});

test("the banner line keeps stats first and names what opened", () => {
  assert.equal(levelUpLine(300, 120, false, { recipes: 0, lands: [] }), "Health 300 · Stamina 120");
  assert.equal(
    levelUpLine(300, 120, true, { recipes: 2, lands: ["The Drowned Forge"] }),
    "Health 300 · Stamina 120 · A talent point to spend in the journal · 2 new recipes to craft · The Drowned Forge is within reach",
  );
  assert.equal(levelUpLine(1, 1, false, { recipes: 1, lands: [] }), "Health 1 · Stamina 1 · A new recipe to craft");
});
