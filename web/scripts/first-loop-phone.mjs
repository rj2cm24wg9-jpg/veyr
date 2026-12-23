// What the noticeboard and the loop cards cost a phone: draw calls and triangles (Docs/perf/README.md §3) at the views where
// they show, with the marker and every keepsake up, on one tier. Frame times are printed too, but this is software
// rendering: they only compare two builds on the same machine and are never a frame rate.
//   node scripts/first-loop-phone.mjs --url http://127.0.0.1:4173/ --tier low|high --out <dir> [--label main] [--portrait 1] [--view board|wake|hives|forge]
import { writeFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const tier = arg("tier", "low"), label = arg("label", "branch"), out = arg("out", "."), tall = !!arg("portrait", "");
const [width, height] = tall ? [390, 844] : [844, 390];
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: true, dpr: tier === "high" ? 2 : 1, quality: tier, seed: 1, serviceWorkers: "block", query: `?bench=1&freeze=1&seed=1&tier=${tier}` });
const { page, V } = h, mid = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
const FX = Math.sin(Math.PI - 0.5), FZ = Math.cos(Math.PI - 0.5);
const VIEWS = { board: [-2.1 + FX * 4, -15.3 + FZ * 4, Math.atan2(-FX, -FZ)], wake: [1.5, -22, 0], hives: [6, -12, 1.3], forge: [5, 0, 0.7] };
const lift = () => V("renderMin", 12);
await h.enter("Phone"); await lift();
// a character who has answered everything: each loop's own record on this device says so before the page starts again
await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^veyrmarch\.board\./.test(x)); if (k) for (const b of ["wolves", "copper", "penn", "castle", "bramble"]) localStorage.setItem(`${k}.${b}`, "over"); });
await h.enter("Phone"); await V("god", true);
const rows = [];
for (const [name, [x, z, yaw]] of Object.entries(VIEWS)) {
  if (arg("view", name) !== name) continue;
  await page.evaluate(([x, z, yaw]) => { const g = window.__veyr; g.setHour(11); g.teleport(x, z, "over"); g.face(yaw, 0.18); g.arrive(); }, [x, z, yaw]);
  await page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { polling: 250 });
  await h.settle(tier === "high" ? 12 : 30);
  const frames = await page.evaluate((n) => new Promise((done) => {
    const got = []; let last = -1;
    const tick = () => { const f = window.__veyr.benchFrame(); if (f.frame !== last) { last = f.frame; got.push({ t: performance.now(), passes: f.passes, tier: f.tier, textures: f.textures, geometries: f.geometries }); } got.length >= n ? done(got) : requestAnimationFrame(tick); };
    tick();
  }), tier === "high" ? 8 : 24);
  const sum = (k, only) => mid(frames.map((f) => Object.entries(f.passes).filter(([p]) => !only || only.test(p)).reduce((a, [, p]) => a + p[k], 0)));
  const row = { view: name, tier: frames[0].tier, calls: sum("calls"), mainTris: sum("tris", /^main/), shadowTris: sum("tris", /^shadow/), allTris: sum("tris"), textures: frames.at(-1).textures, geometries: frames.at(-1).geometries, softwareMs: Math.round(mid(frames.slice(1).map((f, i) => f.t - frames[i].t))) };
  rows.push(row); console.log(label, tier, tall ? "portrait" : "landscape", JSON.stringify(row));
  await page.screenshot({ path: `${out}/phone-${label}-${tier}${tall ? "-portrait" : ""}-${name}.png` });
}
console.log(label, tier, "errors", JSON.stringify(h.errors));
writeFileSync(`${out}/phone-${label}-${tier}${tall ? "-portrait" : ""}.json`, JSON.stringify({ label, tier, width, height, evidence: "HEADLESS", rows }, null, 1));
await h.browser.close(); process.exit(h.errors.length ? 1 : 0);
