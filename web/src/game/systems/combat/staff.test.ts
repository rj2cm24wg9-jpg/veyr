import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS, RECIPES } from "../../data/items.ts";
import { EMBER_BASE, STAFF_TIERS, emberCast, emberDamage, staffTier } from "./staff.ts";

test("staff road: five tiers, each better than the last, levels rising, no staff casts as before", () => {
  assert.equal(STAFF_TIERS.length, 5);
  assert.deepEqual(STAFF_TIERS.map((s) => s.tier), [1, 2, 3, 4, 5]);
  for (let i = 1; i < STAFF_TIERS.length; i++) {
    const a = STAFF_TIERS[i - 1], b = STAFF_TIERS[i];
    assert.ok(b.power > a.power, b.id + " hotter");
    assert.ok(b.cost <= a.cost && b.cd <= a.cd, b.id + " never dearer or slower");
    assert.ok(b.level > a.level, b.id + " later");
  }
  // every staff casts at least as well as bare hands, and never for free
  for (const s of STAFF_TIERS) assert.ok(s.power >= EMBER_BASE.power && s.cost <= EMBER_BASE.cost && s.cost >= 6 && s.cd >= 0.4, s.id);
  assert.deepEqual(emberCast(null), EMBER_BASE);
  assert.deepEqual(emberCast("wpn_iron_sword"), EMBER_BASE);
  assert.equal(staffTier("wpn_fists"), null);
  assert.equal(emberDamage(1, null), 14, "bare hands: the old 14");
  assert.equal(emberDamage(1.2, "wpn_iron_sword"), Math.round(14 * 1.2));
  assert.equal(emberDamage(1, "wpn_grave_staff"), 28);
  assert.equal(emberDamage(1.6, "wpn_oak_staff"), Math.round(14 * 1.6 * 1.3), "talents and staff multiply");
});

test("staff road: every tier is a main-hand staff weapon with a recipe at its level", () => {
  for (const s of STAFF_TIERS) {
    const d = ITEMS[s.id];
    assert.ok(d, s.id + " is an item");
    assert.equal(d.kind, "weapon");
    assert.equal(d.family, "staff");
    assert.equal(d.slot, "main");
    const r = RECIPES.find((x) => x.out === s.id);
    assert.ok(r, s.id + " can be crafted");
    assert.equal(r!.level, s.level, s.id + " recipe level matches the tier");
    for (const i of r!.inputs) assert.ok(ITEMS[i.id], s.id + " input " + i.id);
  }
  // the first id is the one PR #83 reserved for the ash staff's held model
  assert.equal(STAFF_TIERS[0].id, "wpn_ash_staff");
  // staffs stay weak in melee: no staff out-hits a same-tier sword
  assert.ok(ITEMS.wpn_grave_staff.damage < ITEMS.wpn_grave_blade.damage);
});

test("Game.ts casts Ember through the staff rules and fixes the bolt's damage at the cast", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.match(src, /const cast = emberCast\(mainWeapon\(\)\.id\);/);
  assert.match(src, /P\.mana -= cast\.cost;/);
  assert.match(src, /P\.emberCd = cast\.cd;/);
  assert.match(src, /dmg: emberDamage\(tm\.ember, mainWeapon\(\)\.id\)/);
  assert.match(src, /const fireDmg = b\.dmg \?\? Math\.round\(14 \* tm\.ember\);/);
});
