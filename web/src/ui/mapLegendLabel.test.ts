import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapLegendLabel, type MapLegendKind } from "./mapLegendLabel.ts";

// The legend glyph is aria-hidden. The short word beside it was the only
// name, with no hover title. Entries are not filter toggles, so the name
// has no on or off state. PaintedMap has no map filter controls.

const VISIBLE: Record<MapLegendKind, string> = {
  me: "You",
  goal: "Objective",
  way: "Way on",
  cave: "Cave",
  shrine: "Shrine found",
  place: "Place",
  shop: "Shop",
  npc: "Person",
  ally: "Companion",
};

test("each legend entry names the mark, starting with the word already shown", () => {
  assert.equal(mapLegendLabel("me"), "You — your position on the chart");
  assert.equal(mapLegendLabel("goal"), "Objective — the goal you are tracking");
  assert.equal(mapLegendLabel("way"), "Way on — a path into another land");
  assert.equal(mapLegendLabel("cave"), "Cave — a cave mouth on this chart");
  assert.equal(mapLegendLabel("shrine"), "Shrine found — a shrine you have already reached");
  assert.equal(mapLegendLabel("place"), "Place — a named spot on this chart");
  assert.equal(mapLegendLabel("shop"), "Shop — a shop counter on this chart");
  assert.equal(mapLegendLabel("npc"), "Person — someone in this land");
  assert.equal(mapLegendLabel("ally"), "Companion — a companion marked in this land");
  for (const kind of Object.keys(VISIBLE) as MapLegendKind[]) {
    const name = mapLegendLabel(kind);
    assert.equal(name.startsWith(`${VISIBLE[kind]} — `), true, kind);
    assert.equal(name.includes(", on"), false, kind);
    assert.equal(name.includes(", off"), false, kind);
  }
});

test("the legend shares one name for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { mapLegendLabel } from "./mapLegendLabel";'), "legend does not use the label helper");
  assert.ok(src.includes("const legend = mapLegendLabel(k);"), "legend name is not computed once");
  assert.equal(src.split("mapLegendLabel(").length - 1, 1, "legend name is computed more than once");
  assert.ok(
    src.includes('<span key={k} role="img" title={legend} aria-label={legend}><i className={k}><Seal kind={k} /></i>{labels[k]}</span>'),
    "legend entry has no shared title and name, or the visible word changed",
  );
  assert.equal(src.includes("<span key={k}><i className={k}><Seal kind={k} /></i>{labels[k]}</span>"), false, "legend entry is still untitled");
  assert.ok(src.includes('<div className="vm-chart-key" role="group" aria-label="Map legend">'), "legend group name changed");
});
