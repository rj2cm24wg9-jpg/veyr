import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");

test("map mark order is keyed by Kind so a new mark kind cannot sort first or miss the legend", () => {
  assert.ok(src.includes("Record<Kind, number>"), "mark rank must be Record<Kind, number>");
  assert.ok(!src.includes("order.indexOf"), "sort must not use indexOf on a copied list");
});

test("map legend label carries a role so it is announced", () => {
  // The legend div carried aria-label with no role, so screen readers
  // ignored "Map legend" (same class as slice 107's readouts).
  assert.ok(src.includes('<div className="vm-chart-key" role="group" aria-label="Map legend">'), "legend label has no role");
});

test("lands list is named", () => {
  // The land chips were an unlabelled list, so a screen reader read a
  // bare run of place names (and "Not yet reached" repeats) with no
  // saying what the list is; the legend beside it is named.
  assert.ok(src.includes('<ol className="vm-lands" aria-label="Lands">'), "lands list is unlabelled");
});

test("legend kinds are gathered in one pass over the marks", () => {
  // The legend filter rescanned every mark for each of the six kinds
  // on every render; now one present-set is built from the marks.
  assert.ok(!src.includes("chart.marks.some"), "legend filter must not rescan marks per kind");
  assert.ok(src.includes("new Set(chart.marks.map((m) => m.k))"), "present kinds set missing");
});
