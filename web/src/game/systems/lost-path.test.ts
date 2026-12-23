import assert from "node:assert/strict";
import test from "node:test";
import { copperLoop } from "./copper-loop.ts";
import { firstTen } from "./first-ten.ts";
import { LOST, copperLine, guided, lostLine, lostMark, lostTaken, pathLost } from "./lost-path.ts";
import { QUESTS } from "../data/quests.ts";
import { swordLoop } from "./sword-loop.ts";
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
  for (const id of Object.keys(LOST).filter((k) => LOST[k] !== "sword")) assert.equal(lostTaken(`New quest: ${QUESTS.find((q) => q.id === id)!.steps[0].text}`), id);
  assert.equal(lostTaken("New quest: Bring Old Penn four fibre"), null);
});
test("copper taken without a pick asks for the pick first, and only then", () => {
  const bring = QUESTS.find((q) => q.id === "q_mara")!.steps[0].text;
  assert.equal(copperLine(bring, bag()), "Make a Stone Pick");
  assert.equal(copperLine(bring, bag({ wpn_stone_pick: 1 })), bring);
  assert.equal(copperLine(bring, bag({ mat_copper: 4 })), bring);
  assert.equal(copperLine("Defeat Cookie", bag()), "Defeat Cookie");
});
test("the sword put back: a pick if copper is short, then the gathering, then Mara's forge", () => {
  const sword = (b: Record<string, number>, atForge = false) => swordLoop({ objective: lostLine("sword", bag(b)), count: bag(b), atForge, made: "" })!;
  assert.deepEqual([sword({}).title, sword({}).mark], ["Make a Stone Pick", "bench"]);
  assert.deepEqual([sword({ wpn_stone_pick: 1 }).title, sword({ wpn_stone_pick: 1 }).mark], ["Gather copper", "mat_copper"]);
  const all = { mat_copper: 5, mat_wood: 1, mat_flint: 1 };
  assert.deepEqual([sword(all).stage, lostMark("sword", sword(all).stage), sword(all, true).act], ["make", "mara", "craft"]);
});
test("the board offers the sword on the castle's notice, however far friends have carried the road", () => {
  const read = (stepN: number, level: number, b: Record<string, number> = {}) => firstTen({
    journal: [...["q_bell", "q_wolves", "q_mara"].map((id) => ({ id, done: true, tracked: false, stepN: 1, progress: "" })), { id: "q_cookie", done: false, tracked: true, stepN, progress: "" }],
    level, solo: false, count: bag(b),
  }).find((n) => n.id === "q_cookie")!;
  const n = read(4, 3, { wpn_stone_pick: 1 });
  assert.equal(n.arm, "sword");
  assert.deepEqual(n.steps.map((s) => s.state), ["done", "done", "done", "now", "next"], "what is behind stays behind");
  assert.equal(n.steps[3].text, "Make a Copper Sword");
  assert.equal(read(4, 2, { wpn_stone_pick: 1 }).arm, "", "the forge will not take the order yet");
  assert.equal(read(4, 3, { wpn_copper_sword: 1 }).arm, "");
});

test("nothing is offered back while the game still gives the work itself", () => {
  for (const line of ["Speak to Sera", "Speak to Mara", "Gather for a Stone Pick", "Make a Stone Pick", "Gather for a Copper Sword", "Make a Copper Sword"]) assert.ok(guided(line), line);
  for (const line of ["", "Defeat Cookie", "Speak to Tanic", "Make a Stone Knife"]) assert.ok(!guided(line), line);
});
