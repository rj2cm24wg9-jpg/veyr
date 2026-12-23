import { test } from "node:test";
import assert from "node:assert/strict";
import { copperLoop, type CopperView } from "./copper-loop.ts";
import { questAnswered } from "./wolf-loop.ts";

const at = (objective: string, bag: Record<string, number> = {}, v: Partial<CopperView> = {}) =>
  copperLoop({ objective, count: (id) => bag[id] ?? 0, atBench: false, answered: "", ...v });
const PICK = { mat_flint: 3, mat_wood: 2, mat_fibre: 1 };

test("gather, make, speak, mine, return, done: one step at a time, counted and pointed at", () => {
  const line = [
    at("Gather for a Stone Pick"), at("Gather for a Stone Pick", { mat_flint: 9 }), at("Gather for a Stone Pick", { mat_flint: 3, mat_wood: 2 }),
    at("Make a Stone Pick", PICK), at("Make a Stone Pick", PICK, { atBench: true }), at("Speak to Mara"),
    at("Bring Mara four copper", { mat_copper: 3 }), at("Bring Mara four copper", { mat_copper: 5 }), at("Gather for a Copper Sword", {}, { answered: "done" }),
  ].map((c) => c!);
  assert.deepEqual(line.map((c) => [c.title, c.step, c.mark, c.act ?? "", ...c.needs.map((n) => `${n.name} ${n.have}/${n.n}`)]), [
    ["Gather flint", 1, "mat_flint", "", "Flint 0/3", "Wood 0/2", "Fibre 0/1"],
    ["Gather wood", 1, "mat_wood", "", "Flint 3/3", "Wood 0/2", "Fibre 0/1"],
    ["Gather fibre", 1, "mat_fibre", "", "Flint 3/3", "Wood 2/2", "Fibre 0/1"],
    ["Make a Stone Pick", 2, "goal", "", "Flint 3/3", "Wood 2/2", "Fibre 1/1"],
    ["Make a Stone Pick", 2, null, "craft", "Flint 3/3", "Wood 2/2", "Fibre 1/1"],
    ["Speak to Mara", 3, "goal", ""],
    ["Mine copper", 4, "mat_copper", "", "Copper 3/4"],
    ["Return to Mara", 5, "goal", "", "Copper 4/4"],
    ["Third notice done", 5, "board", ""],
  ]);
  assert.equal(line[8].pay, "Earned 110 XP, 30 crowns, 2 bandages");
  assert.match(line[8].where, /^Next: Gather for a Copper Sword,/, "the next objective is never hidden");
});

test("once Mara is answered it never starts again, and other work is left alone", () => {
  assert.equal(at("Gather for a Stone Pick", {}, { answered: "over" }), null, "a pick wanted later, for the sword, is ordinary work");
  assert.equal(at("Gather for a Copper Sword"), null);
  assert.ok(questAnswered("q_mara", { title: "Copper for Mara", sub: "Quest complete · 110 XP" }));
  assert.ok(!questAnswered("q_mara", { title: "Wolves at Dusk", sub: "Quest complete" }));
});
