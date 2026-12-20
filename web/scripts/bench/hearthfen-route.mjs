// Q05/W02 paired traversal baseline; see Docs/perf/Q05_HEARTHFEN_BASELINE.md.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";

const spec = JSON.parse(readFileSync(new URL("./views.json", import.meta.url)));
const spawn = spec.views.find(({ id }) => id === 7);
const square = spec.views.find(({ id }) => id === 1);
const route = [spawn, square, { x: square.x, z: -4 }];
const viewport = {
  desktop: { width: 1280, height: 720, touch: false, dpr: 1 },
  mobile: { width: 390, height: 844, touch: true, dpr: 1 },
};
const out = arg("out", "bench-hearthfen");
const url = arg("url", "http://127.0.0.1:4173/");
const tiers = arg("tiers", "low,medium,high").split(",");
const devices = arg("devices", "desktop,mobile").split(",");
const repeats = Number(arg("repeats", "2"));
const gpu = process.argv.includes("--gpu");
assert.ok(tiers.every((t) => spec.tiers.includes(t)), "unknown tier");
assert.ok(devices.every((d) => Object.hasOwn(viewport, d)), "unknown viewport");
assert.ok(Number.isInteger(repeats) && repeats > 0, "repeats must be positive");
mkdirSync(out, { recursive: true });

const renderCommit = execFileSync("git", ["rev-parse", arg("revision", "HEAD")], { encoding: "utf8" }).trim();
const metadata = {
  renderCommit, url, renderer: gpu ? "native" : "SwiftShader", route,
  seed: 1, framesPerLeg: [16, 32], pitch: spec.pitch, cameraDistance: 8,
};
const pct = (xs, p) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * p) - 1];
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round = (x) => Math.round(x * 100) / 100;

async function cell(device, tier, run) {
  const h = await open({ url, ...viewport[device], quality: tier, gpu, seed: 1,
    query: `?bench=1&freeze=1&seed=1&weather=zone&tier=${tier}`, serviceWorkers: "block" });
  const { page } = h;
  const prefix = `${device}-${tier}-run${run}`;
  console.error(`${prefix}: entering Hearthfen`);
  const cdp = await h.ctx.newCDPSession(page);
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(({ name, value }) => [name, value]));
  const screenshot = async (where) => {
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, optimizeForSpeed: true });
    writeFileSync(join(out, `${prefix}-${where}.png`), Buffer.from(data, "base64"));
  };
  try {
    await cdp.send("Performance.enable");
    await h.enter("Bench");
    console.error(`${prefix}: waiting for streamed models and warm-up`);
    await h.V("god", true);
    await page.evaluate(({ start, pitch, cameraDistance }) => {
      const g = window.__veyr;
      g.face(start.yaw, pitch);
      g.camDistance(cameraDistance);
      g.setHour(start.hour);
      g.teleport(start.x, start.z, start.zone);
      g.arrive();
    }, { start: spawn, ...metadata });
    await page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { polling: 250, timeout: 120000 });
    await h.settle(30);
    const load = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return { readyMs: performance.now(), domContentLoadedMs: nav.domContentLoadedEventEnd, loadEventMs: nav.loadEventEnd,
        touchPoints: navigator.maxTouchPoints, dpr: devicePixelRatio, userAgent: navigator.userAgent };
    });
    if (run === 1 && tier === "low") await screenshot("start");
    console.error(`${prefix}: sampling route`);
    const initial = await metrics();
    const sample = await page.evaluate(({ route, framesPerLeg }) => new Promise((resolve, reject) => {
      const g = window.__veyr;
      const long = [];
      const supported = PerformanceObserver.supportedEntryTypes.includes("longtask");
      const collect = (entries) => long.push(...entries.map(({ startTime, duration }) => ({ startTime, duration })));
      const observer = supported ? new PerformanceObserver((entries) => collect(entries.getEntries())) : null;
      observer?.observe({ type: "longtask" });
      const frames = [];
      const total = framesPerLeg.reduce((a, b) => a + b, 0);
      let lastTime, lastFrame, start;
      const tick = (time) => {
        try {
          const f = g.benchFrame();
          if (f.frame === lastFrame) { requestAnimationFrame(tick); return; }
          if (lastTime !== undefined) {
            const counts = Object.values(f.passes).reduce(([calls, tris], p) => [calls + p.calls, tris + p.tris], [0, 0]);
            if (counts[0] === 0) throw Error("Benchmark frame did not render");
            frames.push({ frame: f.frame, ms: time - lastTime, calls: counts[0], tris: counts[1], tier: f.tier, passes: f.passes });
          } else start = time;
          if (frames.length === total) {
            // Allow the observer to deliver the last rendered task without adding a frame sample.
            setTimeout(() => {
              if (observer) { collect(observer.takeRecords()); observer.disconnect(); }
              resolve({ frames, longTasks: supported ? long.filter((e) => e.startTime >= start && e.startTime < time) : null,
                end: g.state() });
            }, 0);
            return;
          }
          lastFrame = f.frame;
          lastTime = time;
          const n = frames.length + 1;
          const leg = n <= framesPerLeg[0] ? 0 : 1;
          const k = (n - (leg ? framesPerLeg[0] : 0)) / framesPerLeg[leg];
          const a = route[leg], b = route[leg + 1];
          g.teleport(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, route[0].zone);
          requestAnimationFrame(tick);
        } catch (error) { observer?.disconnect(); reject(error); }
      };
      requestAnimationFrame(tick);
    }), metadata);
    const final = await metrics();
    if (run === 1 && tier === "low") await screenshot("end");

    assert.ok(sample.frames.every((f) => f.tier === tier && f.ms > 0), "invalid frame or unpinned tier");
    assert.equal(sample.end.zone, spawn.zone);
    assert.ok(Math.hypot(sample.end.x - route.at(-1).x, sample.end.z - route.at(-1).z) < .05, "route endpoint displaced");
    assert.deepEqual(h.errors, [], prefix);
    const times = sample.frames.map((f) => f.ms);
    const secondsDeltaMs = (k) => k in initial && k in final ? round((final[k] - initial[k]) * 1000) : null;
    const summary = {
      readyMs: round(load.readyMs), avgMs: round(mean(times)), p95Ms: round(pct(times, .95)),
      calls: pct(sample.frames.map((f) => f.calls), .5), tris: pct(sample.frames.map((f) => f.tris), .5),
      longTasks: sample.longTasks?.length ?? null,
      longTaskMs: sample.longTasks ? round(sample.longTasks.reduce((sum, e) => sum + e.duration, 0)) : null,
      cdpTaskMs: secondsDeltaMs("TaskDuration"), cdpScriptMs: secondsDeltaMs("ScriptDuration"),
    };
    writeFileSync(join(out, `${prefix}.json`), JSON.stringify({ ...metadata, device, viewport: viewport[device],
      tier, run, browser: h.browser.version(), load, summary, ...sample, errors: h.errors }, null, 2));
    console.log(JSON.stringify({ device, tier, run, ...summary }));
  } catch (error) {
    const context = await page.evaluate(() => ({ state: window.__veyr?.bench(), text: document.body.innerText.slice(0, 500) })).catch(() => null);
    throw Error(`${prefix}: ${JSON.stringify({ context, errors: h.errors })}`, { cause: error });
  } finally {
    await h.browser.close();
  }
}

for (let run = 1; run <= repeats; run++)
  for (const device of devices)
    for (const tier of tiers)
      await cell(device, tier, run);
