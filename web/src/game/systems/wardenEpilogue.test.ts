import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "../data/bosses.ts";
import { BOSS_NEWS, TROPHY_REMARKS } from "../data/npc-reactions.ts";
import type { QuestBook, QuestCtx } from "./quests.ts";
import { BRAM_MAUL, GROVE_BACK, backAtGrove, closingLines, epilogueMarker, readStage } from "./wardenEpilogue.ts";
import { GROVE_LANTERNS, OATH_QUEST } from "./wardenTrail.ts";

const ctx = (bram = true, x = 0, z = 0): QuestCtx => ({
  level: 8, content: 2, zone: "over", x, z, count: () => 0, charFlag: () => false, worldFlag: (f) => bram && f === "bram", kills: () => 0, boss: () => false, act1Missions: true,
});
const done: QuestBook = { [OATH_QUEST]: { s: 2, b: 0, done: true } };
const open: QuestBook = { [OATH_QUEST]: { s: 1, b: 0, done: false } };

test("nothing of it shows before the oath is handed in, or to a late joiner who never took it", () => {
  for (const book of [{}, open]) {
    assert.equal(epilogueMarker(book, ctx(), 0), null);
    assert.equal(closingLines("sera", BRAM_MAUL, book, ctx(), 0), null);
    assert.equal(backAtGrove(book, ctx(true, BOSSES.bram.x, BOSSES.bram.z), 1), false);
  }
  assert.equal(epilogueMarker(done, ctx(false), 0), null, "Bram stands in this world");
});

test("Sera says only what the game already has her and Hearthfen say", () => {
  assert.deepEqual(closingLines("sera", BRAM_MAUL, done, ctx(), 0), [BOSS_NEWS.sera.bram, TROPHY_REMARKS[BRAM_MAUL][0]]);
  assert.deepEqual(closingLines("sera", "wpn_cookie_blade", done, ctx(), 0), [BOSS_NEWS.sera.bram], "no word on a maul that is not in hand");
  assert.equal(closingLines("mara", BRAM_MAUL, done, ctx(), 0), null);
  assert.equal(closingLines("sera", BRAM_MAUL, done, ctx(), 1), null, "once");
});

test("the hand goes from Sera to the grove and then out for good", () => {
  assert.deepEqual(epilogueMarker(done, ctx(), 0), { npc: "sera" });
  assert.deepEqual(epilogueMarker(done, ctx(), 1), { zone: "over", x: BOSSES.bram.x, z: BOSSES.bram.z, over: "grove" });
  assert.equal(epilogueMarker(done, ctx(), 2), null);
});

test("the grove counts as seen again only after Sera's word, past the last lantern", () => {
  const last = GROVE_LANTERNS[GROVE_LANTERNS.length - 1];
  assert.ok(Math.hypot(last.x - BOSSES.bram.x, last.z - BOSSES.bram.z) > GROVE_BACK - 3);
  const there = ctx(true, BOSSES.bram.x - 9, BOSSES.bram.z);
  assert.equal(backAtGrove(done, there, 0), false);
  assert.equal(backAtGrove(done, there, 1), true);
  assert.equal(backAtGrove(done, there, 2), false, "once");
  assert.equal(backAtGrove(done, ctx(true, 0, 0), 1), false);
});

test("a lost or damaged note starts it over and never past its end", () => {
  assert.deepEqual([null, "", "x", "0", "1", "2", "3"].map(readStage), [0, 0, 0, 0, 1, 2, 0]);
});
