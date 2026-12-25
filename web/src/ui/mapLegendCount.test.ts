import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapLegendCount } from "./mapLegendCount.ts";

// The legend drew a glyph and a short word, and never a count. Several
// people or caves were indistinguishable from one. The count is text on
// the entry, including one, and not a tooltip or an accessible name alone.

const VISIBLE = ["You", "Objective", "Way on", "Cave", "Shrine found", "Place", "Shop", "Person", "Companion"];

test("every legend word keeps its name and gains a count", () => {
  assert.equal(mapLegendCount("You", 1), "You · 1");
  assert.equal(mapLegendCount("Objective", 1), "Objective · 1");
  assert.equal(mapLegendCount("Way on", 1), "Way on · 1");
  assert.equal(mapLegendCount("Way on", 2), "Way on · 2");
  assert.equal(mapLegendCount("Cave", 1), "Cave · 1");
  assert.equal(mapLegendCount("Cave", 3), "Cave · 3");
  assert.equal(mapLegendCount("Shrine found", 1), "Shrine found · 1");
  assert.equal(mapLegendCount("Shrine found", 4), "Shrine found · 4");
  assert.equal(mapLegendCount("Place", 1), "Place · 1");
  assert.equal(mapLegendCount("Shop", 1), "Shop · 1");
  assert.equal(mapLegendCount("Shop", 2), "Shop · 2");
  assert.equal(mapLegendCount("Person", 1), "Person · 1");
  assert.equal(mapLegendCount("Person", 8), "Person · 8");
  assert.equal(mapLegendCount("Companion", 1), "Companion · 1");
  assert.equal(mapLegendCount("Companion", 2), "Companion · 2");
  for (const label of VISIBLE) {
    const text = mapLegendCount(label, 1);
    assert.equal(text.startsWith(`${label} · `), true, label);
    assert.equal(text.endsWith("1"), true, label);
  }
});

test("a bad count reads as zero and a fraction keeps its whole marks", () => {
  assert.equal(mapLegendCount("Person", 0), "Person · 0");
  assert.equal(mapLegendCount("Cave", -1), "Cave · 0");
  assert.equal(mapLegendCount("Shop", -0.2), "Shop · 0");
  assert.equal(mapLegendCount("Place", 1.9), "Place · 1");
  assert.equal(mapLegendCount("Way on", 2.1), "Way on · 2");
  assert.equal(mapLegendCount("Person", Number.NaN), "Person · 0");
  assert.equal(mapLegendCount("Person", Number.POSITIVE_INFINITY), "Person · 0");
  assert.equal(mapLegendCount("Person", Number.NEGATIVE_INFINITY), "Person · 0");
});

test("the legend prints the count as text and does not hide it on a title", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { mapLegendCount } from "./mapLegendCount";'), "legend does not use the count helper");
  assert.ok(src.includes("const counts = new Map<Kind, number>();"), "legend counts are not tallied");
  assert.ok(src.includes("counts.set(m.k, (counts.get(m.k) ?? 0) + 1);"), "mark counts are not gathered with the kinds");
  assert.ok(src.includes('counts.set("me", 1);'), "the player is not counted");
  assert.ok(src.indexOf('counts.set("me", 1);') < src.indexOf("mapLegendCount("), "the player count is set after the legend is drawn");
  assert.equal(src.split("mapLegendCount(").length - 1, 1, "legend count is computed more than once");
  assert.ok(
    src.includes("{mapLegendCount(labels[k], counts.get(k) ?? 0)}"),
    "legend entry does not show the count",
  );
  assert.equal(
    src.includes("<span key={k}><i className={k}><Seal kind={k} /></i>{labels[k]}</span>"),
    false,
    "legend entry still has no count",
  );
  const legend = src.slice(src.indexOf('className="vm-chart-key"'), src.indexOf("vm-chart-note"));
  assert.equal(legend.includes("title="), false, "legend count was added as a tooltip");
  assert.equal(legend.includes("aria-label={"), false, "legend count was added only as an accessible name");
  assert.ok(src.includes('<div className="vm-chart-key" role="group" aria-label="Map legend">'), "legend group name changed");
});
