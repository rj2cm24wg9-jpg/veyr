import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hotbarCount } from "./hotbarCount.ts";
import { hotbarSlotTitle } from "./hotbarSlotTitle.ts";

// The amber ×1 and the spoken ", the last one" already mark a last
// consumable. The tooltip still said only the name.

test("a consumable at one titles as the last one and is spoken as the last one", () => {
  assert.equal(hotbarSlotTitle({ name: "Bandage", kind: "consumable", count: 1 }), "Bandage \u2014 last one");
  assert.equal(hotbarSlotTitle({ name: "Minor Healing", kind: "consumable", count: 1 }), "Minor Healing \u2014 last one");
  assert.match(hotbarCount({ kind: "consumable", count: 1 }).phrase, /last one/);
});

test("every other hotbar title is the item name alone", () => {
  const slots = [
    { name: "Bandage", kind: "consumable", count: 2 },
    { name: "Bandage", kind: "consumable", count: 12 },
    { name: "Iron Sword", kind: "weapon", count: 1 },
    { name: "Iron Sword", kind: "weapon", count: 4 },
    { name: "Pickaxe", kind: "tool", count: 1 },
    { name: "Mail", kind: "armour", count: 1 },
    { name: "Bandage", kind: "consumable", count: 0 },
    { name: "Bandage", kind: "consumable", count: -1 },
    { name: "Bandage", kind: "", count: 1 },
    { name: "Salve — last one", kind: "weapon", count: 1 },
  ];
  for (const slot of slots) {
    assert.equal(hotbarSlotTitle(slot), slot.name, `${slot.kind} ×${slot.count}`);
  }
});

test("the hotbar tooltip warns only through the title helper, and the aria-label is unchanged", () => {
  const bar = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(bar.includes('import { hotbarSlotTitle } from "./hotbarSlotTitle";'), "hotbar does not use the title helper");
  assert.ok(bar.includes("title={s.id ? hotbarSlotTitle(s) : `Empty slot ${k}`}"), "empty slot title changed, or a filled slot skips the helper");
  assert.ok(!bar.includes("title={s.id ? s.name : `Slot ${k}`}"), "title still never warns it is the last one");
  assert.ok(
    bar.includes('aria-label={s.id ? `${s.name}${count.phrase}${s.equipped ? ", equipped" : ""}${s.kind === "consumable" ? ", consumable" : ""} (slot ${k})${s.selected && s.kind === "consumable" ? " — press again to use" : ""}` : `Empty slot ${k}`}'),
    "aria-label is no longer the shared count phrase",
  );
});
