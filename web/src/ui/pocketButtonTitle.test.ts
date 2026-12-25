import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hotbarCount } from "./hotbarCount.ts";
import { pocketButtonTitle } from "./pocketButtonTitle.ts";

// Pocket buttons spoke a name and showed no tooltip. The title names the
// item, the count and equipped or last-one state. A blank pocket says so.
// The spoken name stays bagItemLabel; this is the hover text only.

test("a pocket title names the item and the count, including one", () => {
  assert.equal(pocketButtonTitle({ name: "Flint", count: 1 }), "Flint \u00d71");
  assert.equal(pocketButtonTitle({ name: "Flint", count: 12 }), "Flint \u00d712");
  assert.equal(pocketButtonTitle({ name: "Oak Log", count: 99, kind: "mat", rarity: "common", equipped: false }), "Oak Log \u00d799");
  assert.equal(pocketButtonTitle({ name: "Draught", count: 3, kind: "consumable", rarity: "common" }), "Draught \u00d73");
});

test("equipped, a notable rarity and a last consumable are named when present", () => {
  assert.equal(
    pocketButtonTitle({ name: "Iron Sword", count: 1, equipped: true, kind: "weapon", rarity: "rare" }),
    "Iron Sword \u00d71, rare, equipped",
  );
  assert.equal(pocketButtonTitle({ name: "Mail", count: 2, equipped: true, kind: "armour", rarity: "epic" }), "Mail \u00d72, epic, equipped");
  assert.equal(pocketButtonTitle({ name: "Bandage", count: 1, kind: "consumable", rarity: "common" }), "Bandage \u00d71 \u2014 last one");
  assert.equal(pocketButtonTitle({ name: "Minor Healing", count: 1, kind: "consumable" }), "Minor Healing \u00d71 \u2014 last one");
  assert.equal(
    pocketButtonTitle({ name: "Draught", count: 1, kind: "consumable", rarity: "uncommon", equipped: true }),
    "Draught \u00d71 \u2014 last one, uncommon, equipped",
  );
  assert.equal(pocketButtonTitle({ name: "Draught", count: 3, kind: "consumable", rarity: "uncommon" }), "Draught \u00d73, uncommon");
});

test("a single weapon is not the last one, and neither is a larger consumable stack", () => {
  const rows = [
    { name: "Iron Sword", kind: "weapon", count: 1 },
    { name: "Pickaxe", kind: "tool", count: 1 },
    { name: "Mail", kind: "armour", count: 1 },
    { name: "Oak", kind: "mat", count: 1 },
    { name: "Oak", kind: "mat", count: 8 },
    { name: "Bandage", kind: "consumable", count: 2 },
    { name: "Bandage", kind: "consumable", count: 12 },
    { name: "Bandage", kind: "", count: 1 },
    { name: "Bandage", kind: "consumable", count: 0 },
    { name: "Bandage", kind: "consumable", count: -1 },
  ];
  for (const row of rows) {
    const title = pocketButtonTitle(row);
    assert.equal(hotbarCount(row).last, false, `${row.kind} \u00d7${row.count}`);
    assert.equal(title.includes("last one"), false, title);
    if (Number.isFinite(row.count) && row.count >= 1) assert.equal(title, `${row.name} \u00d7${row.count}`, title);
  }
});

test("last one follows the hotbar rule and still names the one", () => {
  const last = { name: "Bandage", kind: "consumable", count: 1 };
  assert.equal(hotbarCount(last).last, true);
  assert.equal(pocketButtonTitle(last), "Bandage \u00d71 \u2014 last one");
  assert.equal(pocketButtonTitle({ name: "Minor Healing", kind: "consumable", count: 1 }), "Minor Healing \u00d71 \u2014 last one");
});

test("an unusable count is left off, and common rarity is not repeated", () => {
  assert.equal(pocketButtonTitle({ name: "Flint", count: 0 }), "Flint");
  assert.equal(pocketButtonTitle({ name: "Flint", count: -1, equipped: true }), "Flint, equipped");
  assert.equal(pocketButtonTitle({ name: "Flint", count: 0.5 }), "Flint");
  assert.equal(pocketButtonTitle({ name: "Flint", count: Number.NaN, kind: "consumable", equipped: true }), "Flint, equipped");
  assert.equal(pocketButtonTitle({ name: "Flint", count: Number.POSITIVE_INFINITY, kind: "consumable" }), "Flint");
  assert.equal(pocketButtonTitle({ name: "Flint", count: Number.NEGATIVE_INFINITY }), "Flint");
  assert.equal(pocketButtonTitle({ name: "Flint", count: 1, rarity: "common", equipped: false }), "Flint \u00d71");
  assert.equal(pocketButtonTitle({ name: "Flint", count: 4, rarity: "" }), "Flint \u00d74");
  assert.equal(pocketButtonTitle({ name: "Salve \u2014 last one", count: 2, kind: "weapon" }), "Salve \u2014 last one \u00d72");
  assert.equal(pocketButtonTitle({ name: "Salve \u2014 last one", count: 1, kind: "consumable" }), "Salve \u2014 last one \u00d71 \u2014 last one");
});

test("an empty pocket says it is empty", () => {
  assert.equal(pocketButtonTitle(null), "Empty pocket");
  assert.equal(pocketButtonTitle(undefined), "Empty pocket");
});

test("pocket buttons take the title from the helper, and the spoken name stays", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { pocketButtonTitle } from "./ui/pocketButtonTitle";'), "pocket buttons do not use the title helper");
  assert.ok(src.includes("aria-label={bagItemLabel(i)}"), "spoken bag name changed");
  assert.ok(src.includes("title={pocketButtonTitle(i)}"), "a filled pocket button has no title");
  assert.ok(
    src.includes('<div key={`e${k}`} className="vm-item vm-item-empty" title={pocketButtonTitle(null)} aria-hidden />'),
    "an empty pocket has no title",
  );
  assert.equal(src.split("pocketButtonTitle(").length - 1, 2, "pocket title is not used once for a filled pocket and once for an empty one");
  assert.equal(src.includes("title={bagItemLabel(i)}"), false, "hover title still skips count of one and last-one state");
});
