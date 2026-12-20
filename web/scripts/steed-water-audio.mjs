// Run against Vite dev to inspect the live bus without shipping debug hooks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "steed-water-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 720, height: 405, quality: "low" });
const { page } = h;
const requests = [];
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (path.startsWith("/audio/sfx/sw_")) requests.push(path);
});
const beats = [
  ["steed", "mount", "sw_mount"], ["steed", "dismount", "sw_dismount"],
  ["steed", "snort", "sw_snort"], ["steed", "whinny", "sw_whinny"],
  ["water", "enter", "sw_water_enter"], ["water", "exit", "sw_water_exit"],
  ["water", "wade", "sw_wade"], ["water", "stroke", "sw_stroke"],
];
const ids = [...beats.map(([, , id]) => id), "sw_hoof_soft", "sw_hoof_hard"];
const run = (fn, arg) => page.evaluate(fn, arg);
const dispatch = (events, extra) => run(({ events, extra }) => {
  const { audio, played } = window.steedWaterCheck;
  played.length = 0;
  const { x, y, z } = audio.listener.pos;
  for (const [bus, type] of events) {
    audio[bus]({ type, intensity: extra?.intensity, at: { pos: { x: x + (extra?.far ? 10000 : 3), y, z }, eventId: extra?.eventId } });
  }
  return played.slice();
}, { events, extra });
const gait = (gait, surface, speed) => run(({ gait, surface, speed }) => {
  const { audio, played } = window.steedWaterCheck;
  played.length = 0;
  audio.steed({ type: "stop" });
  for (let frame = 0; frame < 100; frame++) audio.steed({
    type: "gait", gait, surface, speed, dt: 0.02, at: { pos: audio.listener.pos },
  });
  audio.steed({ type: "stop" });
  return played.slice();
}, { gait, surface, speed });

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requests, []);
  console.log("ok   Low title fetched no steed or water audio after unlock");
  await h.enter("Steed and Water Tester");
  await h.V("renderMin", 8);
  await run(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const prop = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", { ...prop, get() {
      window.steedWaterCheck = { audio: this, played: [], synth: 0 };
      return prop.get.call(this);
    } });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", prop);
    const { audio, played } = window.steedWaterCheck;
    const rec = audio.rec1;
    audio.rec1 = function (id, gain, options) {
      const recorded = rec.call(this, id, gain, options);
      if (id.startsWith("sw_")) played.push({ id, recorded, gain, positional: !!this.scope });
      return recorded;
    };
    const hiss = audio.hiss;
    audio.hiss = function (...args) {
      if (this.scope) window.steedWaterCheck.synth++;
      return hiss.apply(this, args);
    };
    audio.setMuted(false);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.steedWaterCheck.audio.ctx?.state === "running" && window.steedWaterCheck.audio.scene?.mode === "play");
  const splash = [["water", "enter"]];
  assert.deepEqual(await dispatch(splash, { far: true }), []);
  assert.deepEqual(await dispatch(splash, { intensity: 0 }), []);
  assert.deepEqual(requests, []);
  assert.deepEqual(await dispatch(splash),
    [{ id: "sw_water_enter", recorded: false, gain: 0.60, positional: true }]);
  assert.equal(await run(() => window.steedWaterCheck.synth), 1);
  await page.waitForFunction(() => window.steedWaterCheck.audio.samples.has("sw_water_enter"));
  assert.deepEqual(requests, ["/audio/sfx/sw_water_enter_1.opus"]);
  console.log("ok   culled and zero-intensity splashes stay silent; first near splash uses synth and fetches one take");

  await dispatch(beats);
  await gait("walk", "dirt", 2);
  await gait("trot", "stone", 7.6);
  await page.waitForFunction((ids) => ids.every((id) => window.steedWaterCheck.audio.samples.has(id)), ids);
  assert.deepEqual((await dispatch(beats)).map(({ id, recorded, positional }) => [id, recorded, positional]),
    beats.map(([, , id]) => [id, true, true]));
  const half = await dispatch(splash, { intensity: 0.5 });
  assert.equal(half[0].gain, 0.30);
  assert.equal((await dispatch([...splash, ...splash], { eventId: "steed-water-repeat" })).length, 1);
  console.log("ok   saddle, vocal, entry, exit, wade and stroke route as positional recordings; intensity and dedup apply");
  const walk = await gait("walk", "grass", 2);
  const trot = await gait("trot", "wood", 7.6);
  const gallop = await gait("gallop", "dirt", 10.8);
  assert.ok(walk.length > 0 && walk.length < trot.length && trot.length < gallop.length);
  assert.ok([...walk, ...gallop].every(({ id, recorded }) => id === "sw_hoof_soft" && recorded));
  assert.ok(trot.every(({ id, recorded }) => id === "sw_hoof_hard" && recorded));
  assert.deepEqual(await gait("gallop", "dirt", 0), []);
  console.log(`ok   walk/trot/gallop dispatch ${walk.length}/${trot.length}/${gallop.length} contacts; rest is silent`);
  assert.deepEqual(requests.slice().sort(), ids.map((id) => `/audio/sfx/${id}_1.opus`).sort());
  console.log("ok   all ten Opus recordings fetched exactly once");
  await page.screenshot({ path: join(out, "steed-water-audio-bus.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
