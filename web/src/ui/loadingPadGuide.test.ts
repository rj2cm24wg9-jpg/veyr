import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOADING_PAD_BOOT, LOADING_PAD_TRAVEL, loadingPadGuide } from "./loadingPadGuide.ts";

test("a television is told the loading screen leaves on its own", () => {
  assert.equal(LOADING_PAD_BOOT, "No button skips this. The title opens when it is ready.");
  assert.equal(LOADING_PAD_TRAVEL, "No button skips this. This place opens when it is ready.");
  assert.equal(loadingPadGuide("xbox", false), LOADING_PAD_BOOT);
  assert.equal(loadingPadGuide("xbox", true), LOADING_PAD_TRAVEL);
  for (const line of [LOADING_PAD_BOOT, LOADING_PAD_TRAVEL]) {
    assert.equal(/\b(A|B|X|Y|LB|RB|LT|RT|Menu|View)\b/.test(line), false, line);
    assert.equal(/press/i.test(line), false, line);
  }
});

test("a phone or a computer gets no loading pad line", () => {
  for (const platform of ["mobile", "desktop", "", "pad", null, undefined]) {
    assert.equal(loadingPadGuide(platform, false), "");
    assert.equal(loadingPadGuide(platform, true), "");
  }
});

test("the loading screen shows the television line once, under the meter", () => {
  const src = readFileSync(new URL("./ZoneLoading.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { loadingPadGuide } from "./loadingPadGuide";'), "loading screen does not use the helper");
  assert.ok(src.includes("const guide = loadingPadGuide(usePlatform(), travel);"), "guide is not taken from the platform and the trip");
  assert.equal(src.split("loadingPadGuide(").length - 1, 1, "loadingPadGuide is called more than once");
  const meter = src.indexOf('className="vm-loading-meter"');
  const line = src.indexOf("{guide && <p className=\"vm-sub\">{guide}</p>}");
  assert.ok(meter >= 0 && line > meter, "the line is not under the meter");
});
