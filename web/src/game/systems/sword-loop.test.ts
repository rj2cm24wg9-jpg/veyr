import { test } from "node:test";
import assert from "node:assert/strict";
import { swordLoop, type SwordView } from "./sword-loop.ts";

const at = (objective: string, bag: Record<string, number> = {}, v: Partial<SwordView> = {}) =>
  swordLoop({ objective, count: (id) => bag[id] ?? 0, atForge: false, made: "", ...v });
const ALL = { mat_copper: 5, mat_wood: 1, mat_flint: 1 };

test("gather, forge, armed: one step at a time, counted and pointed at", () => {
  const line = [
    at("Gather for a Copper Sword", { mat_copper: 2, mat_wood: 4 }), at("Gather for a Copper Sword", { mat_copper: 5 }), at("Gather for a Copper Sword", { mat_copper: 6, mat_wood: 1 }),
    at("Make a Copper Sword", ALL), at("Make a Copper Sword", ALL, { atForge: true }), at("Find Cookie's Castle", {}, { made: "done" }),
  ].map((c) => c!);
  assert.deepEqual(line.map((c) => [c.title, c.step, c.mark, c.act ?? "", ...c.needs.map((n) => `${n.name} ${n.have}/${n.n}`)]), [
    ["Gather copper", 1, "mat_copper", "", "Copper 2/5", "Wood 1/1", "Flint 0/1"],
    ["Gather wood", 1, "mat_wood", "", "Copper 5/5", "Wood 0/1", "Flint 0/1"],
    ["Gather flint", 1, "mat_flint", "", "Copper 5/5", "Wood 1/1", "Flint 0/1"],
    ["Make a Copper Sword", 2, "goal", "", "Copper 5/5", "Wood 1/1", "Flint 1/1"],
    ["Make a Copper Sword", 2, null, "craft", "Copper 5/5", "Wood 1/1", "Flint 1/1"],
    ["Armed for the road", 3, "goal", ""],
  ]);
  assert.equal(line[5].pay, "Copper Sword: 14 damage to the knife's 10");
  assert.match(line[5].where, /^Next: Find Cookie's Castle,/, "the next objective is never hidden");
});

test("it speaks only when the game asks for the sword, and once made it never starts again", () => {
  assert.equal(at("Find Cookie's Castle"), null);
  assert.equal(at("Gather for a Stone Pick"), null, "a pick lost on the way is ordinary work");
  assert.equal(at("Gather for a Copper Sword", {}, { made: "over" }), null);
});
test("when something comes before the objective line, the words and the marker both say so", () => {
  const c = at("Find Cookie's Castle", {}, { made: "done", next: { title: "Speak to Sera", mark: "sera" } })!;
  assert.equal(c.where, "Next: Speak to Sera, then north to Cookie");
  assert.equal(c.mark, "sera");
});
