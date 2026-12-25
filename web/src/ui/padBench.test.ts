import test from "node:test";
import assert from "node:assert/strict";
import { aimHint, nextQty, padHotbarMove, shortfall } from "./padBench.ts";

test("the aim hint names what A and X do in each build mode", () => {
  assert.equal(aimHint(false), "A place · Y rotate · X salvage");
  assert.equal(aimHint(true), "A salvage · X back to building");
});

test("Y steps the craft quantity up and wraps to one", () => {
  assert.equal(nextQty(1, 3), 2);
  assert.equal(nextQty(3, 3), 1);
  assert.equal(nextQty(1, 1), 1);
});

test("Y puts an item in the first free hotbar slot, or takes it off the one it is in", () => {
  assert.deepEqual(padHotbarMove([{ id: "a" }, { id: "" }, { id: "" }], "b"), { type: "assign", slot: 1 });
  assert.deepEqual(padHotbarMove([{ id: "a" }, { id: "b" }], "b"), { type: "clear", slot: 1 });
  // a full bar is the player's choice: nothing is pushed off it
  assert.equal(padHotbarMove([{ id: "a" }, { id: "c" }], "b"), null);
});

const cost = [{ id: "mat_wood", name: "Wood", n: 4, have: 4 }, { id: "mat_iron", name: "Iron Ingot", n: 1, have: 0 }];

test("a piece that cannot be paid for says what is short and where it comes from", () => {
  assert.equal(shortfall(cost, () => "Smelt at a forge"), "1 more Iron Ingot: Smelt at a forge");
  assert.equal(shortfall(cost, () => null), "1 more Iron Ingot");
  assert.equal(shortfall([cost[0]], () => "Chop"), "");
});
