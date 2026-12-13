// WORLD-VEG-01: fixed overworld grove views using the V5 per-pass benchmark hook.
//   node scripts/world-veg01.mjs --url http://127.0.0.1:5174/ --out ./vegshots --tag after --quality high
// Software WebGL (SwiftShader): counts and pictures are valid, timings are not.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open as openHarness } from "./lib/harness.mjs";

const arg = (k, d) => {
  const i = process.argv.indexOf("--" + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const url = arg("url", "http://127.0.0.1:5174/");
const out = arg("out", "./vegshots");
const tag = arg("tag", "now");
const quality = arg("quality", "high");
mkdirSync(out, { recursive: true });

// [name, local x, z, yaw (0 = north, +z), hour]
const VIEWS = [
  ["grove-west", -50, 30, Math.PI / 2, 11],
  ["grove-east", 28, 58, -Math.PI / 2, 13],
  ["grove-lod1", -28, 12, 0, 10],
  ["hearthfen", 0, 8, 0, 12],
];
const requestedViews = arg("views", "").split(",").filter(Boolean);
const views = requestedViews.length ? VIEWS.filter(([name]) => requestedViews.includes(name)) : VIEWS;
const statsPath = join(out, `${tag}-${quality}-stats.json`);

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const harness = await openHarness({
  url,
  width: 1280,
  height: 720,
  quality,
  seed: 1,
  query: `?bench=1&freeze=1&tier=${quality}&seed=1`,
});
const { browser, page, V, errors } = harness;
page.setDefaultTimeout(45 * 60 * 1000);
const stats = requestedViews.length && existsSync(statsPath) ? JSON.parse(readFileSync(statsPath, "utf8")).stats : {};
try {
  await harness.enter("Shots");
  await V("god", true);
  await page.addStyleTag({ content: ".vm-hud,.vm-touch,.vm-toast,.vm-region,.vm-banner{opacity:0!important}" });
  for (const [name, x, z, yaw, hour] of views) {
    await V("loadZone", "over");
    await V("setHour", hour);
    await V("teleport", x, z, "over");
    await V("face", yaw);
    await V("arrive");
    await page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { polling: 250, timeout: 180000 });
    await harness.settle(30);
    const frames = await page.evaluate(() => new Promise((resolve) => {
      const reads = [];
      let last = -1;
      const tick = () => {
        const frame = window.__veyr.benchFrame();
        if (frame.frame !== last) {
          last = frame.frame;
          reads.push(frame);
        }
        if (reads.length === 10) resolve(reads);
        else requestAnimationFrame(tick);
      };
      tick();
    }));
    const sample = (pass, key) => median(frames.map((frame) => frame.passes[pass]?.[key] ?? 0));
    const main = { calls: sample("main", "calls"), tris: sample("main", "tris") };
    const shadow = { calls: sample("shadow", "calls"), tris: sample("shadow", "tris") };
    const total = { calls: main.calls + shadow.calls, tris: main.tris + shadow.tris };
    const lastFrame = frames[frames.length - 1];
    const birches = Object.fromEntries(
      (await V("instancedNames")).flatMap((name) => {
        const match = /^birch-grove@(-?\d+),(-?\d+)#(\d+)$/.exec(name);
        return match ? [[`${match[1]},${match[2]}`, Number(match[3])]] : [];
      }),
    );
    stats[name] = {
      tier: lastFrame.tier,
      frames: [frames[0].frame, lastFrame.frame],
      main,
      shadow,
      total,
      birches,
      birchTreeTotal: Object.values(birches).reduce((sum, count) => sum + count, 0),
      geometries: median(frames.map((frame) => frame.geometries)),
      textures: median(frames.map((frame) => frame.textures)),
      y: +(await V("state")).y.toFixed(2),
    };
    if (lastFrame.tier !== quality) errors.push(`wrong tier at ${name}: ${lastFrame.tier}`);
    await page.screenshot({ path: join(out, `${tag}-${quality}-${name}.png`), timeout: 180000 });
  }
} catch (e) {
  errors.push("harness: " + e.message);
} finally {
  await browser.close();
}
const res = { quality, method: "V5: loading <= 0, 30 frames settled, median of 10 distinct benchFrame reads", stats, errors };
writeFileSync(statsPath, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 1));
if (errors.length) process.exitCode = 1;
