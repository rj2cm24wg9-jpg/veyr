import assert from "node:assert/strict";
import { test } from "node:test";
import { Pace, resolveGfx } from "../game/engine/gfx.ts";
import { CONSOLE_GFX, TV_DEFAULTS, chooseConsole, choosePlatform, parsePlatform, parseTv, recommend, tvRatio, tvZoom } from "./platform.ts";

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
  const r = tvRatio(2, 3840, 2160, 1920 * 1080);
  assert.ok(Math.abs(3840 * 2160 * r * r - 1920 * 1080) < 1);
  assert.equal(tvRatio(1, 1280, 720, 1920 * 1080), 1);
});

test("a steady 30 is not mistaken for a slow machine, and a slow one still is", () => {
  // the game feeds the pacer real * cap / 60
  const run = (fps: number, cap: number) => { const p = new Pace(); let low = 1; for (let i = 0; i < fps * 30; i++) { p.frame(((1 / fps) * cap) / 60); low = Math.min(low, p.share); } return low; };
  assert.equal(run(30, 30), 1);
  assert.ok(run(20, 30) < 1);
});

test("each console starts on settings its preset can hold", () => {
  assert.deepEqual([CONSOLE_GFX.seriesx.quality, CONSOLE_GFX.seriess.quality, CONSOLE_GFX.one.quality], ["high", "medium", "low"]);
  assert.equal(CONSOLE_GFX.one.cap, 30);
  for (const { quality, own } of Object.values(CONSOLE_GFX)) {
    const got = resolveGfx(quality, own);
    for (const [k, v] of Object.entries(own)) assert.equal(got[k as keyof typeof got], v, `${quality} ${k}`);
  }
});

test("a phone gets its own graphics back after Xbox mode is tried on it", () => {
  const store = new Map<string, string>([["veyrmarch.quality", "high"], ["veyrmarch.preset", "ultra"], ["veyrmarch.gfx", '{"grass":1}']]);
  const g = globalThis as Record<string, unknown>;
  const kept = [g.localStorage, g.document, g.innerWidth, g.innerHeight];
  const root = { dataset: {}, style: { setProperty() {}, removeProperty() {} } };
  Object.defineProperty(g, "localStorage", { value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) }, configurable: true, writable: true });
  Object.assign(g, { document: { documentElement: root }, innerWidth: 1280, innerHeight: 720 });
  try {
    let last: unknown[] = [];
    const api = { setQuality: (q: string) => { last = [q, {}]; store.set("veyrmarch.quality", q === "ultra" ? "high" : q); store.set("veyrmarch.preset", q); store.set("veyrmarch.gfx", "{}"); }, setGfx: (own: object) => { last[1] = own; store.set("veyrmarch.gfx", JSON.stringify(own)); } };
    choosePlatform("mobile", api);
    assert.deepEqual(last, [], "a first choice of Mobile leaves the graphics alone");
    choosePlatform("xbox", api);
    chooseConsole("one", api);
    assert.deepEqual(last, ["low", CONSOLE_GFX.one.own]);
    choosePlatform("mobile", api);
    assert.deepEqual(last, ["ultra", { grass: 1 }]);
    choosePlatform("xbox", api);
    assert.deepEqual(last, ["low", CONSOLE_GFX.one.own]);
  } finally {
    ["localStorage", "document", "innerWidth", "innerHeight"].forEach((k, i) => { if (kept[i] === undefined) delete g[k]; else g[k] = kept[i]; });
  }
});
