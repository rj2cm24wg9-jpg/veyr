import { test } from "node:test";
import assert from "node:assert/strict";
import { handBackAfterUpgrade, type Held } from "./tool-upgrade.ts";
import { PLAY_ITEMS as ITEMS, RECIPES } from "../data/items.ts";

const s = (uid: string, id: string, equipped = false): Held => ({ uid, id, equipped, slot: ITEMS[id].slot });
const copper = RECIPES.find((r) => r.out === "wpn_copper_pick")!.inputs.map((i) => i.id);
const up = (before: Held[]) => ({ before, made: "wpn_copper_pick", inputs: copper });

test("upgrading the pick you hold puts the new one in your hand", () => {
  assert.equal(handBackAfterUpgrade(up([s("a", "wpn_stone_pick", true)]), [s("b", "wpn_copper_pick")]), "b");
});

test("holding something else, it stays in your hand", () => {
  const sword = s("x", "wpn_iron_sword", true);
  assert.equal(handBackAfterUpgrade(up([sword, s("a", "wpn_stone_pick")]), [sword, s("b", "wpn_copper_pick")]), null);
});

test("a spare pick was consumed and the held one kept: no swap", () => {
  const kept = s("a", "wpn_stone_pick", true);
  assert.equal(handBackAfterUpgrade(up([kept, s("c", "wpn_stone_pick")]), [kept, s("b", "wpn_copper_pick")]), null);
});

test("bare hands stay bare, and nothing happens until the new pick is in the bag", () => {
  assert.equal(handBackAfterUpgrade(up([s("a", "wpn_stone_pick")]), [s("b", "wpn_copper_pick")]), null);
  assert.equal(handBackAfterUpgrade(up([s("a", "wpn_stone_pick", true)]), [s("a", "wpn_stone_pick", true)]), null);
});
