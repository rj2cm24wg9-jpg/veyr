import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamicScale, PRESETS, TV_DEFAULTS, parsePlatform, parseTv, recommend, renderRatio, tvZoom } from "./platform.ts";

const XBOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox One) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

test("the suggestion follows the device; a phone with a controller is still a phone", () => {
  assert.equal(recommend({ ua: XBOX, coarse: true, pad: false }), "xbox");
  assert.equal(recommend({ ua: PHONE, coarse: true, pad: true }), "mobile");
  assert.equal(recommend({ ua: PC, coarse: false, pad: false }), "desktop");
  assert.equal(recommend({ ua: PC, coarse: false, pad: true }), "xbox");
});

test("an unknown stored platform asks again", () => {
  assert.equal(parsePlatform("xbox"), "xbox");
  for (const v of [null, "", "ps5"]) assert.equal(parsePlatform(v), null);
});

test("television settings are kept inside their ranges", () => {
  assert.deepEqual(parseTv("rubbish"), TV_DEFAULTS);
  const t = parseTv('{"size":900,"margin":-3,"console":"one","cap":45}');
  assert.deepEqual([t.size, t.margin, t.console, t.cap], [135, 0, "one", 0]);
});

test("the interface keeps one layout from 720p to 4K", () => {
  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    const z = tvZoom(w, h, 100);
    assert.ok(Math.abs(h / z - 600) < 2 && w / z >= 1000, `${w}x${h}: ${w / z}x${h / z}`);
  }
});

test("a 4K screen is drawn within the pixel budget, a small one untouched", () => {
  const r = renderRatio(2, 3840, 2160, 1920 * 1080, 1);
  assert.ok(Math.abs(3840 * 2160 * r * r - 1920 * 1080) < 1);
  assert.equal(renderRatio(1, 1280, 720, 1920 * 1080, 1), 1);
});

test("resolution falls while frames are late, stops at 60%, and climbs back slowly", () => {
  const d = new DynamicScale();
  const run = (fps: number, s: number, target = 60) => { for (let i = 0; i < fps * s; i++) d.step(1 / fps, target); };
  run(60, 10);
  assert.equal(d.value, 1);
  run(35, 60);
  assert.equal(d.value, 0.6);
  run(60, 12);
  assert.ok(d.value > 0.6 && d.value < 0.75, String(d.value));
  const before = d.value;
  assert.equal(d.step(3, 60), false, "a load is not a slow frame");
  assert.equal(d.value, before);
});

test("no preset promises more than the console was asked to hold", () => {
  assert.deepEqual([PRESETS.seriesx.quality, PRESETS.seriess.quality, PRESETS.one.quality], ["high", "medium", "low"]);
  assert.equal(PRESETS.one.cap, 30);
});
