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

try {
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.muted", "0");
    const downloads = new WeakMap();
    const decoded = new WeakMap();
    window.sampleStarts = [];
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
  await wait(() => ["wx_gust", "wx_insects"].every((stem) =>
    window.sampleStarts.some((sample) => sample.loop && sample.path === `/audio/amb/${stem}.opus`)));
  console.log("ok   production Low: replacement wind and insect samples fetched, decoded and started as loops");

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
  assert.deepEqual(withheldAudioFiles.filter((file) => requested.has(file)), []);
  assert.deepEqual((await V("sfx")).failed, []);
  assert.deepEqual(h.errors, []);
  await page.screenshot({ path: join(out, "replacement-audio-gameplay.png") });
  console.log("ok   no retired sample requests, sample failures, or page/console errors");
} finally {
  await h.browser.close();
}
