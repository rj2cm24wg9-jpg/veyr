import assert from "node:assert/strict";
import { test } from "node:test";
import { HOTBAR_SIZE, deriveHotbar, reconcileHotbar, resolveHotbarSlot, stowedWeaponId, type HotbarStack } from "./hotbar.ts";

const stack = (uid: string, def: string, count = 1, equipped = false): HotbarStack => ({ uid, def, count, equipped });

test("derive puts the equipped weapon first, then weapons by tier, tools, then heals", () => {
  const bar = deriveHotbar([
    stack("u1", "cons_bandage", 2),
    stack("u2", "wpn_stone_pick", 1),
    stack("u3", "wpn_copper_sword", 1, true),
    stack("u4", "wpn_iron_sword", 1),
    stack("u5", "mat_wood", 40),
    stack("u6", "coin_crown", 9),
  ]);
  assert.equal(bar.length, HOTBAR_SIZE);
  assert.deepEqual(bar.slice(0, 4), ["wpn_copper_sword", "wpn_iron_sword", "wpn_stone_pick", "cons_bandage"]);
  assert.ok(!bar.includes("mat_wood") && !bar.includes("coin_crown"));
  assert.ok(bar.slice(4).every((id) => id === ""));
});

test("derive has no duplicates across stacks of the same item", () => {
  const bar = deriveHotbar([stack("u1", "wpn_copper_sword"), stack("u2", "wpn_copper_sword"), stack("u3", "cons_bandage", 3)]);
  assert.equal(bar.filter((id) => id === "wpn_copper_sword").length, 1);
  assert.equal(bar[0], "wpn_copper_sword");
});

test("resolve prefers the equipped stack, else the biggest stack", () => {
  const stacks = [stack("u1", "wpn_copper_sword", 1), stack("u2", "wpn_copper_sword", 1, true)];
  assert.equal(resolveHotbarSlot(stacks, "wpn_copper_sword"), "u2");
  const consumables = [stack("u3", "cons_bandage", 1), stack("u4", "cons_bandage", 4)];
  assert.equal(resolveHotbarSlot(consumables, "cons_bandage"), "u4");
  assert.equal(resolveHotbarSlot(consumables, "wpn_iron_sword"), null);
});

test("stowed prefers a melee weapon over an earlier tool", () => {
  assert.equal(stowedWeaponId(["wpn_iron_axe", "wpn_iron_sword"], "wpn_fists"), "wpn_iron_sword");
});

test("stowed skips the held weapon and fists", () => {
  assert.equal(stowedWeaponId(["wpn_iron_sword", "wpn_fists", "wpn_steel_sword"], "wpn_iron_sword"), "wpn_steel_sword");
});

test("stowed is null when there is no other weapon", () => {
  assert.equal(stowedWeaponId(["wpn_fists", "cons_bandage"], "wpn_fists"), null);
});

test("stowed falls back to the first tool", () => {
  assert.equal(stowedWeaponId(["wpn_iron_axe", "wpn_iron_pick"], "wpn_fists"), "wpn_iron_axe");
});

test("reconcile drops items no longer owned, keeps the rest, and refills deterministically", () => {
  const before = ["wpn_copper_sword", "wpn_iron_sword", "", "", "", "", "", ""];
  const stacks = [stack("u1", "wpn_copper_sword", 1, true), stack("u2", "cons_bandage", 2)];
  const after = reconcileHotbar(before, stacks);
  assert.equal(after.length, HOTBAR_SIZE);
  assert.equal(after[0], "wpn_copper_sword");
  assert.equal(after[1], "cons_bandage");
  assert.ok(!after.includes("wpn_iron_sword"));
  // Stable: reconciling the reconciled assignment changes nothing.
  assert.deepEqual(reconcileHotbar(after, stacks), after);
});

test("reconcile never shows an item the player does not own", () => {
  const after = reconcileHotbar(["wpn_iron_sword", "cons_bandage", "", "", "", "", "", ""], []);
  assert.ok(after.every((id) => id === ""));
});
