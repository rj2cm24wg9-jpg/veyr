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

try {
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.muted", "0");
    const downloads = new WeakMap();
    const decoded = new WeakMap();
    const destinations = new Map();
    const gainTargets = new WeakMap();
    window.sampleStarts = [];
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
        if (path) decoded.set(buffer, path);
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

  const beforeBag = await page.evaluate(() => window.sampleStarts.length);
  await V("press", "bag");
  await wait((from) => window.__veyr.state().mode === "bag" && window.sampleStarts.slice(from).some(({ path }) =>
    /^\/audio\/sfx\/(cc0_ui_click|ui_[23])\.opus$/.test(path)), beforeBag);
  await V("press", "close");
  console.log("ok   opening the bag played a decoded CC0 UI take");

  const beforeSwing = await page.evaluate(() => window.sampleStarts.length);
  await page.evaluate(() => {
    window.__veyr.wield("wpn_iron_axe");
    window.__veyr.press("attackDown");
    window.__veyr.press("attackUp");
  });
  await wait((from) => window.sampleStarts.slice(from).some(({ path }) =>
    /^\/audio\/sfx\/wc_sw_blade_[12]\.opus$/.test(path)), beforeSwing);
  console.log("ok   a melee attack played a decoded CC0 weapon swing");

  await V("setWeather", "clear");
  await wait(() => window.sampleGain("/audio/amb/cc0_rain.opus") === 0);
  await V("setWeather", "rain");
  await wait(() => window.sampleGain("/audio/amb/cc0_rain.opus") > 0.05);
  console.log("ok   changing game weather from clear to rain raised the CC0 rain bed gain");

  let before = await markSamples();
  await wait(() => window.__veyr.state().action === "none");
  await V("press", "dodge");
  await cue("dodge", before);
  await wait(() => window.__veyr.state().action === "none");
  console.log("ok   player roll played a CC0 dodge take");

  const { chest } = await V("anchors");
  await V("teleport", chest.x, chest.z + 1, "over");
  await V("aim", chest.x, chest.z);
  await wait(() => window.__veyr.prompt() === "Open your chest");
  before = await markSamples();
  await V("press", "interact");
  await cue("pickup", before);
  console.log("ok   opening the starter chest played a CC0 pickup take");

  const fibre = (await V("nodes", "fibre")).find(({ id }) => id === "fibre_5");
  assert.ok(fibre);
  await V("teleport", fibre.x, fibre.z + 1.2, "over");
  await V("aim", fibre.x, fibre.z);
  await wait(() => /gather|fibre/i.test(window.__veyr.prompt() ?? ""));
  before = await markSamples();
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
  await cue("craft", before);
  await cue("quest", before);
  await wait(() => window.__veyr.state().items.some((id) => id.startsWith("wpn_stone_knife:")));
  await V("press", "close");
  console.log("ok   crafting a Stone Knife played CC0 craft and quest progression takes");

  before = await markSamples();
  await V("setLevel", (await V("progress")).level + 1);
  await cue("reward", before);
  console.log("ok   the level-up transition played a CC0 reward take");

  await V("teleport", 0, 30, "over");
  const wolf = (await V("zoneMobs", "over")).find((m) => m.alive && m.k === "wolf");
  assert.ok(wolf);
  before = await markSamples();
  await V("teleport", wolf.x + 1.6, wolf.z, "over");
  await V("aim", wolf.x, wolf.z);
  await cue("growl", before);
  console.log("ok   a nearby wolf played a CC0 growl take");

  await V("teleport", 0, 26, "over");
  await V("heal");
  before = await markSamples();
  assert.ok((await V("takeBlow", 7)).lost > 0);
  await cue("hurt", before);
  await wait(() => window.__veyr.state().action === "none");
  before = await markSamples();
  assert.ok((await V("takeBlow", 1000)).dead);
  await cue("death", before);
  console.log("ok   nonfatal and lethal blows played CC0 hurt and death takes");

  assert.deepEqual(withheldAudioFiles.filter((file) => requested.has(file)), []);
  assert.deepEqual((await V("sfx")).failed, []);
  await page.screenshot({ path: join(out, "replacement-audio-gameplay.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no retired sample requests, sample failures, or page/console errors");
} finally {
  await h.browser.close();
}
