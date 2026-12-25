import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resourceNodeLabel } from "./resourceNodeLabel.ts";

// Trees say chops left, or the axe they still want. Seams say strikes
// and the pick. A rock, plant or ore pile only said "Gather" and a name.

const node = (over: Partial<Parameters<typeof resourceNodeLabel>[0]> = {}) => resourceNodeLabel({
  name: "Copper", left: 3, max: 3, tier: 2, toolTier: 2, tool: "pick", sealed: false, ...over,
});

test("a node you can take says how much is left, the way a tree does", () => {
  assert.equal(node(), "Gather Copper · 3/3");
  assert.equal(node({ name: "Flint", left: 1, max: 3, tier: 0, toolTier: 0 }), "Gather Flint · 1/3");
  assert.equal(node({ name: "Coal", left: 2, max: 4, tier: 3, toolTier: 4 }), "Gather Coal · 2/4");
  assert.equal(node({ name: "  Stone  ", left: 3, max: 3, tier: 0, toolTier: 0, tool: "pick" }), "Gather Stone · 3/3");
});

test("ore you cannot break says the pick, and does not pretend a count is enough", () => {
  assert.equal(node({ toolTier: 0 }), "Gather Copper · needs a tier 2 pick");
  assert.equal(node({ name: "Iron", tier: 4, toolTier: 2, left: 4, max: 4 }), "Gather Iron · needs a tier 4 pick");
  assert.equal(node({ name: "Oak", tier: 2, toolTier: 0, tool: "axe" }), "Gather Oak · needs a tier 2 axe");
  assert.equal(node({ tool: "hammer", toolTier: 1 }), "Gather Copper · needs a tier 2 pick");
});

test("a tier under 2 needs no tool, and a seal is left to the spoken line", () => {
  assert.equal(node({ name: "Marigold", tier: 0, toolTier: 0, left: 2, max: 3 }), "Gather Marigold · 2/3");
  assert.equal(node({ name: "Iron", tier: 4, toolTier: 0, sealed: true, left: 4, max: 4 }), "Gather Iron · 4/4");
  assert.equal(node({ sealed: true, toolTier: 0 }), "Gather Copper · 3/3");
});

test("a bad count does not invent a fraction, and a blank name still reads", () => {
  assert.equal(node({ left: 3.9, max: 3.2 }), "Gather Copper · 3/3");
  assert.equal(node({ left: -2, max: 3 }), "Gather Copper · 0/3");
  assert.equal(node({ left: Number.NaN, max: 3 }), "Gather Copper");
  assert.equal(node({ left: 2, max: Number.POSITIVE_INFINITY }), "Gather Copper");
  assert.equal(node({ left: 1, max: 0 }), "Gather Copper");
  assert.equal(node({ name: "  ", tier: 0, toolTier: 0 }), "Gather It · 3/3");
  assert.equal(node({ tier: Number.NaN, toolTier: 0 }), "Gather Copper · 3/3");
  assert.equal(node({ toolTier: Number.NaN }), "Gather Copper · needs a tier 2 pick");
});

test("the resource prompt uses the helper once, and trees and seams keep their own lines", () => {
  const src = readFileSync(new URL("../game/Game.ts", import.meta.url), "utf8");
  assert.ok(src.includes('import { resourceNodeLabel } from "../ui/resourceNodeLabel";'), "resource prompt does not use the helper");
  assert.equal(src.split("resourceNodeLabel(").length - 1, 1, "resource prompt is built more than once");
  assert.equal(src.includes('return "Gather " + item(n.item).name'), false, "a surface node still says only Gather and a name");
  assert.ok(src.includes("if (left <= 0) return null;"), "a spent node is no longer hidden");
  assert.ok(src.includes("if (n.seam) return seamLabel(n);"), "a seam no longer uses its own label");
  assert.ok(src.includes("if (n.tier < 2) return `Chop tree · ${left}/${n.max}`;"), "a young tree no longer says chops left");
  assert.ok(src.includes("? `${item(n.item).name} · needs a tier ${n.tier} axe`"), "a tree you cannot cut no longer says the axe");
  assert.ok(src.includes(": `Chop ${item(n.item).name} · ${left}/${n.max}`;"), "a tree you can cut no longer says chops left");
  const call = src.slice(src.indexOf("if (!n.growTree)"));
  assert.ok(call.includes("const tool = nodeTool(n);"), "the tool is not read once");
  assert.ok(call.includes("sealed: !!(n.seal && !seals.includes(n.seal))"), "a seal is not passed through");
  assert.ok(call.includes("toolTier: tool === \"axe\" ? axeTier() : toolTier()"), "the held tool tier is not the one the swing checks");
});
