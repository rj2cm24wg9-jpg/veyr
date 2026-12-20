import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { withheldAudioFiles } from "../src/audio/delivery.ts";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "replacement-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 850, height: 480, quality: "low", seed: 37, serviceWorkers: "block" });
const { page, V } = h;
const requested = new Set();
page.on("request", (req) => requested.add(new URL(req.url()).pathname));
const wait = (fn, value) => page.waitForFunction(fn, value, { timeout: 90000 });
const markSamples = () => page.evaluate(() => window.sampleStarts.length);
const cue = (id, from) => wait(({ id, from }) => window.sampleStarts.slice(from).some(({ path, loop }) =>
  !loop && path.startsWith(`/audio/sfx/cc0_${id}_`) && path.endsWith(".opus")), { id, from });
const fetched = (stem) => wait((path) => window.decodedSamples.includes(path), `/audio/sfx/${stem}_1.opus`);

try {
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.muted", "0");
    const downloads = new WeakMap();
    const decoded = new WeakMap();
    const destinations = new Map();
    const gainTargets = new WeakMap();
    window.sampleStarts = [];
    window.decodedSamples = [];
    window.sampleGain = (path) => gainTargets.get(destinations.get(path));
    const arrayBuffer = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function () {
      const data = await arrayBuffer.call(this);
      if (this.url) downloads.set(data, new URL(this.url).pathname);
      return data;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (data, success, failure) {
      const path = downloads.get(data);
      return decode.call(this, data, (buffer) => {
        if (path) {
          decoded.set(buffer, path);
          window.decodedSamples.push(path);
        }
        success?.(buffer);
      }, failure);
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...args) {
      if (this instanceof AudioBufferSourceNode && this.loop && dest instanceof GainNode) {
        const path = decoded.get(this.buffer);
        if (path) destinations.set(path, dest.gain);
      }
      return connect.call(this, dest, ...args);
    };
    const setTargetAtTime = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (target, ...args) {
      gainTargets.set(this, target);
      return setTargetAtTime.call(this, target, ...args);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      const path = decoded.get(this.buffer);
      if (path) window.sampleStarts.push({ path, loop: this.loop });
      return result;
    };
  });
  await page.goto(url + "?bench=1&tier=low");
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/);
  await tap(page, "New Character");
  await page.fill(".vm-creator:not(.vm-select) input", "Audio Tester");
  await tap(page, "Create");
  await page.waitForSelector(".vm-select");
  await tap(page, "Play");
  await tap(page, "New World");
  await tap(page, "Create");
  await wait(() => window.__veyr?.state().mode === "play");
  assert.equal((await V("bench")).tier, "low");
  await V("renderMin", 8);
  await wait(() => !document.querySelector(".vm-fade") || Number(getComputedStyle(document.querySelector(".vm-fade")).opacity) === 0);
  await wait(() => ["wx_gust", "wx_insects", "cc0_rain", "cc0_forest", "cc0_crypt", "cc0_stream"].every((stem) =>
    window.sampleStarts.some((sample) => sample.loop && sample.path === `/audio/amb/${stem}.opus`)));
  console.log("ok   production Low: all six replacement ambience beds fetched, decoded and started as loops");

  const mark = await page.evaluate(() => window.sampleStarts.length);
  await V("face", 0);
  await page.keyboard.down("KeyW");
  try {
    await wait((from) => window.sampleStarts.slice(from).some(({ path, loop }) =>
      !loop && /^\/audio\/sfx\/step_(grass|dirt|stone|wood)_[345]\.opus$/.test(path)), mark);
  } finally {
    await page.keyboard.up("KeyW");
  }
  const step = await page.evaluate((from) => window.sampleStarts.slice(from).find(({ path }) => path.includes("/step_")).path, mark);
  console.log(`ok   walking started a decoded CC0 footstep: ${step}`);

  await V("press", "bag");
  await wait(() => window.__veyr.state().mode === "bag" && window.decodedSamples.includes("/audio/sfx/life_ui_open_1.opus"));
  await V("press", "close");
  const beforeBag = await markSamples();
  await V("press", "bag");
  await wait((from) => window.__veyr.state().mode === "bag" && window.sampleStarts.slice(from).some(({ path }) =>
    path === "/audio/sfx/life_ui_open_1.opus"), beforeBag);
  await V("press", "close");
  console.log("ok   opening the bag played a decoded CC0 UI take");

  await V("wield", "wpn_iron_axe");
  await V("swing", false);
  await wait(() => window.decodedSamples.some((path) => /^\/audio\/sfx\/wc_sw_weight_[12]\.opus$/.test(path)));
  await wait(() => window.__veyr.state().action === "none");
  const beforeSwing = await markSamples();
  await V("swing", false);
  await wait((from) => window.sampleStarts.slice(from).some(({ path }) =>
    /^\/audio\/sfx\/wc_sw_weight_[12]\.opus$/.test(path)), beforeSwing);
  console.log("ok   a melee attack played a decoded CC0 weapon swing");

  await V("setWeather", "clear");
  await wait(() => window.sampleGain("/audio/amb/cc0_rain.opus") === 0);
  await V("setWeather", "rain");
  await wait(() => window.sampleGain("/audio/amb/wx_rain.opus") > 0.05 &&
    window.sampleGain("/audio/amb/cc0_rain.opus") === 0);
  console.log("ok   rain raises the specific weather bed without layering the base rain bed");

  await wait(() => window.__veyr.state().action === "none");
  await V("press", "dodge");
  await fetched("combat_dodge");
  await wait(() => window.__veyr.state().action === "none");
  const dodgeStart = await markSamples();
  await V("press", "dodge");
  await wait((from) => window.sampleStarts.slice(from).some(({ path }) => path === "/audio/sfx/combat_dodge_1.opus"), dodgeStart);
  await wait(() => window.__veyr.state().action === "none");
  console.log("ok   player roll played the integrated dodge take");

  const { chest } = await V("anchors");
  await V("teleport", chest.x, chest.z + 1, "over");
  // The solo realm validates cache and node distance against its member row.
  assert.ok(await V("soloPlace"));
  await V("aim", chest.x, chest.z);
  await wait(() => window.__veyr.prompt() === "Open your chest");
  await V("press", "interact");
  await wait(() => window.__veyr.state().items.some(item => item.startsWith("mat_fibre:")));
  await fetched("life_ui_loot");
  console.log("ok   opening the starter chest decoded the integrated loot cue");

  const fibre = (await V("nodes", "fibre")).find(({ id }) => id === "fibre_5");
  assert.ok(fibre);
  await V("teleport", fibre.x, fibre.z + 1.2, "over");
  assert.ok(await V("soloPlace"));
  await V("aim", fibre.x, fibre.z);
  await wait(() => /gather|fibre/i.test(window.__veyr.prompt() ?? ""));
  let before = await markSamples();
  await V("press", "interact");
  await cue("fibre", before);
  await wait(() => window.__veyr.state().action === "none");
  console.log("ok   gathering from a fibre node played a CC0 fibre take");

  for (const [id, n] of [["mat_flint", 2], ["mat_wood", 1]]) await V("give", id, n);
  await V("press", "bag");
  await tap(page, /^Craft(?:\s|$)/);
  before = await markSamples();
  assert.ok(await page.evaluate(() => {
    const button = [...document.querySelectorAll(".vm-craft")].find((el) => el.querySelector("b")?.textContent === "Stone Knife")?.querySelector("button");
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }), "enabled Stone Knife recipe");
  await fetched("life_craft_success");
  await cue("quest", before);
  await wait(() => window.__veyr.state().items.some((id) => id.startsWith("wpn_stone_knife:")));
  await V("press", "close");
  console.log("ok   crafting a Stone Knife decoded the craft cue and played a CC0 quest take");

  await V("setLevel", (await V("progress")).level + 1);
  await fetched("life_ui_level");
  console.log("ok   the level-up transition decoded the integrated reward cue");

  await V("teleport", 0, 30, "over");
  const wolf = (await V("zoneMobs", "over")).find((m) => m.alive && m.k === "wolf");
  assert.ok(wolf);
  await V("teleport", wolf.x + 1.6, wolf.z, "over");
  await V("aim", wolf.x, wolf.z);
  await fetched("wild_wolf_howl");
  console.log("ok   a nearby wolf decoded the integrated wolf cue");

  await V("teleport", 0, 26, "over");
  await V("heal");
  assert.ok((await V("takeBlow", 7)).lost > 0);
  await fetched("combat_hurt");
  await wait(() => window.__veyr.state().action === "none");
  assert.ok((await V("takeBlow", 1000)).dead);
  await fetched("combat_death");
  console.log("ok   nonfatal and lethal blows decoded integrated hurt and death cues");

  assert.deepEqual(withheldAudioFiles.filter((file) => requested.has(file)), []);
  assert.deepEqual((await V("sfx")).failed, []);
  await page.screenshot({ path: join(out, "replacement-audio-gameplay.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no retired sample requests, sample failures, or page/console errors");
} finally {
  await h.browser.close();
}
