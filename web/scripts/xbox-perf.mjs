// What each console's starting preset draws and holds, in Xbox mode at 1920×1080, with the ?diag=pin overlay in the picture.
// Chromium's software renderer: counts and sizes only, never a frame rate, and nothing here was run on a console.
//   node scripts/xbox-perf.mjs --url http://127.0.0.1:4173/ --out xbox-perf-out [--consoles seriesx,seriess,one]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "xbox-perf-out");
const START = { seriesx: "high", seriess: "medium", one: "low" };
mkdirSync(out, { recursive: true });
for (const console3d of arg("consoles", "seriesx,seriess,one").split(",")) {
  const quality = START[console3d];
  // resolution is held still, so that a slow software renderer does not shrink the picture while it is counted
  const storage = { "veyrmarch.platform": "xbox", "veyrmarch.tv": JSON.stringify({ console: console3d, cap: console3d === "one" ? 30 : 0 }), "veyrmarch.preset": quality, "veyrmarch.gfx": JSON.stringify(quality === "low" ? {} : { adaptive: false }) };
  const h = await open({ url, width: 1920, height: 1080, quality, storage, query: "?diag=pin", seed: 7 });
  // a software renderer takes seconds a frame at these sizes, so nothing is rasterised except for the picture: three.js
  // counts its calls and triangles either way
  await h.page.addInitScript(() => {
    window.__draw = false;
    for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements", "clear", "blitFramebuffer"]) {
      const real = WebGL2RenderingContext.prototype[f];
      WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); };
    }
  });
  await h.enter();
  console.error(`${console3d}: in play`);
  for (const place of ["hearthfen", "kingdom"]) {
    if (place === "kingdom") await h.view("kingdom", 0, 0);
    await h.settle(40);
    await h.page.waitForTimeout(6000); // past the overlay's five-second memory count
    await h.settle(2);
    const { fps, p50, p95, p99, passes, ...s } = await h.V("perfSample");
    const overlay = await h.page.evaluate(() => document.querySelector(".vm-perfhud")?.textContent ?? "");
    await h.page.evaluate(() => { window.__draw = true; });
    await h.settle(2);
    await h.page.screenshot({ path: `${out}/${console3d}-${place}.png` });
    await h.page.evaluate(() => { window.__draw = false; });
    if (s.tier !== quality) console.log(`INVALID: ${console3d} ${place} was drawn on ${s.tier}, not ${quality}`);
    console.log(JSON.stringify({ console: console3d, place, ...s, passes }));
    console.log(overlay.split("\n").filter((l) => !/fps  |^frame/.test(l)).join("\n") + "\n");
  }
  if (h.errors.length) console.log("errors:", h.errors.slice(0, 5));
  await h.browser.close();
}
