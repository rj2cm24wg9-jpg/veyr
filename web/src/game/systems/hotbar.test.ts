import assert from "node:assert/strict";
import { test } from "node:test";
import { HOTBAR_SIZE, assignHotbarSlot, clearHotbarSlot, decodeHotbarAssignment, deriveHotbar, encodeHotbarAssignment, readHotbarAssignment, reconcileHotbar, resolveHotbarSlot, stowedWeaponId, type HotbarStack } from "./hotbar.ts";

const stack = (uid: string, def: string, count = 1, equipped = false): HotbarStack => ({ uid, def, count, equipped });

test("seven assigned slots survive save decoding and inventory reconciliation", () => {
  const defs = ["cons_bandage", "wpn_stone_pick", "wpn_copper_sword", "wpn_iron_sword",
    "wpn_iron_axe", "wpn_copper_pick", "wpn_stone_knife"];
  const items = defs.map((def, i) => stack(`i${i + 1}`, def, i === 0 ? 4 : 1, i === 2));
  const saved = [...Array(HOTBAR_SIZE - defs.length).fill(""), ...defs];
  const reloaded = decodeHotbarAssignment(encodeHotbarAssignment(saved));
  assert.deepEqual(reloaded, saved);
  const returned = items.map((item) => ({ ...item })).reverse();
  assert.deepEqual(reconcileHotbar(reloaded, returned), saved);
  for (const [i, def] of defs.entries()) assert.equal(resolveHotbarSlot(returned, def), items[i].uid);
});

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

test("reconcile does not refill a slot that was already empty — a cleared slot stays clear", () => {
  // The player cleared slot 2 (index 1); the derivation would put the
  // bandage and the pick there, but a saved empty slot is a choice.
  const stacks = [stack("u1", "wpn_copper_sword", 1, true), stack("u2", "wpn_stone_pick", 1), stack("u3", "cons_bandage", 2)];
  const after = reconcileHotbar(["wpn_copper_sword", "", "", "", "", "", "", ""], stacks);
  assert.equal(after[0], "wpn_copper_sword");
  assert.ok(after.slice(1).every((id) => id === ""), JSON.stringify(after));
  assert.deepEqual(reconcileHotbar(after, stacks), after);
});

test("reconcile refills only a slot vacated by a dropped item, and never overrides a saved choice", () => {
  const stacks = [stack("u1", "cons_bandage", 2), stack("u2", "wpn_stone_pick", 1)];
  // Saved order is bandage first, pick second — the derivation would put the
  // pick first. The saved order stands; the dropped sword's slot refills.
  const after = reconcileHotbar(["cons_bandage", "wpn_iron_sword", "", "", "", "", "", ""], stacks);
  assert.equal(after[0], "cons_bandage");
  assert.equal(after[1], "wpn_stone_pick");
  assert.ok(after.slice(2).every((id) => id === ""));
});

test("assign moves an item from its old slot, replaces the target slot, and rejects the unusable and the unowned", () => {
  const stacks = [stack("u1", "wpn_copper_sword", 1, true), stack("u2", "wpn_stone_pick", 1), stack("u3", "cons_bandage", 2)];
  const before = ["wpn_copper_sword", "wpn_stone_pick", "", "", "", "", "", ""];
  const moved = assignHotbarSlot(before, 5, "wpn_copper_sword", stacks);
  assert.equal(moved[0], "");
  assert.equal(moved[5], "wpn_copper_sword");
  assert.equal(moved[1], "wpn_stone_pick");
  const replaced = assignHotbarSlot(before, 1, "cons_bandage", stacks);
  assert.equal(replaced[1], "cons_bandage");
  assert.equal(replaced[0], "wpn_copper_sword");
  // Materials are not hotbar-able, and an iron sword the player does not own is not either.
  assert.equal(assignHotbarSlot(before, 2, "mat_wood", [stack("u9", "mat_wood", 40)]), before);
  assert.equal(assignHotbarSlot(before, 2, "wpn_iron_sword", stacks), before);
  assert.equal(assignHotbarSlot(before, HOTBAR_SIZE, "cons_bandage", stacks), before);
  assert.equal(assignHotbarSlot(before, -1, "cons_bandage", stacks), before);
  // Assigning the item already in that slot is a no-op.
  assert.equal(assignHotbarSlot(before, 0, "wpn_copper_sword", stacks), before);
});

