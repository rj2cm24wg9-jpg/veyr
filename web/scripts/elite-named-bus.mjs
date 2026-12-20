import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = new URL("/__elite-audio-test", arg("url", "http://127.0.0.1:5173/"));
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
const out = arg("out", "elite-named-bus-out");
mkdirSync(out, { recursive: true });
const h = await open({ url: url.origin, width: 850, height: 480, quality: "low" });
const { page } = h;
const requests = [];
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (/^\/audio\/sfx\/elite_.*\.opus$/.test(path)) requests.push(path);
});

try {
  await page.route(url.href, (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><title>Named elite audio bus</title>
    <h1>Named elite audio bus · Low Chromium</h1>
    <p>Direct engine calls only; Waylay and Tollbreaker gameplay is not on main.</p>
    <button>Enable audio</button><ol></ol>`,
  }));
  await page.goto(url.href);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    window.namedAudio = new Audio();
  });
  await page.getByRole("button", { name: "Enable audio" }).click();
  await page.waitForFunction(() => window.namedAudio.ctx?.state === "running", undefined, { timeout: 15000 });
  assert.deepEqual(requests, []);
  for (const [elite, type] of [
    ["waylay", "engage"], ["waylay", "defeat"],
    ["tollbreaker", "engage"], ["tollbreaker", "phase"],
    ["tollbreaker", "enrage"], ["tollbreaker", "defeat"],
  ]) {
    const id = `elite_${elite}_${type}`;
    const attempts = await page.evaluate(({ elite, type, id }) => {
      const audio = window.namedAudio;
      const event = { elite, type, at: { pos: audio.spatialState.listener.pos, eventId: id } };
      const rec1 = audio.rec1;
      const trace = [];
      audio.rec1 = function (cue, ...args) {
        const played = rec1.call(this, cue, ...args);
        trace.push({ cue, played, spatial: this.scope?.at === event.at });
        return played;
      };
      try {
        audio.elite(event);
        audio.elite(event);
      } finally {
        audio.rec1 = rec1;
      }
      return { trace, duck: audio.eliteUntil > audio.ctx.currentTime && audio.levels().rec < audio.vol.music };
    }, { elite, type, id });
    assert.deepEqual(attempts, { trace: [{ cue: id, played: false, spatial: true }], duck: true });
    await page.waitForFunction((id) => window.namedAudio.samples.has(id), id, { timeout: 15000 });
    assert.equal(requests.filter((path) => path.endsWith(`/${id}_1.opus`)).length, 1, id);
    assert.ok(await page.evaluate(({ elite, type }) => {
      const audio = window.namedAudio;
      const voices = audio.spatialState.played;
      audio.elite({ elite, type, at: { pos: audio.spatialState.listener.pos } });
      return audio.spatialState.played > voices;
    }, { elite, type }), `${id} played the decoded take`);
    await page.evaluate((message) => {
      const li = document.createElement("li");
      li.textContent = message;
      document.querySelector("ol").append(li);
    }, `${elite} ${type} — decoded, played, deduplicated`);
  }
  await page.waitForFunction(() => {
    const audio = window.namedAudio;
    if (audio.ctx.currentTime < audio.eliteUntil) return false;
    audio.tick({ day: 1, forest: 0, water: 0, forge: 0, box: 0, boxRate: 1, indoor: false, theme: "none", intensity: 0 });
    return audio.eliteUntil === 0;
  }, undefined, { timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => window.namedAudio.samplesState.failed), []);
  assert.deepEqual(h.errors, []);
  await page.screenshot({ path: join(out, "waylay-tollbreaker-named-bus.png") });
  console.log("ok   direct bus calls only: six Opus takes fetched and played once per cue; no pre-use fetches");
  console.log("ok   first-use fallback, spatial playback, event deduplication and duck recovery; no page or console errors");
} finally {
  await h.browser.close();
}
