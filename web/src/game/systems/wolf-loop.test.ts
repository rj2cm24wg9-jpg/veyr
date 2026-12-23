import { test } from "node:test";
import assert from "node:assert/strict";
import { onHung, setHung, setLoopGoal, takeLoopGoal } from "../world/loop-mark-spot.ts";
import { wolfLoop, questAnswered } from "./wolf-loop.ts";

const at = (objective: string, sub = "", answered = false) => wolfLoop({ objective, sub, answered });

test("speak, hunt, dress, return, done: with the wolves counted all the way", () => {
  const line = [
    at("Speak to Sera"), at("Thin the wolves", "The forest north of Hearthfen · 0/5"),
    at("Dress the wolf", "Kneel by the carcass. The kill counts once it is dressed · 2/5"),
    at("Thin the wolves", "The forest north of Hearthfen · 4/5"), at("Tell Sera"), at("Gather for a Stone Pick", "", true),
  ].map((c) => c!);
  assert.deepEqual(line.map((c) => [c.stage, c.step, c.of, c.mark, ...c.needs.map((n) => `${n.name} ${n.have}/${n.n}`)]), [
    ["speak", 1, 3, "goal"], ["hunt", 2, 3, "goal", "Wolves 0/5"], ["dress", 2, 3, "goal", "Wolves 2/5"],
    ["hunt", 2, 3, "goal", "Wolves 4/5"], ["return", 3, 3, "goal"], ["done", 3, 3, "board"],
  ]);
  assert.equal(line[5].pay, "Earned 120 XP, 25 crowns, 2 leather");
  assert.match(line[5].where, /^Next: Gather for a Stone Pick,/, "the next objective is never hidden");
});

test("only Sera's work is dressed up, and only the game says it is finished", () => {
  assert.equal(at("Find Cookie's Castle"), null);
  const bare = wolfLoop({ objective: "Thin the wolves", sub: "x · 1/5", answered: false, sheathed: "Stone Knife" })!;
  assert.deepEqual([bare.stage, bare.act, bare.needs[0].have], ["equip", "equip", 1], "no one is sent at wolves with bare hands");
  assert.equal(at("Dress the deer", "x · 1/3"), null);
  assert.ok(questAnswered("q_wolves", { title: "Wolves at Dusk", sub: "Quest complete · 120 XP" }));
  assert.ok(!questAnswered("q_wolves", { title: "Level 2", sub: "Health 110" }));
  assert.ok(!questAnswered("q_wolves", null));
});

test("a goal is handed over once; the hide reaches a world built later", () => {
  setLoopGoal({ ang: 1, dist: 20 });
  assert.deepEqual(takeLoopGoal(), { ang: 1, dist: 20 });
  assert.equal(takeLoopGoal(), null);
  setHung("hide", true);
  const heard: boolean[] = [];
  onHung("hide", (v) => heard.push(v));
  setHung("hide", true); setHung("hide", false);
  assert.deepEqual(heard, [true, false]);
  const lantern: boolean[] = [];
  onHung("lantern", (v) => lantern.push(v));
  setHung("hide", true);
  assert.deepEqual(lantern, [false], "each keepsake answers to its own giver");
});
