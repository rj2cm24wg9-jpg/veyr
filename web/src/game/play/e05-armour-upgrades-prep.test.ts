// E05 only. Exercise current equipment helpers, then model proposed per-instance
// state without changing item definitions, gameplay, save files or SQL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { MODIFIERS, PLAY_ITEMS as items, SET_BONUS } from "../data/items.ts";
import { equip, type Stack } from "../rules.ts";
import { armourCode, armourLook } from "./gear.ts";

const slots = ["head", "chest", "hands", "legs", "feet"] as const;
const body = (def: string) => Object.hasOwn(items, def) && items[def].kind === "armour" &&
  slots.some(slot => slot === items[def].slot);
const stack = (def: string, equipped = false): Stack => ({ uid: randomUUID(), def, count: 1, equipped });
const suit = (id: string) => slots.map(slot => stack("arm_" + id + "_" + slot, true));
const worn = (bag: Stack[]) => bag.filter(s => s.equipped && body(s.def));
const code = (bag: Stack[]) => armourCode(armourLook(worn(bag).map(s => items[s.def])));

test("E05 main | equipping each of the five slots replaces only that slot and preserves hand gear", () => {
  const hands = [stack("wpn_stone_knife", true), stack("arm_iron_shield", true)];
  const replacements = suit("bk").map(s => ({ ...s, equipped: false }));
  let bag = [...hands, ...suit("hound"), ...replacements];
  assert.equal(code(bag), "hhhhh");
  for (const [index, next] of replacements.entries()) {
    const before = structuredClone(bag);
    bag = equip(bag, next.uid);
    assert.deepEqual(bag, before.map(s => items[s.def].slot === slots[index]
      ? { ...s, equipped: s.uid === next.uid } : s));
    assert.equal(code(bag), "b".repeat(index + 1) + "h".repeat(4 - index));
    assert.equal(worn(bag).length, 5);
    assert.deepEqual(equip(bag, next.uid), bag);
  }
});

test("E05 main | set membership uses catalogue identity even when silhouettes coincide", () => {
  for (const [id, bonus] of Object.entries(SET_BONUS)) {
    const pieces = Object.values(items).filter(d => d.set === id);
    assert.equal(pieces.length, bonus.pieces);
    assert.deepEqual(new Set(pieces.map(d => d.slot)), new Set(slots));
  }
  for (const set of ["leather", "iron", "steel", "hound", "bk", "gi", "home_bronze", "home_silver", "home_gold"]) {
    for (const [index, s] of suit(set).entries()) {
      assert.ok(body(s.def), s.def);
      assert.equal(items[s.def].slot, slots[index]);
      assert.equal(items[s.def].stack, 1);
    }
  }
  assert.equal(code(suit("gi")), code(suit("bk")));
  assert.equal(code(suit("home_silver")), code(suit("steel")));
  assert.equal(items.arm_home_hound_boots.set, undefined);
});
