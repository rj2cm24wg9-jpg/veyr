import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ZONES } from "../game/data/zones.ts";
import { loadingMeter } from "./loadingPercent.ts";
import { zoneLoadingTitle } from "./zoneLoadingTitle.ts";

// The loading bar names itself and, once a number exists, speaks a whole
// percent. Hover said nothing, because the progress element had no title.

test("a determinate load titles the label and the spoken percent", () => {
  const samples = [0, 0.01, 0.42, 0.425, 0.994, 0.995, 1];
  for (const zone of Object.values(ZONES)) {
    const label = `Loading ${zone.name}`;
    for (const progress of samples) {
      const meter = loadingMeter(progress, false);
      assert.equal(meter.valueText, `${meter.text.replace("%", "")} percent`);
      assert.equal(zoneLoadingTitle(label, meter.valueText), `${label}: ${meter.valueText}`);
      assert.equal(zoneLoadingTitle(label, loadingMeter(progress).valueText), `${label}: ${meter.valueText}`);
    }
  }
  assert.equal(zoneLoadingTitle("Loading Hearthfen", loadingMeter(0.42).valueText), "Loading Hearthfen: 42 percent");
  assert.equal(zoneLoadingTitle("Loading Burger Land", loadingMeter(0).valueText), "Loading Burger Land: 0 percent");
  assert.equal(zoneLoadingTitle("Loading The Lanternvein Mine", loadingMeter(1).valueText), "Loading The Lanternvein Mine: 100 percent");
});

test("boot and travel keep the loading name and add no percent", () => {
  const label = "Loading Cookie's Castle";
  assert.equal(loadingMeter(undefined, true).valueText, undefined);
  assert.equal(loadingMeter(undefined).valueText, undefined);
  assert.equal(loadingMeter(0.42, true).valueText, undefined);
  assert.equal(zoneLoadingTitle(label, loadingMeter(undefined, true).valueText), label);
  assert.equal(zoneLoadingTitle(label, loadingMeter(undefined, false).valueText), label);
  assert.equal(zoneLoadingTitle(label, loadingMeter(undefined).valueText), label);
  assert.equal(zoneLoadingTitle(label, loadingMeter(0.42, true).valueText), label);
  assert.equal(zoneLoadingTitle(label, loadingMeter(0, true).valueText), label);
  assert.equal(zoneLoadingTitle(label), label);
  assert.equal(zoneLoadingTitle(label, undefined), label);
  assert.equal(zoneLoadingTitle(label, ""), label);
});

test("the title uses the spoken percent, not the visible percent sign", () => {
  const spoken = zoneLoadingTitle("Loading The Dark Mire", loadingMeter(0.42).valueText);
  assert.equal(spoken, "Loading The Dark Mire: 42 percent");
  assert.equal(spoken.includes("42%"), false);
  assert.equal(spoken.includes("Loading…"), false);
});

test("the loading bar's title is the label joined to the spoken percent", () => {
  const src = readFileSync(new URL("./ZoneLoading.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { zoneLoadingTitle } from "./zoneLoadingTitle";'), "bar does not use the title helper");
  assert.ok(src.includes("const title = zoneLoadingTitle(label, meter.valueText);"), "title is not the label plus the spoken percent");
  assert.equal(src.split("zoneLoadingTitle(").length - 1, 1, "loading title is computed more than once");
  assert.ok(
    src.includes("<progress aria-label={label} aria-valuetext={meter.valueText} title={title} max={1} value={indeterminate ? undefined : progress} />"),
    "progress lost its name or spoken percent, or has no hover title",
  );
  assert.ok(src.includes('<span aria-hidden="true">{meter.text}</span>'), "visible percent changed");
  assert.ok(src.includes("aria-label={label}"), "loading label was dropped");
  assert.equal(src.includes("title={label}"), false, "title is the name alone");
  assert.equal(src.includes("title={meter.text}"), false, "title is the visible percent");
  assert.equal(src.includes("title={meter.valueText}"), false, "title is the spoken percent alone");
  assert.equal(src.split("`Loading ${name}`").length - 1, 1, "loading label is no longer built once");
});
