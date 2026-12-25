import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { volumeSliderLabel } from "./volumeSliderLabel.ts";

// Settings volume rows show the channel and nothing else. The slider
// had a name ("Music volume") and spoke a bare percent, and a hover
// said nothing. Title and aria-valuetext share one phrase.

test("a volume slider names its channel and the current percent", () => {
  assert.equal(volumeSliderLabel("Master", 100), "Master volume, 100%");
  assert.equal(volumeSliderLabel("Music", 40), "Music volume, 40%");
  assert.equal(volumeSliderLabel("Ambience", 0), "Ambience volume, 0%");
  assert.equal(volumeSliderLabel("Effects", 5), "Effects volume, 5%");
  assert.equal(volumeSliderLabel("Music", 39.6), "Music volume, 40%");
  assert.equal(volumeSliderLabel("Music", 0.4), "Music volume, 0%");
  assert.equal(volumeSliderLabel("Effects", 99.5), "Effects volume, 100%");
});

test("settings volume sliders share that phrase for the hover and the spoken value", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('import { volumeSliderLabel } from "./ui/volumeSliderLabel";'), "settings does not use the volume label helper");
  assert.ok(app.includes("const spoken = volumeSliderLabel(name, pct);"), "channel and percent are not named once per row");
  assert.equal(app.split("volumeSliderLabel(").length - 1, 1, "volume label helper is called more than once");
  assert.ok(app.includes('aria-label={name + " volume"}'), "volume slider lost its accessible name");
  assert.ok(app.includes("title={spoken} aria-valuetext={spoken}"), "hover title and spoken value can drift");
  assert.ok(app.includes("<span>{name}</span>"), "visible channel name changed");
  assert.ok(!app.includes("aria-valuetext={`${pct}%`}"), "volume slider still speaks a bare percent");
});
