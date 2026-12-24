import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadingMeter } from "./loadingPercent.ts";

test("a determinate load is spoken as whole percent", () => {
  assert.deepEqual(loadingMeter(0.42, false), { text: "42%", valueText: "42 percent" });
  assert.deepEqual(loadingMeter(0), { text: "0%", valueText: "0 percent" });
  assert.deepEqual(loadingMeter(0.01), { text: "1%", valueText: "1 percent" });
  assert.deepEqual(loadingMeter(1), { text: "100%", valueText: "100 percent" });
  assert.deepEqual(loadingMeter(0.425), { text: "43%", valueText: "43 percent" });
  assert.deepEqual(loadingMeter(0.994), { text: "99%", valueText: "99 percent" });
  assert.deepEqual(loadingMeter(0.995), { text: "100%", valueText: "100 percent" });
});

test("indeterminate and travel loading say nothing about a percent", () => {
  assert.deepEqual(loadingMeter(undefined, true), { text: "Loading…" });
  assert.deepEqual(loadingMeter(undefined, false), { text: "Loading…" });
  assert.deepEqual(loadingMeter(undefined), { text: "Loading…" });
  assert.deepEqual(loadingMeter(0.42, true), { text: "Loading…" });
  assert.deepEqual(loadingMeter(0, true), { text: "Loading…" });
  assert.equal(loadingMeter(0.42, true).valueText, undefined);
  assert.equal(loadingMeter(undefined).valueText, undefined);
});

test("the loading meter speaks the same percent it shows", () => {
  const src = readFileSync(new URL("./ZoneLoading.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { loadingMeter } from "./loadingPercent";'), "meter does not use the helper");
  assert.ok(src.includes("const meter = loadingMeter(progress, indeterminate);"), "meter is not computed once");
  assert.ok(src.includes("aria-label={label}"), "loading label was dropped");
  assert.ok(src.includes("aria-valuetext={meter.valueText}"), "determinate progress does not speak the percent");
  assert.ok(src.includes('<span aria-hidden="true">{meter.text}</span>'), "visible percent is not hidden from the name");
  assert.equal(src.split("Math.round(progress * 100)").length - 1, 0, "percent is rounded outside the helper");
  assert.equal(src.split("loadingMeter(").length - 1, 1, "loadingMeter is called more than once");
});
