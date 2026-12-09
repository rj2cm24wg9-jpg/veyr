// node scripts/title-perf.mjs --url http://127.0.0.1:4173/ --before http://127.0.0.1:4174/ --out /path/to/evidence
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

function titleUrl(address) {
  const url = new URL(address);
  // The title is fully opaque. Suppress the existing, unrelated Three.js draw behind it.
  url.searchParams.set("bench", "1");
  url.searchParams.set("freeze", "1");
  return url;
}

const url = titleUrl(arg("url", "http://127.0.0.1:4173/"));
url.searchParams.set("titlePerf", "1");
const before = arg("before", "");
const out = arg("out", "smoke-out");
const sample = "vm-title-frame";
const sizes = [[1280, 720], [390, 844], [844, 390]];
const isLocal = (address) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(address).hostname);
assert.ok(isLocal(url) && (!before || isLocal(before)), "Use only local builds for title checks");
mkdirSync(out, { recursive: true });

async function title(page, address) {
  await page.goto(address, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".vm-title").waitFor({ timeout: 60000 });
  await page.evaluate(async () => {
    await Promise.all([
      document.fonts.ready,
      Object.assign(new Image(), { src: "/art/keyart.webp" }).decode(),
      ...document.querySelector(".vm-title").getAnimations({ subtree: true })
        .filter((animation) => Number.isFinite(animation.effect.getComputedTiming().endTime))
        .map((animation) => animation.finished),
    ]);
  });
}

console.log("HEADLESS Chromium / SwiftShader, DPR 1, Three.js draw gated; per-rAF backdrop callback CPU time (transforms + canvas draw submission), excluding async raster/compositing. Not device timing.");
for (const [width, height] of sizes) {
  const size = `${width}x${height}`;
  const touch = width !== 1280;
  const h = await open({ url: url.href, width, height, touch });
  const { page } = h;
  try {
    await h.ctx.route("**/*", (route) => isLocal(route.request().url()) ? route.fallback() : route.abort());
    await h.ctx.routeWebSocket("**/*", (socket) => isLocal(socket.url()) ? socket.connectToServer() : socket.close());
    if (before) {
      await title(page, titleUrl(before).href);
      await page.screenshot({ path: join(out, `before-${size}.png`), timeout: 30000 });
    }
    await title(page, url.href);
    await page.waitForFunction((name) => performance.getEntriesByName(name).length >= 45, sample, { timeout: 30000 });
    await page.evaluate((name) => performance.clearMeasures(name), sample);
    if (!touch) await page.mouse.move(width * 0.75, height * 0.3);
    await page.waitForFunction((name) => performance.getEntriesByName(name).length >= 180, sample, { timeout: 30000 });
    const times = await page.evaluate((name) => performance.getEntriesByName(name).slice(0, 180).map((t) => t.duration), sample);
    times.sort((a, b) => a - b);
    const mean = times.reduce((sum, t) => sum + t, 0) / times.length;
    const p95 = times[Math.ceil(times.length * 0.95) - 1];
    const max = times.at(-1);
    console.log(`${size}: n=${times.length} mean=${mean.toFixed(3)} ms p95=${p95.toFixed(3)} ms max=${max.toFixed(3)} ms`);
    assert.ok(p95 <= 2, `${size}: p95 ${p95} ms exceeds 2 ms/frame`);

    const buttons = page.locator(".vm-menu > button");
    assert.equal(await buttons.count(), 3);
    for (const button of await buttons.all()) {
      assert.ok(await button.evaluate((b) => {
        const box = b.getBoundingClientRect();
        return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight &&
          b.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      }), `${size}: menu button must be within the viewport and unobstructed`);
    }
    await page.screenshot({ path: join(out, `after-${size}.png`), timeout: 30000 });

    const transform = (selector) => page.locator(selector).evaluate((el) => getComputedStyle(el).transform);
    const art = ".vm-title-painting";
    const haze = ".vm-title-haze";
    const active = await Promise.all([transform(art), transform(haze)]);
    assert.notEqual(active[0], active[1], "art and haze should move independently");
    assert.ok(await page.locator(".vm-title-embers").evaluate((canvas) =>
      canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value !== 0)
    ), "the ember canvas should contain visible particles");
    await page.waitForFunction(({ art, previous }) => getComputedStyle(document.querySelector(art)).transform !== previous, { art, previous: active[0] });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction((art) => getComputedStyle(document.querySelector(art)).transform === "none", art);
    assert.equal(await transform(haze), "none");

    const frames = () => page.evaluate((name) => performance.getEntriesByName(name).length, sample);
    const waitForMotion = (count) => page.waitForFunction(({ name, count }) => performance.getEntriesByName(name).length > count, { name: sample, count });
    const noTitleFrames = async () => {
      const count = await frames();
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal(await frames(), count, "inactive title must not schedule backdrop frames");
    };
    await noTitleFrames();
    const reducedCount = await frames();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await waitForMotion(reducedCount);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await noTitleFrames();
    const hiddenCount = await frames();
    await page.evaluate(() => {
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitForMotion(hiddenCount);

    const back = page.getByRole("button", { name: "Back", exact: true }).first();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("heading", { name: "Settings", exact: true }).waitFor();
    await noTitleFrames();
    await back.click();
    await page.getByRole("button", { name: /^Play Your characters/ }).click();
    await page.getByText("Online worlds are not set up on this build.", { exact: false }).waitFor();
    await back.click();
    await page.getByRole("button", { name: /^Single Player/ }).click();
    await page.getByRole("button", { name: "New Character", exact: true }).waitFor({ timeout: 60000 });
    await page.getByText("Load from file", { exact: true }).waitFor();
    assert.deepEqual(h.errors, [], "unexpected browser errors");
    console.log(`${size}: independent motion, reduced-motion and simulated tab-visibility stop/resume, unobstructed menu, settings, online entry, solo new/load controls OK`);
  } finally {
    await h.browser.close();
  }
}
