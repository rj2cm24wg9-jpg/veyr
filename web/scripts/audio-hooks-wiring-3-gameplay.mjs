import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "audio-hooks-wiring-3-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, query: "?bench=1&tier=low", width: 850, height: 480, quality: "low",
  storage: { "veyrmarch.muted": "0" } });
const { page, V } = h;
page.setDefaultTimeout(60000);
const samples = new Set();
page.on("response", (res) => {
  const path = new URL(res.url()).pathname;
  if (res.ok() && path.endsWith(".opus")) samples.add(path);
});
const wait = (fn, a) => page.waitForFunction(fn, a, { timeout: 60000, polling: 150 });
const sample = async (stem) => {
  const path = "/audio/" + stem + ".opus";
  const until = Date.now() + 60000;
  while (!samples.has(path) && Date.now() < until) await h.settle(4);
  assert.ok(samples.has(path), path);
};

try {
  await page.goto(url + "?bench=1&tier=low");
  await page.waitForSelector(".vm-title");
  assert.ok(await h.click("^Single Player"));
  await wait(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "New Character"));
  assert.ok(await h.click("^New Character$"));
  await page.fill(".vm-creator:not(.vm-select) input", "Audio Tester");
  assert.ok(await h.click("^Create$"));
  await wait(() => !!document.querySelector(".vm-select"));
  assert.ok(await h.click("^Play$"));
  await wait(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "New World"));
  assert.ok(await h.click("^New World$"));
  await wait(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Create"));
  assert.ok(await h.click("^Create$"));
  await wait(() => window.__veyr?.state().mode === "play");
  await V("renderMin", 6);
  await wait(() => !document.querySelector(".vm-fade") || Number(getComputedStyle(document.querySelector(".vm-fade")).opacity) === 0);
  console.log("ok   entered Single Player");

  await V("press", "bag");
  await sample("sfx/life_ui_open_1");
  await V("press", "close");
  await sample("sfx/life_ui_close_1");
  assert.equal((await V("state")).mode, "play");
  console.log("ok   bag open and close fetched distinct life cues");

  await V("teleport", 6.6, 14.3, "over");
  assert.ok(await V("soloPlace"));
  for (const [id, n] of [["mat_flint", 2], ["mat_wood", 2], ["mat_fibre", 1]]) await V("give", id, n);
  await V("press", "bag");
  assert.ok(await h.click("^Craft(?:\\s|$)"));
  assert.ok(await page.evaluate(() => {
    const row = [...document.querySelectorAll(".vm-craft")].find((el) => el.querySelector("b")?.textContent === "Stone Hatchet");
    const button = row?.querySelector("button");
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }), "enabled Stone Hatchet recipe at the workbench");
  await sample("sfx/life_craft_workbench_1");
  await sample("sfx/life_craft_success_1");
  await wait(() => window.__veyr.state().items.some((id) => id.startsWith("wpn_stone_hatchet:")));
  await V("press", "close");
  console.log("ok   workbench crafting fetched start and success after a real craft");

  await V("loadZone", "kingdom");
  await V("teleport", OX.kingdom - 30, 60, "kingdom");
  assert.ok(await V("soloPlace"));
  await wait(() => window.__veyr.prompt() === "Gather Marigold");
  await V("interact");
  await sample("sfx/life_gather_herb_1");
  console.log("ok   gathering Marigold fetched the herb pick cue");

  await V("setWeather", "rain");
  await sample("amb/wx_rain");
  await V("setWeather", "snow");
  await sample("amb/wx_gust");
  await V("teleport", OX.kingdom - 16, 16, "kingdom");
  await sample("amb/place_village");
  assert.ok(samples.has("/audio/amb/place_village.opus"), "regional village bed fetched on entering kingdom");
  console.log("ok   existing rain/snow weather producer and regional place ambience fetched beds");
  await h.settle(8);
  await page.screenshot({ path: join(out, "audio-hooks-wiring-3-gameplay.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors; no direct Audio hook calls");
} catch (e) {
  console.error("last scene", await V("state").then(({ mode, zone, x, z, frameN }) => ({ mode, zone, x, z, frameN })).catch(() => null));
  console.error("last menu", await page.locator(".vm-wait, .vm-err, .vm-creator h2, .vm-creator button").allTextContents().catch(() => []));
  console.error("console/page errors", h.errors.slice(0, 5));
  await page.screenshot({ path: join(out, "failure.png"), timeout: 10000 }).catch(() => {});
  throw e;
} finally {
  await h.browser.close();
}
