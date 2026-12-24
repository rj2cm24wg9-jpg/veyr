import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exploredProgress, unseenCaveLabel } from "./exploredProgress.ts";

// The chart's "N% explored" was plain text, so a screen reader had no
// progress value. The spoken form is a whole percent inside 0–100.
test("explored percent clamps into 0–100 and rounds to a whole number", () => {
  assert.deepEqual(exploredProgress(0), { now: 0, text: "0 percent explored" });
  assert.deepEqual(exploredProgress(42), { now: 42, text: "42 percent explored" });
  assert.deepEqual(exploredProgress(100), { now: 100, text: "100 percent explored" });
  assert.deepEqual(exploredProgress(33.4), { now: 33, text: "33 percent explored" });
  assert.deepEqual(exploredProgress(33.5), { now: 34, text: "34 percent explored" });
  assert.deepEqual(exploredProgress(0.4), { now: 0, text: "0 percent explored" });
  assert.deepEqual(exploredProgress(0.5), { now: 1, text: "1 percent explored" });
  assert.deepEqual(exploredProgress(99.5), { now: 100, text: "100 percent explored" });
  assert.deepEqual(exploredProgress(-0.4), { now: 0, text: "0 percent explored" });
  assert.deepEqual(exploredProgress(-4), { now: 0, text: "0 percent explored" });
  assert.deepEqual(exploredProgress(100.4), { now: 100, text: "100 percent explored" });
  assert.deepEqual(exploredProgress(100.5), { now: 100, text: "100 percent explored" });
  assert.deepEqual(exploredProgress(140), { now: 100, text: "100 percent explored" });
  assert.deepEqual(exploredProgress(Number.NaN), { now: 0, text: "0 percent explored" });
  assert.deepEqual(exploredProgress(Number.POSITIVE_INFINITY), { now: 0, text: "0 percent explored" });
  assert.deepEqual(exploredProgress(Number.NEGATIVE_INFINITY), { now: 0, text: "0 percent explored" });
});

// A cave not yet entered was only the "unseen" class. The row's name
// says so. An entered cave keeps the name read from its contents.
test("an unentered cave is named with its land and that it has not been entered", () => {
  assert.equal(unseenCaveLabel("An unexplored cave", "Hearthfen", false), "An unexplored cave, Hearthfen, not yet entered");
  assert.equal(unseenCaveLabel("Fernhollow", "The Medieval Kingdom", false), "Fernhollow, The Medieval Kingdom, not yet entered");
  assert.equal(unseenCaveLabel("Fernhollow", "The Medieval Kingdom", true), undefined);
  assert.equal(unseenCaveLabel("An unexplored cave", "Hearthfen", true), undefined);
});

test("the chart progress is a progress bar and unseen caves name the unentered state", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { exploredProgress, unseenCaveLabel } from "./exploredProgress";'), "chart does not use the progress helper");
  assert.ok(src.includes("const progress = exploredProgress(explored);"), "clamped percent is not computed once");
  assert.ok(
    src.includes('<span className="vm-chart-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.now} aria-valuetext={progress.text}>{explored}% explored</span>'),
    "explored percent is not a 0–100 progress bar, or the visible text changed",
  );
  assert.ok(
    src.includes("aria-label={unseenCaveLabel(c.name, c.land, c.entered)}"),
    "unseen cave name is not on the row",
  );
  assert.ok(src.includes('className={`${c.here ? "here" : ""} ${c.entered ? "" : "unseen"}`}'), "unseen class was removed");
});
