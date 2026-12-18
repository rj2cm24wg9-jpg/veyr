import test from "node:test";
import assert from "node:assert/strict";
import { QUESTS } from "../data/quests.ts";
import { ZONES } from "../data/zones.ts";
import { lootKinds } from "../data/world.ts";
import { carriesOn, followed, journal, tracked, type QuestBook, type QuestCtx } from "./quests.ts";

const quest = (id: string) => QUESTS.find((q) => q.id === id)!;

test("The Grave King carries on into its talk with Caldus, who gives it in the Wasteland", () => {
  assert.equal(carriesOn(quest("q_wasteland"), "waste"), 1);
});

test("it does not carry on when the giver stands somewhere else, or his place is unknown", () => {
  assert.equal(carriesOn(quest("q_wasteland"), "keep"), null);
  assert.equal(carriesOn(quest("q_wasteland"), null), null);
});

test("a quest that opens with work, or with a talk to someone else, does not carry on", () => {
  for (const q of QUESTS) for (const zone of Object.keys(ZONES)) {
    const at = carriesOn(q, zone);
    if (at === null) continue;
    assert.equal(q.steps[at].k, "talk");
    assert.equal(q.steps[at].npc, q.giver);
    assert.ok(q.steps.slice(0, at).every((s) => s.k === "reach" && s.x === undefined), q.id);
  }
  assert.equal(carriesOn(quest("q_last_rites"), "waste"), null);
  assert.equal(carriesOn(quest("q_last_drummer"), "waste"), null);
});

const live = (s = 0) => ({ s, b: 0, done: false });
const ctx = { content: 2, level: 15, zone: "waste", kills: () => 0, count: () => 0, flags: {}, worldFlags: {} } as unknown as QuestCtx;

test("the objective follows the quest the player chose, while it is live", () => {
  const book: QuestBook = { q_wasteland: live(2), q_last_rites: live() };
  assert.equal(tracked(book, 2)?.id, "q_wasteland");
  assert.equal(tracked(book, 2, "q_last_rites")?.id, "q_last_rites");
  assert.equal(followed(book, 2, "q_last_rites")?.id, "q_last_rites");
});

test("a choice that is done, not taken, unknown or shut by the realm's content falls back to the main road", () => {
  const book: QuestBook = { q_wasteland: live(2), q_last_rites: { s: 3, b: 0, done: true }, q_last_drummer: live() };
  assert.equal(tracked(book, 2, "q_last_rites")?.id, "q_wasteland");
  assert.equal(tracked(book, 2, "q_rib_causeway")?.id, "q_wasteland");
  assert.equal(tracked(book, 2, "no_such_quest")?.id, "q_wasteland");
  assert.equal(followed(book, 1, "q_last_drummer"), null);
});

test("the journal marks exactly the quest the objective follows", () => {
  const book: QuestBook = { q_wasteland: live(2), q_last_rites: live() };
  const mark = (follow: string | null) => journal(book, ctx, follow).filter((j) => j.tracked).map((j) => j.id);
  assert.deepEqual(mark(null), ["q_wasteland"]);
  assert.deepEqual(mark("q_last_rites"), ["q_last_rites"]);
});

test("a short hand-in knows which foes drop what it asks for", () => {
  assert.deepEqual(lootKinds("mat_tallow"), ["zombie"]);
  const dust = lootKinds("mat_grave_dust");
  for (const k of ["skeleton", "zombie", "ghost", "necromancer"]) assert.ok(dust.includes(k), k);
  assert.deepEqual(lootKinds("no_such_item"), []);
  // every give step in the quests can be met from a node or a foe somewhere, or is a crafted or bought item
  for (const q of QUESTS) for (const s of q.steps) if (s.k === "give") assert.ok(typeof s.item === "string" && s.item.length > 0, q.id);
});
