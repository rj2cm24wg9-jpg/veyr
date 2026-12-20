import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";

const spec = JSON.parse(readFileSync(new URL("./views.json", import.meta.url)));
const route = arg("route", "main");
const tier = arg("tier", "low");
const device = arg("device", "desktop");
const out = arg("out", "lowtier-evidence");
const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["main", "farm", "w02"].includes(route));
assert.ok(["desktop", "mobile"].includes(device));
mkdirSync(out, { recursive: true });
const touch = device === "mobile";
const flags = route === "farm" ? "&v10=1" : route === "w02" ? "&w02=1" : "";
const h = await open({ url, seed: 1, quality: tier, touch, width: touch ? 390 : 1280, height: touch ? 844 : 720,
  query: `?bench=1&fixed=1&hold=1&batchSteps=1&tier=${tier}&weather=clear${flags}`,
  serviceWorkers: "block", storage: route === "w02" ? { "veyrmarch.view": '{"first":true,"bob":0}' } : {} });
const { page, V } = h;
const prefix = `${route}-${device}-${tier}`;
const onlyCut = route === "w02" && process.argv.includes("--only-cut");
const step = (n) => V("step", n);
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120000 });
const pose = (v) => page.evaluate(({ x, z, yaw, hour, pitch, distance }) => {
  const g = window.__veyr;
  g.teleport(x, z, "over");
  g.face(yaw, pitch);
  g.camDistance(distance);
  g.setHour(hour);
}, v);

async function capture(name, v) {
  await pose(v);
  await wait(() => window.__veyr.bench().loading === 0);
  await step(45);
  const shot = join(out, `${prefix}-${name}.png`);
  await page.screenshot({ path: shot, timeout: 120000 });
  const attribution = await V("attribution", 8);
  const sample = await page.evaluate(() => window.__veyr.benchFrame());
  assert.equal(sample.tier, tier);
  const totals = Object.values(sample.passes).reduce((s, p) => ({ calls: s.calls + p.calls, tris: s.tris + p.tris }), { calls: 0, tris: 0 });
  assert.ok(totals.calls > 0 && totals.tris > 0);
  // Batch stepping does not render held frames; time a sequence of explicit single-frame submissions.
  const start = performance.now();
  for (let i = 0; i < 8; i++) await step(1);
  const submitMs = (performance.now() - start) / 8;
  const result = { evidence: "HEADLESS SwiftShader", ...totals, submitMs, passes: sample.passes, attribution, shot };
  writeFileSync(join(out, `${prefix}-${name}.json`), JSON.stringify(result, null, 2));
  console.log(prefix, name, totals, "step round-trip ms", submitMs.toFixed(1), attribution.heaviest.slice(0, 4).map(({ name, tris }) => [name, tris]));
}

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      clearInterval(timer);
    }, 20);
  });
  await h.enter("Route Bench");
  await V("god", true);
  await V("renderMin", 1);
  if (route === "main") {
    await capture("square", { ...spec.views.find((v) => v.id === 1), pitch: spec.pitch, distance: 8 });
  } else if (route === "farm") {
    const site = { x: 13, z: -35.4, yaw: Math.PI, pitch: 0.51, hour: 13.5, distance: 4 };
    await capture("empty", site);
    // Render a known solo save fixture. The farming branch's separate gameplay check covers sow, growth and reload.
    await V("homesteadReload", [
      { kind: "farm_plot", i: 6, j: -19, turn: 0, x: 13, z: -38, plantedAt: 0 },
      { kind: "campfire", i: 5, j: -19, turn: 0, x: 11, z: -38 },
    ]);
    await step(60 * 92);
    await wait(() => window.__veyr.prompt() === "Harvest wheat");
    await capture("ripe", site);
  } else {
    const rim = { x: -71, z: 21, yaw: Math.PI / 2, pitch: 0.58, hour: 15, distance: 8 };
    if (!onlyCut) {
      await V("wield", "wpn_stone_pick");
      await capture("untouched", rim);
    }
    for (const [i, x] of [-69, -69, -69, -67, -65].entries()) {
      await pose({ ...rim, x, pitch: 1.51 });
      await V("wield", "wpn_stone_pick");
      await step(20);
      assert.equal(await V("prompt"), "Excavate rock");
      await V("press", "interact");
      await step(80);
      assert.equal((await V("excavation")).edits.length, i + 1);
    }
    await capture("cut", rim);
  }
  assert.deepEqual(h.errors, []);
  console.log(prefix, "browser errors: []");
} finally {
  await h.browser.close();
}
