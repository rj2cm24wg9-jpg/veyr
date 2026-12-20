import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "elite-stingers-gameplay-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 850, height: 480, quality: "low", seed: 37 });
const { page, V } = h;
page.setDefaultTimeout(90000);
const requests = [];
const capture = /^\/audio\/sfx\/(elite|boss)_.*\.opus$/;
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (capture.test(path)) requests.push(path);
});
const wait = (fn, data) => page.waitForFunction(fn, data, { timeout: 90000, polling: 150 });
const hasButton = (label) => wait((label) => [...document.querySelectorAll("button")].some((button) =>
  !button.disabled && button.textContent.trim() === label), label);
const beat = (method, type, actor) => wait(([method, type, actor]) =>
  window.encounterAudioTrace?.some(([key, event]) =>
    key === method && event?.type === type && (event.elite ?? event.boss) === actor), [method, type, actor]);

try {
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.muted", "0");
    window.encounterAudioTrace = [];
  });

  await page.goto(url + "?bench=1&tier=low");
  await page.waitForSelector(".vm-title");
  assert.ok(await h.click("^Single Player"));
  await hasButton("New Character");
  assert.ok(await h.click("^New Character$"));
  await page.fill(".vm-creator:not(.vm-select) input", "Encounter Audio");
  assert.ok(await h.click("^Create$"));
  await wait(() => !!document.querySelector(".vm-select"));
  assert.ok(await h.click("^Play$"));
  await hasButton("New World");
  assert.ok(await h.click("^New World$"));
  await hasButton("Create");
  assert.ok(await h.click("^Create$"));
  await wait(() => window.__veyr?.state().mode === "play");
  await wait(() => !document.querySelector(".vm-fade") || Number(getComputedStyle(document.querySelector(".vm-fade")).opacity) === 0);
  console.log("ok   entered single-player on Low with no direct Audio calls");
  await V("renderMin", 8);
  await page.evaluate(async () => {
    const module = performance.getEntriesByType("resource").find(({ name }) => new URL(name).pathname === "/src/game/engine/audio.ts");
    if (!module) throw new Error("game Audio module not loaded; run against Vite dev");
    const { Audio } = await import(module.name);
    for (const key of ["elite", "boss", "prepareBossAudio"]) {
      const original = Audio.prototype[key];
      Audio.prototype[key] = function (event) {
        window.encounterAudio = this;
        const result = original.call(this, event);
        const ducked = key === "elite" && this.eliteUntil > 0 && this.levels().rec < this.vol.music;
        window.encounterAudioTrace.push([key, event, ducked]);
        return result;
      };
    }
  });
  await V("god", true);
  assert.deepEqual(requests, [], "no encounter samples fetched before a fight");
  const warlord = (await V("zoneMobs", "over")).find((mob) => mob.k === "warlord" && mob.alive);
  assert.ok(warlord);
  await V("teleport", warlord.x + 24, warlord.z, "over");
  await h.settle(3);
  await V("teleport", warlord.x + 2, warlord.z, "over");
  await wait(() => window.__veyr.zoneMobs("over").some((mob) => mob.k === "warlord" && mob.st === "chase"));
  await beat("elite", "engage", "warlord");
  assert.ok(await page.evaluate(() => window.encounterAudioTrace.some(([key, event, ducked]) =>
    key === "elite" && event.elite === "warlord" && event.type === "engage" && ducked)));
  await wait(() => window.encounterAudio.samples.has("elite_warlord_engage"));
  await wait(() => window.encounterAudio.eliteUntil === 0);
  await V("hitMob", "warlord", 10000);
  await beat("elite", "defeat", "warlord");
  await wait(() => window.encounterAudio.samples.has("elite_warlord_defeat"));
  await h.settle(6);
  const eliteBeats = await page.evaluate(() => window.encounterAudioTrace.filter(([key]) => key === "elite").map(([, event]) => event.type));
  assert.deepEqual(eliteBeats, ["engage", "defeat"]);
  console.log("ok   entering the Ironclad Warlord's range and landing a blow produced one engage and one defeat; ducking recovered");
  await page.screenshot({ path: join(out, "elite-warlord-gameplay.png") });

  assert.ok(await V("loadZone", "castle"));
  await V("teleport", 1200, 104, "castle");
  await V("beat");
  await wait(() => ["idle", "waddle"].includes(window.__veyr.bossState("cookie")?.st));
  const position = await V("bossState", "cookie");
  await V("teleport", position.x + 2, position.z, "castle");
  await beat("boss", "telegraph", "cookie");
  await wait(() => window.encounterAudio.samples.has("boss_victory"));
  assert.ok(await V("rematch", "cookie"));
  await wait(() => ["idle", "waddle"].includes(window.__veyr.bossState("cookie")?.st));
  const cookie = await V("bossState", "cookie");
  assert.ok(await V("strike", "cookie", Math.ceil(cookie.max * 0.45)));
  await beat("boss", "phase", "cookie");
  await wait(() => ["idle", "waddle"].includes(window.__veyr.bossState("cookie")?.st));
  assert.ok(await V("strike", "cookie", 10000));
  await beat("boss", "death", "cookie");
  await beat("boss", "victory", "cookie");
  await h.settle(6);
  const trace = await page.evaluate(() => window.encounterAudioTrace);
  assert.equal(trace.filter(([key]) => key === "prepareBossAudio").length, 2);
  assert.equal(trace.filter(([key, event]) => key === "boss" && event.type === "victory").length, 1);
  for (const type of ["telegraph", "phase", "enrage", "death", "victory"]) {
    assert.equal(requests.filter((path) => path.endsWith(`/boss_${type}_1.opus`)).length, 1, type);
  }
  for (const type of ["engage", "defeat"]) {
    assert.equal(requests.filter((path) => path.endsWith(`/elite_warlord_${type}_1.opus`)).length, 1, type);
  }
  console.log("ok   Cookie arena entry and rematch produced preload, tell, phase, death and one victory; all seven Opus takes fetched once");
  await page.screenshot({ path: join(out, "elite-stingers-gameplay.png") });

  for (const [kind, zone] of [
    ["horse", "castle"], ["kennelmaster", "kennel"], ["witch", "mire"],
    ["standard_bearer", "waste"], ["grave_confessor", "waste"],
  ]) {
    console.log(`     loading ${kind} in ${zone}`);
    assert.ok(await V("loadZone", zone));
    const target = (await V("zoneMobs", zone)).find((mob) => mob.k === kind && mob.alive);
    assert.ok(target, kind);
    await V("teleport", target.x + 32, target.z, zone);
    await h.settle(3);
    await V("teleport", target.x + 2, target.z, zone);
    await beat("elite", "engage", kind);
    await wait((kind) => window.encounterAudio.samples.has(`elite_${kind}_engage`), kind);
    assert.equal((await V("hitMob", kind, 10000))?.alive, false, kind);
    await beat("elite", "defeat", kind);
    await wait((kind) => window.encounterAudio.samples.has(`elite_${kind}_defeat`), kind);
    const beats = await page.evaluate((kind) => window.encounterAudioTrace
      .filter(([key, event]) => key === "elite" && event.elite === kind)
      .map(([, event]) => event.type), kind);
    assert.deepEqual(beats, ["engage", "defeat"], kind);
    for (const type of beats) {
      assert.equal(requests.filter((path) => path.endsWith(`/elite_${kind}_${type}_1.opus`)).length, 1, `${kind} ${type}`);
    }
    console.log(`ok   ${kind}: one gameplay engage and defeat, both dedicated samples fetched once and decoded`);
  }
  assert.ok(!requests.some((path) => /\/elite_(engage|defeat)_1\.opus$/.test(path)), "dedicated fights did not fetch shared takes");
  await page.screenshot({ path: join(out, "elite-dedicated-gameplay.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors; no direct Audio hook calls");
} catch (error) {
  console.error(await page.evaluate(() => ({
    player: window.__veyr?.state(), warlord: window.__veyr?.zoneMobs("over").find((mob) => mob.k === "warlord"),
    trace: window.encounterAudioTrace?.slice(-10),
    engineUrls: performance.getEntriesByType("resource").map((entry) => entry.name).filter((url) => url.includes("engine/audio.ts")),
  })).catch(() => null), { requests, errors: h.errors });
  throw error;
} finally {
  await h.browser.close();
}
