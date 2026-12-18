import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTS } from "../data/quests.ts";
import { OPTIONAL_BOSSES, roadDone, type QuestBook } from "./quests.ts";

const book = (ids: string[]): QuestBook => Object.fromEntries(ids.map((id) => [id, { s: 0, b: 0, done: true }]));
const mains = (content: number) => QUESTS.filter((q) => q.main && (!q.chapter || content >= q.chapter)).map((q) => q.id);

test("the bosses no quest names are the optional ones: Bram (Stevie and his lieutenants are on the road since STEVIE-03)", () => {
  assert.deepEqual([...OPTIONAL_BOSSES], ["bram"]);
});

test("the road is walked only when every main quest it opens is done", () => {
  assert.equal(roadDone({}, 2), false);
  assert.equal(roadDone(book(mains(2)), 2), true);
  assert.equal(roadDone(book(mains(2).filter((id) => id !== "q_wasteland")), 2), false, "the Grave King still stands");
  // side work does not hold the road open
  assert.equal(roadDone(book(mains(2)), 2), roadDone(book([...mains(2), "q_last_rites"]), 2));
  // a quest in hand is not done
  assert.equal(roadDone({ ...book(mains(2)), q_wasteland: { s: 6, b: 0, done: false } }, 2), false);
});
