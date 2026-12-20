// Run against Vite dev to instrument the live audio bus without shipping debug hooks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "interaction-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 720, height: 405, quality: "low" });
const { page } = h;
const paths = [];
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (/^\/audio\/(sfx|amb)\/ix_/.test(path)) paths.push(path);
});
const groups = [
  ["door", [["open", "ix_door_open"], ["close", "ix_door_close"], ["open", "ix_gate_open", "iron"], ["close", "ix_gate_close", "iron"], ["locked", "ix_locked"]]],
  ["gate", [["open", "ix_gate_open"], ["close", "ix_gate_close"], ["locked", "ix_locked"]]],
  ["chest", [["open", "ix_chest_open"], ["close", "ix_chest_close"], ["locked", "ix_locked"]]],
  ["lever", [["pull", "ix_lever"]]],
  ["portal", [["open", "ix_portal"], ["travel", "ix_portal"]]],
];
const run = (events) => page.evaluate((events) => {
  const { audio, played } = window.interactionCheck;
  played.length = 0;
  for (const { object, type, material, eventId, far } of events) {
    const { x, y, z } = audio.listener.pos;
    audio.interact({ object, type, material, at: { pos: { x: x + (far ? 10000 : 3), y, z }, eventId } });
  }
  return played.slice();
}, events);

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(paths, []);
  console.log("ok   Low title fetched no interaction audio after unlock");
  await h.enter("Interaction Tester");
  await h.V("renderMin", 8);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const prop = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", {
      ...prop,
      get() {
        window.interactionCheck = { audio: this, played: [], synth: 0 };
        return prop.get.call(this);
      },
    });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", prop);
    const { audio, played } = window.interactionCheck;
    const rec = audio.rec1;
    audio.rec1 = function (id, gain, options) {
      const recorded = rec.call(this, id, gain, options);
      if (id.startsWith("ix_") || id === "gate") played.push({ id, recorded, positional: !!this.scope, rate: options.rate });
      return recorded;
    };
    const clack = audio.clack;
    audio.clack = function () {
      window.interactionCheck.synth++;
      return clack.call(this);
    };
    const loop = audio.samples.loop;
    audio.samples.loop = function (id, dest, fade) {
      window.interactionCheck.portalOnAmbience = dest === audio.amb;
      return loop.call(this, id, dest, fade);
    };
    audio.setMuted(false);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.interactionCheck.audio.ctx?.state === "running" && window.interactionCheck.audio.scene?.mode === "play");
  assert.deepEqual(paths, []);

  assert.deepEqual(await run([{ object: "lever", type: "pull", far: true }]), []);
  assert.deepEqual(paths, []);
  const first = await run([{ object: "lever", type: "pull" }]);
  assert.deepEqual(first.map(({ id, recorded, positional }) => [id, recorded, positional]), [["ix_lever", false, true]]);
  assert.equal(await page.evaluate(() => window.interactionCheck.synth), 1);
  await page.waitForFunction(() => window.interactionCheck.audio.samples.has("ix_lever"));
  assert.deepEqual(paths, ["/audio/sfx/ix_lever_1.opus"]);
  console.log("ok   out-of-range lever stays silent; first near lever synthesizes and fetches only its own take");

  const events = groups.flatMap(([object, beats]) => beats.map(([type, id, material]) => ({ object, type, id, material })));
  const ids = [...new Set(events.map(({ id }) => id))];
  await run(events);
  await page.waitForFunction((ids) => ids.every((id) => window.interactionCheck.audio.samples.has(id)), ids);
  for (const [object, beats] of groups) {
    const actual = await run(beats.map(([type, , material]) => ({ object, type, material })));
    assert.deepEqual(actual.map(({ id, recorded, positional }) => [id, recorded, positional]),
      beats.map(([, id]) => [id, true, true]));
    if (object === "portal") assert.ok(actual[1].rate > actual[0].rate);
    console.log(`ok   ${object}: ${beats.length} recorded positional triggers`);
  }
  const close = { object: "chest", type: "close", eventId: "interaction-chest-close" };
  assert.equal((await run([close, close])).length, 1);
  assert.deepEqual(await page.evaluate(() => {
    const { audio, played } = window.interactionCheck;
    played.length = 0;
    audio.gate();
    return played.map(({ id, recorded }) => [id, recorded]);
  }), [["ix_gate_open", true]]);
  console.log("ok   shared gate entry point prefers the new recording; duplicate chest close is suppressed");

  const portal = (type) => page.evaluate((type) => window.interactionCheck.audio.interact({ object: "portal", type }), type);
  const looping = () => page.evaluate(() => window.interactionCheck.audio.samples.looping("ix_portal_bed"));
  await portal("ambience-enter");
  await portal("ambience-enter");
  await page.waitForFunction(() => window.interactionCheck.audio.samples.looping("ix_portal_bed"));
  assert.equal(await page.evaluate(() => window.interactionCheck.portalOnAmbience), true);
  await page.screenshot({ path: join(out, "interaction-audio-bus.png") });
  await portal("ambience-leave");
  assert.equal(await looping(), false);
  await portal("ambience-enter");
  assert.equal(await looping(), true);
  await page.evaluate(() => {
    const { audio } = window.interactionCheck;
    audio.tick({ day: 1, forest: 0, water: 0, forge: 0, box: 0, boxRate: 1, indoor: false, theme: "over",
      intensity: 1, scene: { ...audio.scene, zone: audio.scene.zone + "-changed" } });
  });
  assert.equal(await looping(), false);
  assert.deepEqual(paths.sort(), [...ids.map((id) => `/audio/sfx/${id}_1.opus`), "/audio/amb/ix_portal_bed.opus"].sort());
  console.log("ok   portal loop starts on the ambience bus, leaves and restarts from cache, and stops on zone change; ten takes fetched once");
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
