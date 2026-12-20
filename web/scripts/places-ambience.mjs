// Run against Vite dev so the harness can instrument the existing audio instance.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, OX, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "places-ambience-out");
mkdirSync(out, { recursive: true });
const { browser, page, enter, V, errors } = await open({ url, query: "?bench=1", width: 720, height: 405, quality: "low" });
const requests = [];
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith("/audio/amb/place_")) requests.push(path);
});

const wait = (ids) => page.waitForFunction((ids) => {
  const { audio } = window.placeAudioCheck;
  return audio.placeGains.size === ids.length && ids.every((id) => audio.samples.looping("place_" + id));
}, ids, { timeout: 45000 });
const move = async (zone, region, x, z, ids) => {
  await V("loadZone", zone);
  await V("teleport", OX[zone] + x, z, zone);
  await page.waitForFunction(([zone, region]) => {
    const s = window.__veyr.state();
    return s.zone === zone && s.region === region;
  }, [zone, region], { timeout: 45000 });
  await wait(ids);
  console.log(`ok   live ${zone}/${region}: ${ids.join(", ") || "no place layer"}`);
};

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requests, []);
  console.log("ok   Low title fetched no place ambience after unlock");

  await enter("Places Tester");
  await V("renderMin", 8);
  await V("god", true);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const descriptor = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", {
      ...descriptor,
      get() {
        window.placeAudioCheck = { audio: this };
        return descriptor.get.call(this);
      },
    });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", descriptor);
    window.placeAudioCheck.audio.setMuted(false);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.placeAudioCheck.audio.ctx?.state === "running");
  await wait(["village", "hearth"]);
  assert.ok(requests.length >= 2 && requests.every((path) => /place_(village|hearth)\./.test(path)));
  console.log("ok   live over/hearthfen: only village and hearth fetched");

  await move("kingdom", "harrenvale", 26, -8, ["village"]);
  const village = await page.evaluateHandle(() => window.placeAudioCheck.audio.samples.loops.get("place_village").source);
  await move("kingdom", "market", 5, -6, ["village"]);
  assert.ok(await page.evaluate((previous) => window.placeAudioCheck.audio.samples.loops.get("place_village").source === previous, village));
  await village.dispose();
  for (const [place, gain] of [["tavern", 0.15], ["shop", 0.085], ["forge", 0.145]]) {
    await page.evaluate((place) => window.placeAudioCheck.audio.place({ type: "enter", place, intensity: 0.5 }), place);
    await wait(["hearth"]);
    assert.ok(await page.evaluate((gain) => window.placeAudioCheck.audio.placeGains.get("place_hearth") === gain, gain));
    await page.evaluate(() => window.placeAudioCheck.audio.place({ type: "leave" }));
    await wait(["village"]);
    console.log(`ok   typed ${place} override and leave to market`);
  }
  await page.screenshot({ path: join(out, "market-ambience.png") });
  await move("kingdom", "millcross", -96, -60, ["livestock", "water"]);
  await page.evaluate(() => {
    const { audio } = window.placeAudioCheck;
    const tick = audio.tick;
    audio.tick = function (input) {
      const { region } = window.placeAudioCheck;
      if (!region) return tick.call(this, input);
      return tick.call(this, { ...input, scene: { ...input.scene, zone: "kingdom", region } });
    };
  });
  for (const [region, ids] of [["barley_arch", ["gate_wind"]], ["wayfarers_rest", ["hearth", "gate_wind"]]]) {
    await page.evaluate((region) => { window.placeAudioCheck.region = region; }, region);
    await wait(ids);
    console.log(`ok   B2 frame-scene contract ${region}: ${ids.join(", ")} (synthetic region on current main)`);
  }
  await page.evaluate(() => { window.placeAudioCheck.region = null; });

  await move("burger", "bun_gate", 0, 10, ["gate_wind", "hearth"]);
  await page.screenshot({ path: join(out, "bun-gate-ambience.png") });
  await move("burger", "burger", 0, 36, []);
  await move("burger", "griddle", 0, 61, ["hearth"]);
  await move("burger", "stall", 0, 96, ["hearth", "village"]);
  await page.waitForFunction(() => window.placeAudioCheck.audio.duck > 0, undefined, { timeout: 45000 })
    .catch(async () => {
      await move("burger", "griddle", 0, 72, ["hearth"]);
      await page.waitForFunction(() => window.placeAudioCheck.audio.duck > 0, undefined, { timeout: 45000 });
    });
  const expected = await page.evaluate(() => {
    const { audio } = window.placeAudioCheck;
    return audio.ambLevel * (1 - audio.duck);
  });
  await page.waitForFunction((expected) => Math.abs(window.placeAudioCheck.audio.amb.gain.value - expected) < 0.015, expected, { timeout: 15000 });
  console.log("ok   existing ambience bus applies live combat ducking");
  for (const id of ["village", "hearth", "livestock", "water", "gate_wind"]) {
    assert.equal(requests.filter((path) => path.includes(`/place_${id}.`)).length, 1, id);
  }
  console.log(`ok   each of five recordings fetched once (${requests.map((path) => path.split(".").at(-1)).join(", ")})`);
  assert.deepEqual(errors, []);
  console.log("ok   no page or console errors");
} finally {
  await browser.close();
}
