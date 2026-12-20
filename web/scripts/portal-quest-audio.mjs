// Run against Vite dev to inspect the live bus without shipping debug hooks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "portal-quest-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 720, height: 405, quality: "low" });
const { page } = h;
const paths = [];
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (path.startsWith("/audio/sfx/pq_")) paths.push(path);
});
const quests = [
  { type: "start", questId: "road" },
  { type: "objective", questId: "road", stage: "arch" },
  { type: "complete", questId: "road" },
  { type: "failed", questId: "other-road" },
  { type: "chapter", chapterId: "first" },
  { type: "discovery", placeId: "arch" },
];
const musicIds = quests.map(({ type }) => `pq_${type}`);
const realmIds = ["pq_depart", "pq_arrive", "pq_waystone"];
const trigger = (bus, events) => page.evaluate(({ bus, events }) => {
  const { audio, played } = window.portalQuestCheck;
  played.length = 0;
  events.forEach((event) => audio[bus](event));
  return played.slice();
}, { bus, events });
const ready = (ids) => page.waitForFunction((ids) => ids.every((id) => window.portalQuestCheck.audio.samples.has(id)), ids);

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(paths, []);
  console.log("ok   Low title fetched no realm or quest audio after unlock");
  await h.enter("Portal Tester");
  await h.V("renderMin", 8);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const prop = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", { ...prop, get() {
      window.portalQuestCheck = { audio: this, played: [], synth: 0 };
      return prop.get.call(this);
    } });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", prop);
    const { audio, played } = window.portalQuestCheck;
    const play = audio.samples.play;
    audio.samples.play = function (id, dest, options) {
      const recorded = play.call(this, id, dest, options);
      if (id.startsWith("pq_")) played.push({ id, recorded, bus: dest === audio.stinger ? "music" : dest === audio.sfx ? "effects" : "other" });
      return recorded;
    };
    const tone = audio.tone;
    audio.tone = function (...args) {
      if (args[4]?.dest === this.stinger) window.portalQuestCheck.synth++;
      return tone.apply(this, args);
    };
    audio.setMuted(false);
    audio.setMusicMuted(true);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.portalQuestCheck.audio.ctx?.state === "running" && window.portalQuestCheck.audio.scene?.mode === "play");
  assert.deepEqual(await trigger("questStinger", [quests[0]]), []);
  assert.deepEqual(paths, []);
  await page.evaluate(() => window.portalQuestCheck.audio.setMusicMuted(false));
  assert.deepEqual(await trigger("questStinger", [quests[0], quests[0]]), [{ id: "pq_start", recorded: false, bus: "music" }]);
  assert.equal(await page.evaluate(() => window.portalQuestCheck.synth), 2);
  await ready(["pq_start"]);
  assert.deepEqual(paths, ["/audio/sfx/pq_start_1.opus"]);
  console.log("ok   music mute prevents dispatch and fetch; first quest uses synth and suppresses the duplicate");
  await page.screenshot({ path: join(out, "portal-quest-audio-bus.png") });

  await h.V("loadZone", "castle");
  await page.evaluate(() => { window.portalQuestCheck.played.length = 0; });
  await h.V("teleport", OX.castle, 4, "castle");
  await page.waitForFunction(() => window.portalQuestCheck.played.some(({ id }) => id === "pq_arrive"));
  await ready(["pq_arrive"]);
  await h.V("teleport", OX.castle, 12, "castle");
  await h.V("face", 0);
  await h.settle(4);
  assert.deepEqual(await page.evaluate(() => window.portalQuestCheck.played), [{ id: "pq_arrive", recorded: false, bus: "effects" }]);
  console.log("ok   real scene edge dispatches one arrival; same-zone movement does not");
  const realms = realmIds.map((id) => ({ type: id.slice(3), eventId: "first-warp" }));
  await trigger("realm", realms);
  await ready(realmIds);
  const nextTrip = realms.map((event) => ({ ...event, eventId: "second-warp" }));
  assert.deepEqual(await trigger("realm", [...nextTrip, ...nextTrip]),
    realmIds.map((id) => ({ id, recorded: true, bus: "effects" })));
  console.log("ok   departure, arrival and waystone recordings use effects and dedupe by beat");

  await trigger("questStinger", quests.slice(1));
  await ready(musicIds);
  await page.waitForFunction(() => window.portalQuestCheck.audio.stingerUntil === 0);
  const baseline = await page.evaluate(() => window.portalQuestCheck.audio.levels());
  const recorded = quests.map((quest) => ({ ...quest, eventId: `recorded-${quest.type}` }));
  assert.deepEqual(await trigger("questStinger", [...recorded, ...recorded]),
    musicIds.map((id) => ({ id, recorded: true, bus: "music" })));
  const active = await page.evaluate(() => window.portalQuestCheck.audio.levels());
  for (const [bus, factor] of [["mus", 0.42], ["rec", 0.42], ["amb", 0.67]]) assert.ok(Math.abs(active[bus] - baseline[bus] * factor) < 1e-6, bus);
  assert.equal(active.sfx, baseline.sfx);
  await page.waitForFunction((target) => {
    const { audio } = window.portalQuestCheck;
    return audio.stingerUntil === 0 && ["mus", "rec", "amb"].every((bus) => Math.abs(audio[bus].gain.value - target[bus]) < 0.02);
  }, baseline);
  console.log("ok   six quest stingers use unducked music routing and restore soundtrack and ambience gains");
  assert.deepEqual(paths.slice().sort(), [...musicIds, ...realmIds].map((id) => `/audio/sfx/${id}_1.opus`).sort());
  console.log("ok   all nine Opus recordings fetched exactly once");
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
