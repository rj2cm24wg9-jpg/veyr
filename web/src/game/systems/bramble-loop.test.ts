import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "../data/bosses.ts";
import { QUESTS } from "../data/quests.ts";
import { brambleLoop, brambleTaken, type BrambleView } from "./bramble-loop.ts";
import { FIRST_TEN } from "./first-ten.ts";

const [look, back] = QUESTS.find((q) => q.id === "q_bridge_timber")!.steps;
const see = (v: Partial<BrambleView> = {}) => brambleLoop({ objective: "Find Cookie's Castle", picked: false, answered: false, ...v });

test("Bramble's errand waits to be picked off the board", () => {
  assert.equal(see(), null);
  const c = see({ picked: true })!;
  assert.deepEqual([c.title, c.step, c.of, c.mark], ["Speak to Bramble", 1, 3, null]);
});
test("once taken, the game's objective decides every step and the marker stands over it", () => {
  assert.deepEqual([look, back].map((s) => see({ objective: s.text })!).map((c) => [c.title, c.step, c.mark]), [["Inspect the bridge", 2, "goal"], ["Report to Bramble", 3, "goal"]]);
});
test("answered: what it paid and what is next", () => {
  const c = see({ answered: true })!;
  assert.deepEqual([c.stage, c.pay], ["done", "Earned 55 XP, 14 crowns"]);
  assert.match(c.where, /^Next: Find Cookie's Castle/);
});
test("the game's own words for taking it are recognised", () => {
  assert.ok(brambleTaken(`New quest: ${look.text}`));
  assert.ok(!brambleTaken("New quest: Bring Old Penn four fibre"));
});
test("nothing on a newcomer's board walks them into a boss's arena they were not sent to fight", () => {
  for (const id of FIRST_TEN) for (const s of QUESTS.find((q) => q.id === id)!.steps) {
    if (s.k !== "reach" || s.x === undefined || s.z === undefined) continue;
    for (const b of Object.values(BOSSES)) assert.ok(b.zone !== s.zone || Math.hypot(b.x - s.x, b.z - s.z) > b.r + (s.r ?? 10), `${id} stops at ${b.name}`);
  }
});
