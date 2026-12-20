import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS, BASE_ITEMS, PLAY_ITEMS, RECIPES, BASE_RECIPES } from "../src/game/data/items.ts";
import { QUESTS, QUEST_BY_ID } from "../src/game/data/quests.ts";
import { NODE_DEFS, MOB_LOOT, CACHES } from "../src/game/data/world.ts";
import { SHOPS } from "../src/game/data/shops.ts";
import { BOSSES } from "../src/game/data/bosses.ts";
import { SEAMS, seamDrops } from "../src/game/data/mining.ts";
import { STATIONS } from "../src/game/data/zones.ts";

function catalogue(rows) {
  const ids = new Map();
  for (const row of rows) {
    assert.ok(row.id);
    if (ids.has(row.id)) assert.deepEqual(row, ids.get(row.id), "conflicting " + row.id);
    ids.set(row.id, row);
  }
  return ids;
}
const defs = [...Object.values(ITEMS), ...BASE_ITEMS];
const index = catalogue(defs);

test("catalogue merges identical IDs only and exposes conflicting definitions", () => {
  assert.deepEqual([...index.keys()].sort(), Object.keys(PLAY_ITEMS).sort());
  assert.equal(catalogue([...defs, ...defs]).size, 184);
  assert.throws(() => catalogue([...defs, { ...defs[0], name: "collision" }]), /conflicting/);
});
