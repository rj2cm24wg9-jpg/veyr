import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "../data/bosses.ts";
import { BOSS_ARENA_ANCHORS, bossArenaAnchorsAt } from "./protectedAnchors.ts";

test("one zone-local anchor represents each authored boss arena", () => {
  assert.equal(BOSS_ARENA_ANCHORS.length, Object.keys(BOSSES).length);
  assert.equal(new Set(BOSS_ARENA_ANCHORS.map(({ id }) => id)).size, BOSS_ARENA_ANCHORS.length);
  for (const { id, zone, x, z, r } of Object.values(BOSSES)) {
    assert.deepEqual(bossArenaAnchorsAt({ zone, x, z }), [
      { id: `boss:${id}`, kind: "boss-arena", zone, x, z, radius: r },
    ]);
  }
});

test("the arena boundary is inclusive, does not use combat reach, and is zone-local", () => {
  const { zone, x, z, r } = BOSSES.cookie;
  assert.deepEqual(bossArenaAnchorsAt({ zone, x: x + r, z }).map(({ id }) => id), ["boss:cookie"]);
  assert.deepEqual(bossArenaAnchorsAt({ zone, x: x + r + 0.01, z }), []);
  assert.deepEqual(bossArenaAnchorsAt({ zone: "over", x, z }), []);
});
