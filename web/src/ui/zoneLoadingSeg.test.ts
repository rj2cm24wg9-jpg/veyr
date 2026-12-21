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
  assert.ok(src.includes("const travel = pct === null && !indeterminate;"), "travel not derived from pct");
  assert.equal(src.split("progress === undefined").length - 1, 1, "progress-undefined still re-derived");
  assert.ok(src.includes("{pct === null ? \"Loading…\" : `${pct}%`}"), "percent text does not read pct");
});
