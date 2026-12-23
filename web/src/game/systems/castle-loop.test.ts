import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTS } from "../data/quests.ts";
import { castleLoop, CASTLE_STEPS, type CastleView } from "./castle-loop.ts";

const at = (objective: string, v: Partial<CastleView> = {}) => castleLoop({ objective, inside: true, hunger: "satisfied", answered: false, ...v });

test("the road, the weight, the horse, Cookie: the quest's own four steps", () => {
  const steps = QUESTS.find((q) => q.id === "q_cookie")!.steps.map((s) => s.text);
  assert.deepEqual(steps.map((s, i) => { const c = at(s, { inside: i > 0 })!; return [c.title, c.step, c.of, c.mark]; }), [
    ["Find Cookie's Castle", 1, 4, "goal"], ["Move the brass weight", 2, 4, null], ["Silence the horse", 3, 4, null], ["Defeat Cookie", 4, 4, null],
  ]);
  assert.equal(CASTLE_STEPS, steps.length);
});

test("a hungry traveller is told to eat first; a fed one is only told the way", () => {
  assert.match(at("Find Cookie's Castle", { hunger: "hungry" })!.where, /^Eat something first/);
  assert.match(at("Find Cookie's Castle", { hunger: "starving" })!.where, /^Eat something first/);
  assert.match(at("Find Cookie's Castle", { hunger: "well_fed" })!.where, /^North through the Giant Forest/);
});

test("beaten: what it paid and what is next, then it gets out of the way", () => {
  const c = at("Take the Core to the Green Gate", { answered: true })!;
  assert.deepEqual([c.title, c.stage, c.pay, c.where, c.mark], ["Cookie is beaten", "done", "Earned 250 XP, 40 crowns", "Next: Take the Core to the Green Gate", null]);
  assert.equal(at("", { answered: true, inside: false })!.mark, "board");
  assert.equal(at("Take the Core to the Green Gate"), null);
  assert.equal(at("Make a Copper Sword"), null, "the sword comes first");
});
test("a step another player has done already sends you to the castle first", () => {
  const horse = QUESTS.find((q) => q.id === "q_cookie")!.steps[2].text;
  const out = castleLoop({ objective: horse, inside: false, hunger: "fed", answered: false } as never)!, into = castleLoop({ objective: horse, inside: true, hunger: "fed", answered: false } as never)!;
  assert.match(out.where, /^In Cookie's castle/); assert.match(into.where, /toy gallery/);
});
