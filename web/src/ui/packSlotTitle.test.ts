import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hotbarCount } from "./hotbarCount.ts";
import { packSlotTitle } from "./packSlotTitle.ts";

// The pack card names the item, and equipped only inside the rarity line.
// It never says how many are there, and the card had no title, so a hover
// did not name the count or a last consumable. The card is not a control:
// it stays aria-hidden, and the pocket button keeps its own name.

test("a pack title names the item and the count, including one", () => {
  assert.equal(packSlotTitle({ name: "Flint", count: 1 }), "Flint ×1");
  assert.equal(packSlotTitle({ name: "Flint", count: 12 }), "Flint ×12");
  assert.equal(packSlotTitle({ name: "Oak Log", count: 99, kind: "mat", rarity: "common", equipped: false }), "Oak Log ×99");
  assert.equal(packSlotTitle({ name: "Draught", count: 3, kind: "consumable", rarity: "common" }), "Draught ×3");
});

test("equipped, a notable rarity and a last consumable are named when present", () => {
  assert.equal(
    packSlotTitle({ name: "Iron Sword", count: 1, equipped: true, kind: "weapon", rarity: "rare" }),
    "Iron Sword ×1, rare, equipped",
  );
  assert.equal(packSlotTitle({ name: "Mail", count: 2, equipped: true, kind: "armour", rarity: "epic" }), "Mail ×2, epic, equipped");
  assert.equal(packSlotTitle({ name: "Bandage", count: 1, kind: "consumable", rarity: "common" }), "Bandage ×1 — last one");
  assert.equal(packSlotTitle({ name: "Minor Healing", count: 1, kind: "consumable" }), "Minor Healing ×1 — last one");
  assert.equal(
    packSlotTitle({ name: "Draught", count: 1, kind: "consumable", rarity: "uncommon", equipped: true }),
    "Draught ×1 — last one, uncommon, equipped",
  );
  assert.equal(packSlotTitle({ name: "Draught", count: 3, kind: "consumable", rarity: "uncommon" }), "Draught ×3, uncommon");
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
    const title = packSlotTitle(row);
    assert.equal(hotbarCount(row).last, false, `${row.kind} ×${row.count}`);
    assert.equal(title.includes("last one"), false, title);
    if (Number.isFinite(row.count) && row.count >= 1) assert.equal(title, `${row.name} ×${row.count}`, title);
  }
});

test("last one follows the hotbar rule and still names the one", () => {
  const last = { name: "Bandage", kind: "consumable", count: 1 };
  assert.equal(hotbarCount(last).last, true);
  assert.equal(packSlotTitle(last), "Bandage ×1 — last one");
  assert.equal(packSlotTitle({ name: "Minor Healing", kind: "consumable", count: 1 }), "Minor Healing ×1 — last one");
});

test("an unusable count is left off, and common rarity is not repeated", () => {
  assert.equal(packSlotTitle({ name: "Flint", count: 0 }), "Flint");
  assert.equal(packSlotTitle({ name: "Flint", count: -1, equipped: true }), "Flint, equipped");
  assert.equal(packSlotTitle({ name: "Flint", count: 0.5 }), "Flint");
  assert.equal(packSlotTitle({ name: "Flint", count: Number.NaN, kind: "consumable", equipped: true }), "Flint, equipped");
  assert.equal(packSlotTitle({ name: "Flint", count: Number.POSITIVE_INFINITY, kind: "consumable" }), "Flint");
  assert.equal(packSlotTitle({ name: "Flint", count: Number.NEGATIVE_INFINITY }), "Flint");
  assert.equal(packSlotTitle({ name: "Flint", count: 1, rarity: "common", equipped: false }), "Flint ×1");
  assert.equal(packSlotTitle({ name: "Flint", count: 4, rarity: "" }), "Flint ×4");
  assert.equal(packSlotTitle({ name: "Salve — last one", count: 2, kind: "weapon" }), "Salve — last one ×2");
  assert.equal(packSlotTitle({ name: "Salve — last one", count: 1, kind: "consumable" }), "Salve — last one ×1 — last one");
});

test("the pack card takes its title from the helper once and stays out of the accessible tree", () => {
  const src = readFileSync(new URL("./packGrid.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { packSlotTitle } from "./packSlotTitle";'), "card does not use the title helper");
  assert.ok(src.includes("const title = packSlotTitle(it);"), "title is not computed once from the pocket");
  assert.equal(src.split("packSlotTitle(").length - 1, 1, "pack title is computed more than once");
  assert.ok(
    src.includes('<div className="vm-itemtip" aria-hidden="true" title={title} style={{ left: tip.x, top: tip.y }}>'),
    "hover card has no title, or it is no longer hidden from assistive tech",
  );
  assert.equal(src.includes("aria-label"), false, "the card is not a control and must not take an accessible name");
  assert.ok(src.includes("{it.name}"), "visible item name changed");
  assert.ok(src.includes('{it.equipped ? " · equipped" : ""}'), "equipped mark on the rarity line changed");
  assert.equal(src.includes("{it.count"), false, "count is drawn on the card instead of named by the title");
  assert.equal(src.includes("last one"), false, "last one is written on the card instead of named by the title");
});
