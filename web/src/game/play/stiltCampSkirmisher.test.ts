import assert from "node:assert/strict";
import test from "node:test";
import { QUESTS } from "../data/quests.ts";
import { SKIRMISHER_FLURRY, isStiltCampSkirmisher, skirmisherAttackIndex } from "./stiltCampSkirmisher.ts";

test("only the overworld g1 goblin gets the Skirmisher rules", () => {
  assert.equal(isStiltCampSkirmisher("goblin", "g1", "over"), true);
  for (const [kind, key, zone] of [
    ["goblin", "g2", "over"], ["goblin", "g3", "over"], ["redcap", "g4", "over"],
    ["warlord", "wl1", "over"], ["goblin", "g1", "castle"], ["redcap", "g1", "over"],
  ]) assert.equal(isStiltCampSkirmisher(kind, key, zone), false);
});

test("half health selects the separately marked, unblockable flurry", () => {
  assert.equal(skirmisherAttackIndex(16, 30), 0);
  assert.equal(skirmisherAttackIndex(15, 30), 1);
  assert.equal(skirmisherAttackIndex(14, 30), 1);
  assert.ok(SKIRMISHER_FLURRY.tell > 0.5);
  assert.ok(SKIRMISHER_FLURRY.width > 0.7);
  assert.equal(SKIRMISHER_FLURRY.unblockable, true);
});

test("Smoke on Stilts still requires two ordinary goblins", () => {
  assert.ok(QUESTS.find((quest) => quest.id === "q_stilt_camp")?.steps.some(
    (step) => step.k === "kill" && step.kind === "goblin" && step.n === 2,
  ));
});
