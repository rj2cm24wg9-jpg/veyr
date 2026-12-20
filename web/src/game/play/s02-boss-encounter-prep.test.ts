import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "../data/bosses.ts";

// Proposed S01 anchors. Gaps model required progression without inventing boss identities.
const anchors = new Map([[1, "cookie"], [2, "bram"], [5, "boe"], [11, "finlay"], [14, "grave_king"], [15, "stevie"]]);
const order = Array.from({ length: 15 }, (_, i) => anchors.get(i + 1) ?? `slot-${i + 1}`);
function eligible(done: string[], id: string) {
  return done.length < order.length && done.every((boss, i) => boss === order[i]) && order[done.length] === id;
}

test("S01 anchors retain existing flags and Stevie is terminal", () => {
  for (const [slot, id] of anchors) assert.equal(BOSSES[id].flag, order[slot - 1]);
  assert.equal(new Set(order).size, 15);
  assert.equal(order.at(-1), "stevie");
});

test("every prefix admits only the next slot, including all nine gaps", () => {
  for (let n = 0; n <= order.length; n++) {
    const done = order.slice(0, n);
    for (const id of [...order, "optional"]) assert.equal(eligible(done, id), order.indexOf(id) === n);
  }
  assert.equal(eligible(["bram"], "bram"), false);
});