test("clear empties a slot and is a no-op on an empty or out-of-range slot", () => {
  const before = ["wpn_copper_sword", "", "", "", "", "", "", ""];
  const cleared = clearHotbarSlot(before, 0);
  assert.ok(cleared.every((id) => id === ""));
  assert.equal(clearHotbarSlot(before, 1), before);
  assert.equal(clearHotbarSlot(before, HOTBAR_SIZE), before);
});

test("a saved assignment survives an encode/decode round-trip (a reload) and still reconciles to itself", () => {
  const stacks = [stack("u1", "wpn_copper_sword", 1, true), stack("u2", "cons_bandage", 2), stack("u3", "wpn_stone_pick", 1)];
  let saved = deriveHotbar(stacks);
  saved = assignHotbarSlot(saved, 7, "cons_bandage", stacks);
  saved = clearHotbarSlot(saved, 0);
  const reloaded = decodeHotbarAssignment(encodeHotbarAssignment(saved));
  assert.deepEqual(reloaded, saved);
  assert.deepEqual(reconcileHotbar(reloaded!, stacks), saved);
});

test("readHotbarAssignment sanitises a stored value and rejects a non-array", () => {
  assert.equal(readHotbarAssignment(null), null);
  assert.equal(readHotbarAssignment("wpn_copper_sword"), null);
  assert.equal(readHotbarAssignment(42), null);
  // Unknown defs, materials and duplicates become empty slots; valid entries stand.
  assert.deepEqual(
    readHotbarAssignment(["wpn_copper_sword", "wpn_copper_sword", "mat_wood", "no_such_item", "cons_bandage"]),
    ["wpn_copper_sword", "", "", "", "cons_bandage", ...Array(HOTBAR_SIZE - 5).fill("")],
  );
  assert.equal(decodeHotbarAssignment("not json{"), null);
  assert.equal(decodeHotbarAssignment(""), null);
  assert.equal(decodeHotbarAssignment(null), null);
});

test("the default slots stay put through a swap, a reload and a pick upgrade", () => {
  const knife = stack("u1", "wpn_stone_knife");
  const before = deriveHotbar([knife, stack("u2", "wpn_stone_pick", 1, true)]);
  assert.deepEqual(before.slice(0, 2), ["wpn_stone_knife", "wpn_stone_pick"]);
  // the other one in hand, and the stacks back in another order as after a reload
  assert.deepEqual(deriveHotbar([stack("u2", "wpn_stone_pick"), { ...knife, equipped: true }]), before);
  // the upgraded pick takes the old pick's slot
  assert.deepEqual(deriveHotbar([knife, stack("u3", "wpn_copper_pick", 1, true)]).slice(0, 2), ["wpn_stone_knife", "wpn_copper_pick"]);
});

test("a new hatchet or better weapon does not push the knife, and a hatchet does not push the pick", () => {
  const start = [stack("u1", "wpn_stone_knife"), stack("u2", "wpn_stone_pick", 1, true)];
  assert.deepEqual(deriveHotbar([...start, stack("u3", "wpn_stone_hatchet")]).slice(0, 3), ["wpn_stone_knife", "wpn_stone_pick", "wpn_stone_hatchet"]);
  assert.deepEqual(deriveHotbar([...start, stack("u4", "wpn_copper_sword")]).slice(0, 2), ["wpn_stone_knife", "wpn_copper_sword"]);
});

test("the back carries the best spare weapon, not the first slot", () => {
  assert.equal(stowedWeaponId(["wpn_stone_knife", "wpn_iron_sword", "wpn_stone_pick"], "wpn_stone_pick"), "wpn_iron_sword");
});
