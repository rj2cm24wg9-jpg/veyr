import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackerMeterLabel } from "./trackerMeterLabel.ts";

// Kill, delivery, and gather objectives end the detail line with " · n/m".
// That count was only more words on the line: no progressbar, no value, no hover title.
// A place line has no count and must stay a place line.

test("a trailing count is the objective's progress, spoken as n of m", () => {
  assert.deepEqual(trackerMeterLabel("The forest north of Hearthfen · 0/5"), { now: 0, max: 5, valueText: "0 of 5" });
  assert.deepEqual(trackerMeterLabel("The forest north of Hearthfen · 4/5"), { now: 4, max: 5, valueText: "4 of 5" });
  assert.deepEqual(trackerMeterLabel("Kneel by the carcass. The kill counts once it is dressed · 2/5"), { now: 2, max: 5, valueText: "2 of 5" });
  assert.deepEqual(trackerMeterLabel("Creek banks, north of the palisade · 1/2"), { now: 1, max: 2, valueText: "1 of 2" });
  assert.deepEqual(trackerMeterLabel("x · 1/5"), { now: 1, max: 5, valueText: "1 of 5" });
  assert.deepEqual(trackerMeterLabel("Bring Holt four coal · 4/4"), { now: 4, max: 4, valueText: "4 of 4" });
  assert.deepEqual(trackerMeterLabel("  Outer bailey · 0/3  "), { now: 0, max: 3, valueText: "0 of 3" });
});

test("a place line, a count that is not the ending, and a broken max are not a meter", () => {
  assert.equal(trackerMeterLabel("Workshop lane, west of the bell"), null);
  assert.equal(trackerMeterLabel("A camp of last rites, west of the road"), null);
  assert.equal(trackerMeterLabel("Open the bag → Craft. No bench needed."), null);
  assert.equal(trackerMeterLabel(""), null);
  assert.equal(trackerMeterLabel("   "), null);
  assert.equal(trackerMeterLabel("The forest north of Hearthfen"), null);
  assert.equal(trackerMeterLabel("2/5"), null);
  assert.equal(trackerMeterLabel("Bring 2/5 copper tomorrow"), null);
  assert.equal(trackerMeterLabel("The forest · 2/5 then head north"), null);
  assert.equal(trackerMeterLabel("The forest · 2/0"), null);
  assert.equal(trackerMeterLabel("The forest · 0/0"), null);
});

test("a count past the end of the bar is spoken as the end", () => {
  assert.deepEqual(trackerMeterLabel("The forest · 8/5"), { now: 5, max: 5, valueText: "5 of 5" });
  assert.deepEqual(trackerMeterLabel("The forest · 02/05"), { now: 2, max: 5, valueText: "2 of 5" });
});

test("the quest tracker exposes that count as a progress bar and on hover", () => {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { trackerMeterLabel } from "./trackerMeterLabel";'), "tracker does not use the meter helper");
  assert.ok(src.includes("const meter = trackerMeterLabel(sub);"), "the count is not read once from the detail line");
  assert.equal(src.split("trackerMeterLabel(").length - 1, 1, "the count is read more than once");
  assert.ok(src.includes('role="progressbar"'), "the count is not a progress bar");
  assert.ok(src.includes("aria-valuemin={0}"), "the bar has no minimum");
  assert.ok(src.includes("aria-valuemax={meter.max}"), "the bar maximum is not the count's max");
  assert.ok(src.includes("aria-valuenow={meter.now}"), "the bar value is not the count");
  assert.ok(src.includes("aria-valuetext={meter.valueText}"), "the bar does not speak n of m");
  assert.ok(src.includes("title={meter.valueText}"), "hover does not name the count");
  assert.ok(src.includes("title={meter?.valueText}"), "the quest name does not name the count on hover");
  assert.ok(
    src.includes('aria-controls={open && sub ? "vm-tracker-details" : undefined}'),
    "toggle no longer names the detail line it folds",
  );
  assert.ok(src.includes('<span id="vm-tracker-details">{sub}</span>'), "detail line lost its id");
  assert.ok(src.includes('aria-label={`${title}. ${shown ? "Hide" : "Show"} the quest details`}'), "the toggle's own name changed");
});
