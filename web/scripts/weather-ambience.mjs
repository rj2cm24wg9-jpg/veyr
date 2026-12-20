// Run against Vite dev to instrument the existing Audio instance.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, OX, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "weather-ambience-out");
mkdirSync(out, { recursive: true });
const { browser, page, enter, V, errors } = await open({ url, query: "?bench=1", width: 720, height: 405, quality: "low" });
const requests = [];
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith("/audio/amb/wx_")) requests.push(path);
});

const wait = (ids) => page.waitForFunction((ids) => {
  const { audio } = window.weatherAudioCheck;
  return audio.weatherGains.size === ids.length && ids.every((id) => audio.samples.looping("wx_" + id));
}, ids, { timeout: 60000 });
const move = async (zone, region, x, z) => {
  await V("loadZone", zone);
  await V("teleport", OX[zone] + x, z, zone);
  await page.waitForFunction(([zone, region]) => {
    const s = window.weatherAudioCheck.audio.scene;
    return s?.zone === zone && s.region === region;
  }, [zone, region], { timeout: 60000 });
};
const setWeather = (state) => page.evaluate((state) => window.weatherAudioCheck.audio.weather(state), state);
const season = (value) => page.evaluate((value) => window.weatherAudioCheck.audio.season(value), value);
const gain = (id) => page.evaluate((id) => window.weatherAudioCheck.audio.weatherGains.get("wx_" + id), id);

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requests, []);
  console.log("ok   Low title fetched no weather or season loops after unlock");

  await enter("Weather Tester");
  await V("renderMin", 8);
  await V("god", true);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const descriptor = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", {
      ...descriptor,
      get() {
        window.weatherAudioCheck = { audio: this, thunder: 0 };
        return descriptor.get.call(this);
      },
    });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", descriptor);
    const { audio } = window.weatherAudioCheck;
    audio.setMuted(false);
    const nature = audio.nature;
    audio.nature = function (id) {
      const recorded = nature.call(this, id);
      if (id === "thunder" && recorded) window.weatherAudioCheck.thunder++;
      return recorded;
    };
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.weatherAudioCheck.audio.ctx?.state === "running");
  await wait([]);
  assert.deepEqual(requests, []);
  await V("setHour", 13);
  await move("kingdom", "market", 5, -6);
  await setWeather({ precipitation: "rain", intensity: 0.3, wind: 0.25 });
  await wait(["rain"]);
  const light = await gain("rain");
  await setWeather(null);
  await V("setWeather", "storm");
  await wait(["rain", "gust"]);
  assert.ok((await gain("rain")) > light);
  await page.waitForFunction(() => window.weatherAudioCheck.thunder > 0, undefined, { timeout: 90000 });
  console.log("ok   Market light rain to live storm: rain gain rose, gusts and existing recorded thunder played");
  await page.screenshot({ path: join(out, "market-storm.png") });

  await page.evaluate(() => {
    const check = window.weatherAudioCheck;
    check.audio.samples.loops.get("wx_rain").source.addEventListener("ended", () => { check.rainEnded = true; }, { once: true });
  });
  await move("castle", "dungeon", 5, 12);
  await wait(["roof", "gust"]);
  await page.waitForFunction(() => window.weatherAudioCheck.rainEnded, undefined, { timeout: 15000 });
  console.log("ok   Castle uses roof rain instead of outdoor rain");
  await V("setWeather", "clear");
  await move("burger", "bun_gate", 0, 10);
  await V("setHour", 13);
  await season("spring");
  await wait(["birds"]);
  console.log("ok   Bun Gate spring: daytime birds");
  await season("summer");
  await wait(["insects"]);
  const dayInsects = await gain("insects");
  await V("setHour", 23);
  await page.waitForFunction((day) => window.weatherAudioCheck.audio.weatherGains.get("wx_insects") > day, dayInsects);
  console.log("ok   Bun Gate summer: insects increase at night");
  await V("setHour", 13);
  await season("autumn");
  await wait(["leaves"]);
  console.log("ok   Bun Gate autumn: leaves");
  await season("winter");
  await wait(["gust"]);
  const winter = await gain("gust");
  await V("setWeather", "snow");
  await setWeather({ precipitation: "snow", intensity: 0.9, wind: 0.35 });
  await page.waitForFunction((winter) => window.weatherAudioCheck.audio.weatherGains.get("wx_gust") > winter, winter);
  await wait(["gust"]);
  console.log("ok   Bun Gate winter: snow strengthens wind without rain");
  await page.screenshot({ path: join(out, "bun-gate-snow.png") });

  await season(null);
  await V("setWeather", "clear");
  await move("kingdom", "millcross", -96, -60);
  await wait([]);
  console.log("ok   Millcross clear: zone change released the local snow override");
  for (const id of ["rain", "roof", "gust", "birds", "insects", "leaves"]) {
    assert.equal(requests.filter((path) => path.includes(`/wx_${id}.`)).length, 1, id);
  }
  console.log(`ok   six recordings fetched once (${requests.map((path) => path.split(".").at(-1)).join(", ")})`);
  assert.deepEqual(errors, []);
  console.log("ok   no page or console errors");
} finally {
  await browser.close();
}
