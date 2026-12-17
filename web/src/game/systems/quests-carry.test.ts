import test from "node:test";
import assert from "node:assert/strict";
import { QUESTS } from "../data/quests.ts";
import { ZONES } from "../data/zones.ts";
import { carriesOn } from "./quests.ts";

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
