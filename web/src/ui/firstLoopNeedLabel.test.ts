import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstLoopNeedLabel } from "./firstLoopNeedLabel.ts";

// Need chips print "Flint 1/2" and paint is-got. That class is visual
// only, so the chip says how many are still short, or that it is ready.
test("a short need says how many are still missing", () => {
  assert.equal(firstLoopNeedLabel({ name: "Flint", have: 0, n: 2 }), "Flint: 0 of 2, still need 2");
  assert.equal(firstLoopNeedLabel({ name: "Flint", have: 1, n: 2 }), "Flint: 1 of 2, still need 1");
  assert.equal(firstLoopNeedLabel({ name: "Fibre", have: 1, n: 3 }), "Fibre: 1 of 3, still need 2");
  assert.equal(firstLoopNeedLabel({ name: "Seasoned Wood", have: 2, n: 5 }), "Seasoned Wood: 2 of 5, still need 3");
});

test("a need is ready once the count is in", () => {
  assert.equal(firstLoopNeedLabel({ name: "Wood", have: 1, n: 1 }), "Wood: 1 of 1, ready");
  assert.equal(firstLoopNeedLabel({ name: "Copper", have: 4, n: 4 }), "Copper: 4 of 4, ready");
  // the chip's is-got class uses have >= n, so a surplus is ready too
  assert.equal(firstLoopNeedLabel({ name: "Copper", have: 5, n: 2 }), "Copper: 5 of 2, ready");
});

test("the objective card speaks each need chip from the helper", () => {
  const src = readFileSync(new URL("./FirstLoop.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { firstLoopNeedLabel } from "./firstLoopNeedLabel";'), "card does not use the need label");
  assert.equal(src.split("firstLoopNeedLabel(").length - 1, 1, "need label computed more than once");
  // em is emphasis, which ignores an author name, so the chip is an image and the label is what is spoken
  assert.ok(src.includes('role="img" aria-label={firstLoopNeedLabel(n)}'), "chip has no spoken state");
  assert.ok(src.includes('className={n.have >= n.n ? "is-got" : ""}'), "got state is no longer the count");
  assert.ok(src.includes("{n.name} {n.have}/{n.n}"), "chip no longer shows name have/n");
});
