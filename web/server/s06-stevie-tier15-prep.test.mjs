import assert from "node:assert/strict";
import { test } from "node:test";
import { BOSSES } from "../src/game/data/bosses.ts";
import { ITEMS } from "../src/game/data/items.ts";
import { PORTALS } from "../src/game/data/zones.ts";
import { bossTune, PRESS_MIN_TELL } from "../src/game/data/bosstune.ts";

// All new identifiers and rules below are test-only proposals. Never call a live realm.
const boss = BOSSES.stevie;
const anchors = new Map([[1, "cookie"], [2, "bram"], [5, "boe"], [11, "finlay"], [14, "grave_king"], [15, boss.id]]);
const order = Array.from({ length: 15 }, (_, i) => anchors.get(i + 1) ?? "slot-" + (i + 1));
const prior = order.slice(0, 14);

test("main baseline: the existing arch and Flipper do not implement campaign tier 15", () => {
  assert.equal(PORTALS.find(p => p.id === "over_burger").flag, undefined);
  assert.equal(PORTALS.find(p => p.id === "burger_over").to, "over");
  assert.equal(ITEMS.wpn_stevie_flipper.tier, 4);
  assert.ok(BOSSES.grave_king.rewards.some(([id]) => id === "key_crown_shard"));
  assert.ok(boss.hp < BOSSES.grave_king.hp);
  assert.equal(order[14], "stevie");
});
