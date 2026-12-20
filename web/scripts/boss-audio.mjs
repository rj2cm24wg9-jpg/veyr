// Run against Vite dev to instrument the game's Audio instance without shipping test hooks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "boss-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, query: "?bench=1", width: 720, height: 405, quality: "low" });
const { page } = h;
const requests = [];
const families = ["telegraph", "phase", "enrage", "death", "victory"];
const bosses = ["cookie", "bram", "boe", "finlay", "grave_king", "stevie"];
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith("/audio/sfx/boss_")) requests.push(path);
});

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requests, []);
  console.log("ok   Low title did not fetch boss recordings after unlock");

  await h.enter("Cue Tester");
  await h.V("renderMin", 8);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const descriptor = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", {
      ...descriptor,
      get() {
        window.bossAudioCheck = { audio: this, played: [] };
        return descriptor.get.call(this);
      },
    });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", descriptor);
    const { audio, played } = window.bossAudioCheck;
    const rec = audio.rec1;
    audio.rec1 = function (id, gain, options) {
      const recorded = rec.call(this, id, gain, options);
      if (id.startsWith("boss_")) played.push({ id, gain, rate: options.rate, recorded, positional: !!this.scope });
      return recorded;
    };
    audio.setMuted(false);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.bossAudioCheck.audio.ctx?.state === "running");
  assert.deepEqual(requests, [], "entering the world alone must not fetch boss recordings");
  const run = (events) => page.evaluate((events) => {
    const { audio, played } = window.bossAudioCheck;
    played.length = 0;
    for (const event of events) {
      const { x, y, z } = window.__veyr.state();
      audio.boss(event.type === "victory" ? event : { ...event, at: { pos: { x, y: y + 1.4, z }, eventId: event.eventId } });
    }
    return played.slice();
  }, events);

  const first = await run([{ boss: "cookie", type: "telegraph" }]);
  assert.deepEqual(first.map(({ recorded }) => recorded), [false]);
  await page.waitForFunction(() => window.bossAudioCheck.audio.samples.has("boss_telegraph"));
  assert.deepEqual(requests, ["/audio/sfx/boss_telegraph_1.opus"]);
  console.log("ok   first telegraph fell back while only its own recording loaded");

  await page.evaluate(() => {
    const { audio } = window.bossAudioCheck;
    audio.prepareBossAudio();
    audio.prepareBossAudio();
  });
  await page.waitForFunction((list) => list.every((type) => window.bossAudioCheck.audio.samples.has("boss_" + type)), families);
  for (const type of families) {
    const played = await run(bosses.map((boss) => ({ boss, type, phase: 3 })));
    assert.equal(played.length, bosses.length);
    assert.equal(requests.filter((path) => path === `/audio/sfx/boss_${type}_1.opus`).length, 1);
    for (const [i, voice] of played.entries()) {
      assert.equal(voice.id, "boss_" + type);
      assert.equal(voice.recorded, true);
      assert.equal(voice.positional, type !== "victory");
      if (i) assert.ok(voice.gain > played[i - 1].gain && voice.rate < played[i - 1].rate);
    }
    console.log(`ok   ${type}: all six profiles through the game's effects bus; one fetch`);
  }
  const [phase2, phase3] = await run([2, 3].map((phase) => ({ boss: "stevie", type: "phase", phase })));
  assert.ok(phase3.rate < phase2.rate);
  const death = { boss: "stevie", type: "death", eventId: "boss-audio-death" };
  assert.equal((await run([death, death])).length, 1);
  console.log("ok   later phase deepens; duplicate positional death is suppressed");
  await page.screenshot({ path: join(out, "boss-audio-bus.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
