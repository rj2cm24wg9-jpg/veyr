// Run against Vite dev to instrument the game audio bus without shipping test hooks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "creature-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 720, height: 405, quality: "low" });
const { page } = h;
const requests = [];
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith("/audio/sfx/wild_")) requests.push(path);
});
const groups = {
  wolf: { idle: "wolf_howl", aggro: "wolf_howl" },
  blackwolf: { idle: "wolf_howl", aggro: "wolf_howl" },
  boar: { idle: "boar_grunt", aggro: "boar_grunt", attack: "boar_grunt" },
  deer: { idle: "deer_call" },
  mouse: { attack: "mouse_attack", hurt: "mouse_hurt", death: "mouse_death" },
  zombie: { aggro: "zombie_aggro", attack: "zombie_attack" },
  bird: { idle: "bird_takeoff" },
};
const run = (events) => page.evaluate((events) => {
  const { audio, played } = window.creatureCheck;
  played.length = 0;
  for (const { kind, type, centered, eventId, far } of events) {
    const { x, y, z } = audio.listener.pos;
    audio.creature({ kind, type, at: centered ? undefined : { pos: { x: x + (far ? 10000 : 3), y, z }, eventId } });
  }
  return played.slice();
}, events);

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requests, []);
  console.log("ok   Low title fetched no creature recordings after unlock");

  await h.enter("Wildlife Tester");
  await h.V("renderMin", 8);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const descriptor = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", {
      ...descriptor,
      get() {
        window.creatureCheck = { audio: this, played: [], synth: 0 };
        return descriptor.get.call(this);
      },
    });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", descriptor);
    const { audio, played } = window.creatureCheck;
    const rec = audio.rec1;
    audio.rec1 = function (id, gain, options) {
      const recorded = rec.call(this, id, gain, options);
      if (id.startsWith("wild_")) played.push({ id, recorded, positional: !!this.scope });
      return recorded;
    };
    const squeak = audio.squeak;
    audio.squeak = function () {
      window.creatureCheck.synth++;
      return squeak.call(this);
    };
    audio.setMuted(false);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.creatureCheck.audio.ctx?.state === "running");
  assert.deepEqual(requests, []);

  assert.deepEqual(await run([{ kind: "mouse", type: "hurt", far: true }, { kind: "deer", type: "attack" }]), []);
  assert.deepEqual(requests, []);
  const first = await run([{ kind: "mouse", type: "hurt" }]);
  assert.deepEqual(first, [{ id: "wild_mouse_hurt", recorded: false, positional: true }]);
  assert.equal(await page.evaluate(() => window.creatureCheck.synth), 1);
  await page.waitForFunction(() => window.creatureCheck.audio.samples.has("wild_mouse_hurt"));
  assert.deepEqual(requests, ["/audio/sfx/wild_mouse_hurt_1.opus"]);
  console.log("ok   out-of-range and unmapped beats do not fetch; first mouse hurt synthesizes and loads only its own take");

  const cues = Object.entries(groups).flatMap(([kind, beats]) =>
    Object.entries(beats).map(([type, id]) => ({ kind, type, id: "wild_" + id })));
  const warm = Array.from(new Map(cues.filter((event) => event.kind !== "blackwolf").map((event) => [event.id, event])).values());
  await run(warm);
  const ids = warm.map(({ id }) => id);
  await page.waitForFunction((ids) => ids.every((id) => window.creatureCheck.audio.samples.has(id)), ids);
  await page.waitForFunction(() => {
    const { audio } = window.creatureCheck;
    return [...audio.creatureIdleNext.values()].every((next) => next <= audio.ctx.currentTime);
  }, null, { timeout: 30000 });

  for (const [kind, beats] of Object.entries(groups)) {
    const events = Object.entries(beats).filter(([type]) => kind !== "blackwolf" || type !== "idle");
    const actual = await run(events.map(([type]) => ({ kind, type, centered: kind === "bird" })));
    assert.deepEqual(actual, events.map(([, id]) => ({ id: "wild_" + id, recorded: true, positional: kind !== "bird" })));
    console.log(`ok   ${kind}: recorded ${events.map(([type]) => type).join(", ")} through the game's effects bus`);
  }
  assert.deepEqual(await run([{ kind: "blackwolf", type: "idle" }, { kind: "bird", type: "idle" }]), []);
  const death = { kind: "mouse", type: "death", eventId: "creature-audio-death" };
  assert.equal((await run([death, death])).length, 1);
  assert.deepEqual(requests.sort(), ids.map((id) => `/audio/sfx/${id}_1.opus`).sort());
  console.log("ok   idle cooldown shares the howl across wolf kinds; duplicate replicated death suppressed; all nine takes fetched once");
  await page.screenshot({ path: join(out, "creature-audio-bus.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
