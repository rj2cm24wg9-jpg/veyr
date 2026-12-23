import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES } from "../game/data/items.ts";
import { BASE_SOLO_ONLY, baseCraftLock, baseStationNeed } from "../game/systems/base-craft.ts";
import { emptyHomestead } from "../game/systems/homestead.ts";
import { CRAFT_CATS, craftCategory, craftableTimes, craftLockNote } from "./craftCategory.ts";

test("every category icon is a real item", () => {
  for (const [, , icon] of CRAFT_CATS) if (icon) assert.ok(PLAY_ITEMS[icon], icon);
});

test("every recipe, field and homestead, lands in a named category", () => {
  const named = new Set(CRAFT_CATS.map(([c]) => c));
  for (const r of [...RECIPES, ...BASE_RECIPES]) {
    assert.ok(PLAY_ITEMS[r.out], r.id);
    assert.ok(named.has(craftCategory(r.out)), r.id);
  }
});

test("picks are tools, swords are weapons", () => {
  assert.equal(craftCategory("wpn_stone_pick"), "tools");
  assert.equal(craftCategory("wpn_stone_knife"), "weapons");
  assert.equal(craftCategory("cons_bandage"), "consumables");
  assert.equal(craftCategory("mat_steel"), "materials");
  assert.equal(craftCategory("arm_home_buckler"), "armour");
});

test("craftable times is the scarcest material", () => {
  assert.equal(craftableTimes([{ n: 2, have: 5 }, { n: 1, have: 1 }]), 1);
  assert.equal(craftableTimes([{ n: 2, have: 8 }, { n: 1, have: 9 }]), 4);
  assert.equal(craftableTimes([{ n: 2, have: 1 }]), 0);
  assert.equal(craftableTimes([]), 0);
});

test("a locked homestead recipe gives each reason once", () => {
  const spear = BASE_RECIPES.find((r) => r.id === "recipe_home_ember_spear")!;
  const at = (level: number, solo = true) => ({ stationLock: baseCraftLock(spear, emptyHomestead(), { zone: "over", x: 0, z: 0, level }, solo) ?? undefined, locked: level < 8, level: 8 });
  const station = baseStationNeed(spear);
  // too low a level: the "Unlocks at level 8" line says it, so the row is free to name the station
  assert.equal(at(7).stationLock, "Unlocks at level 8");
  assert.equal(craftLockNote(at(7)), null);
  // right level, no station: the row says what is required; beside "Needs <station>" it would only repeat
  assert.equal(craftLockNote(at(8)), `Requires ${station}`);
  assert.equal(craftLockNote(at(8), station), null);
  // a reason the other lines do not give is always kept
  assert.equal(craftLockNote(at(7, false), station), BASE_SOLO_ONLY);
  assert.equal(craftLockNote({ locked: true, level: 5 }), null);
});
