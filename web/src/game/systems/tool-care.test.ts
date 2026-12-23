import { test } from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../content.ts";
import { chopSeconds, type Stack } from "../rules.ts";
import { choppingAxe, edgeLife, mendCost, mendEdge, mendLabel, stageAt, strokeSeconds, useEdge, usedOf, type Edges } from "./tool-care.ts";

const axe = "wpn_stone_hatchet";
const bag = (...defs: string[]): Stack[] => defs.map((def, i) => ({ uid: "u" + i, def, count: 1, equipped: false }));
test("an axe goes from keen to worn to blunt with use, no further, and is keen again once mended", () => {
  let e: Edges | undefined;
  const seen = new Set<string>();
  for (let i = 0; i < edgeLife(axe) + 5; i++) { seen.add(stageAt(axe, usedOf(e, axe, 1))); e = useEdge(e, axe, 1); }
  assert.deepEqual([...seen], ["keen", "worn", "blunt"]);
  assert.equal(usedOf(e, axe, 1), edgeLife(axe));
  assert.equal(stageAt(axe, usedOf(mendEdge(e, axe, 1), axe, 1)), "keen");
});
test("no axe is ever slower than bare hands, and a keen one is quicker than today's", () => {
  const bare = chopSeconds([]);
  for (const d of Object.values(ITEMS).filter((d) => d.family === "axe")) {
    const base = chopSeconds(bag(d.id));
    assert.ok(strokeSeconds(base, bare, "keen") < base, d.id);
    assert.ok(strokeSeconds(base, bare, "worn") <= strokeSeconds(base, bare, "blunt"));
    assert.ok(strokeSeconds(base, bare, "blunt") <= bare);
    assert.ok(strokeSeconds(base, bare, "keen") > 0.35, "the realm refuses strokes nearer together than that");
  }
  assert.equal(strokeSeconds(bare, bare, null), bare);
});
test("a new axe of the same kind starts keen; one put away and taken out again does not", () => {
  const e = useEdge({ [axe]: { u: 30, n: 1 } }, axe, 1);
  assert.equal(usedOf(e, axe, 1), 31);
  assert.equal(usedOf(e, axe, 2), 0);
});
test("the best axe carried is the one that is worn and mended", () => {
  assert.equal(choppingAxe(bag("wpn_stone_knife")), null);
  assert.equal(choppingAxe(bag(axe, "wpn_iron_axe")), "wpn_iron_axe");
});
test("every axe can be mended with common finds, and nothing else can", () => {
  for (const d of Object.values(ITEMS)) assert.equal(mendCost(d.id) !== null, d.family === "axe", d.id);
  assert.match(mendLabel(axe, () => 9), /^Sharpen: 1 Flint, 1 Fibre$/);
  assert.match(mendLabel(axe, (id) => id === "mat_fibre" ? 1 : 0), /^Wheel needs 1 Flint$/);
});
