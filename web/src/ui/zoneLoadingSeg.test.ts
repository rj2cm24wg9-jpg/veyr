import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./ZoneLoading.tsx", import.meta.url), "utf8");

// The section and its progress meter each built the same
// "Loading <zone>" label; now one const feeds both.
test("loading label is built once for section and meter", () => {
  assert.equal(src.split("`Loading ${name}`").length - 1, 1, "loading label must be built once");
  assert.ok(src.includes("const label = `Loading ${name}`;"), "loading label const missing");
});

test("loading progress state is resolved once", () => {
  // Travel layout, meter value and percent text each re-derived
  // indeterminate/progress-undefined; one pct const feeds all three.
  assert.ok(src.includes("const pct = indeterminate || progress === undefined ? null : Math.round(progress * 100);"), "pct not resolved once");
  assert.ok(src.includes("const travel = unknown && !indeterminate;"), "travel not derived from unknown");
  assert.equal(src.split("progress === undefined").length - 1, 1, "progress-undefined still re-derived");
  assert.ok(src.includes("{unknown ? \"Loading…\" : `${pct}%`}"), "percent text does not read unknown/pct");
});

test("unknown percent gate is resolved once", () => {
  assert.ok(src.includes("const unknown = pct === null;"), "unknown gate const missing");
  assert.equal(src.split("pct === null").length - 1, 1, "pct null check re-derived");
});

// The section built the travel class inline in JSX while travel was
// resolved once; resolve the loading class once beside travel.
test("loading section resolves loading class once", () => {
  assert.ok(src.includes('const loadingClass = ["vm-loading", travel && "vm-loading-travel"].filter(Boolean).join(" ");'), "loading class not resolved once");
  assert.ok(src.includes("<section className={loadingClass}"), "section does not read loadingClass");
  assert.equal(src.split('travel ? "vm-loading').length - 1, 0, "travel still branched in section class");
});

// The painting branched the water path inline in JSX beside resolved
// trees/indoor; resolve waterPath once beside them.
test("zone painting resolves water path once", () => {
  assert.ok(src.includes('const waterPath = zone === "mire" ?'), "waterPath const missing");
  assert.ok(src.includes('d={waterPath}'), "water path does not read waterPath");
  assert.equal(src.split('zone === "mire"').length - 1, 1, "mire check re-derived");
});
