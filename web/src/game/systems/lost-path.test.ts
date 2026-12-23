import assert from "node:assert/strict";
import test from "node:test";
import { copperLoop } from "./copper-loop.ts";
import { LOST, lostLine, lostTaken, pathLost } from "./lost-path.ts";
import { QUESTS } from "../data/quests.ts";
import { wolfLoop } from "./wolf-loop.ts";

const bag = (b: Record<string, number> = {}) => (id: string) => b[id] ?? 0;
const cookie = (stepN: number, done = false) => [{ id: "q_bell", done: true, stepN: 3 }, { id: "q_cookie", done, stepN }];

test("the path is only lost once the castle road has moved past its first step", () => {
  assert.equal(pathLost(cookie(1)), false);
  assert.equal(pathLost(cookie(2)), true);
  assert.equal(pathLost(cookie(4, true)), true);
  assert.equal(pathLost([]), false);
});
test("Sera's and Mara's own cards answer to the lines handed to them", () => {
  assert.equal(wolfLoop({ objective: lostLine("wolves", bag()), sub: "", answered: false })?.stage, "speak");
  const copper = (b: Record<string, number>) => copperLoop({ objective: lostLine("copper", bag(b)), count: bag(b), atBench: false, answered: "" });
  assert.equal(copper({})?.stage, "gather");
  assert.equal(copper({ wpn_stone_pick: 1 })?.stage, "speak");
  assert.equal(copper({ mat_copper: 4 })?.stage, "speak");
});
test("taking the work names the quest to follow, and nothing else does", () => {
  for (const id of Object.keys(LOST)) assert.equal(lostTaken(`New quest: ${QUESTS.find((q) => q.id === id)!.steps[0].text}`), id);
  assert.equal(lostTaken("New quest: Bring Old Penn four fibre"), null);
});
