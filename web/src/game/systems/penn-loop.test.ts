import assert from "node:assert/strict";
import test from "node:test";
import { QUESTS } from "../data/quests.ts";
import { pennLoop, pennTaken, type PennView } from "./penn-loop.ts";

const bring = QUESTS.find((q) => q.id === "q_penn")!.steps[0];
const see = (v: Partial<PennView> & { fibre?: number } = {}) =>
  pennLoop({ objective: "Find Cookie's Castle", picked: false, answered: false, count: (id) => (id === "mat_fibre" ? v.fibre ?? 0 : 0), ...v });

test("Penn's errand waits to be picked off the board", () => {
  assert.equal(see(), null);
  const c = see({ picked: true })!;
  assert.deepEqual([c.title, c.step, c.of, c.mark], ["Speak to Old Penn", 1, 3, "hives"]);
});
test("once taken, the game's objective decides: gather four fibre, then return", () => {
  const some = see({ objective: bring.text, fibre: 1 })!;
  assert.deepEqual([some.title, some.step, some.mark, some.needs[0].have, some.needs[0].n], ["Gather fibre", 2, "mat_fibre", 1, bring.n]);
  const all = see({ objective: bring.text, fibre: 9 })!;
  assert.deepEqual([all.title, all.step, all.mark, all.needs[0].have], ["Return to Old Penn", 3, "goal", bring.n]);
});
test("answered: what it paid and what is next", () => {
  const c = see({ answered: true })!;
  assert.equal(c.stage, "done");
  assert.equal(c.pay, "Earned 60 XP, 15 crowns");
  assert.match(c.where, /^Next: Find Cookie's Castle/);
});
test("the game's own words for taking it are recognised", () => {
  assert.ok(pennTaken(`New quest: ${bring.text}`));
  assert.ok(!pennTaken("New quest: Thin the wolves"));
});
