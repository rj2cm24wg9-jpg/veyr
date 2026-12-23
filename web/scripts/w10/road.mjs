// The road from Cookie to Bram, seen and walked in the real game (production build, `vite preview`).
//   node scripts/w10/road.mjs --url http://127.0.0.1:4173/ --out <dir> [--profile desktop|mobile] [--tier low|high] [--part look|walk|stir] [--only step,fork]
// stir: every toy with the pulse not yet there, and with it just past.
// look: a picture and the main-pass counts at each stop.  walk: down the road and round the fork on foot, with nothing in the way.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";
import { PATH_MAIN } from "../../src/game/world/layout.ts";
import { TOYS, TOY_S } from "../../src/game/world/toy-road-line.ts";
import { DOOR, toShrine } from "../../src/game/world/warden-line.ts";

const out = arg("out", "/tmp/w10"), tier = arg("tier", "low"), only = arg("only", "");
const mobile = arg("profile", "desktop") === "mobile", part = arg("part", "look");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width: mobile ? 390 : 1280, height: mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h;
const name = `${mobile ? "mobile" : "desktop"}-${tier}`;
/** A point on the main road at that z, `side` metres to the right of someone leaving the castle. */
const road = (z, side = 0) => { const p = PATH_MAIN.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a)); return { x: p[0] + side, z: p[1] }; };
const step = (n) => V("step", n);
const face = (a, b, pitch) => V("face", Math.atan2(b.x - a.x, b.z - a.z), pitch);

try {
  // the title and loading screens on a small canvas: software GL
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.id = "lb"; s.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important}"; document.head.append(s); });
    const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30);
  });
  await h.enter("Warband");
  await page.evaluate(() => { document.getElementById("lb").remove(); window.dispatchEvent(new Event("resize")); });
  await V("beat");
  await V("setHour", 16.5);
  await V("teleport", toShrine(4).x, toShrine(4).z, "over"); await V("beat");
  await page.waitForTimeout(1500); // the kit's one file

  if (part === "look") {
    await V("god", true);
    const stops = {
      step: [{ x: 0.3, z: 159 }, road(140, 2), 0.12], wagon: [road(149), road(138, 3.5), 0.12], taken: [road(134), road(120, 4), 0.1],
      fork: [road(117), { x: 14, z: 112 }, 0.1], night: [road(149), road(136, 2.5), 0.12], on: [toShrine(3), DOOR, 0.1], back: [road(108), road(130, 2), 0.05],
    };
    for (const [stop, [p, at, pitch]] of Object.entries(stops)) {
      if (only && !only.split(",").includes(stop)) continue;
      await V("setHour", stop === "night" ? 23 : 16.5);
      await V("teleport", p.x, p.z, "over"); await face(p, at, pitch);
      await step(stop === "night" ? 60 : 24);
      await V("setHour", stop === "night" ? 23 : 16.5);
      await V("teleport", p.x, p.z, "over"); await face(p, at, pitch);
      await V("renderMin", 1); await step(1); await V("teleport", p.x, p.z, "over"); await face(p, at, pitch); await step(1); // a soldier's blow turns the view
      const s = await V("perf");
      await page.screenshot({ path: join(out, `${name}-${stop}.png`), timeout: 120000 });
      await V("renderMin", 1e6);
      console.log(name, stop, "foes", (await V("mobs")).filter((m) => Math.hypot(m.x - p.x, m.z - p.z) < 60).length, "calls", s.calls, "tris", s.tris);
    }
  } else if (part === "stir") {
    await V("god", true);
    // the clock the pulse goes by, held `behind` metres past a toy (warden-door.ts: 22 m apart, 9 m/s)
    const hold = (metres) => page.evaluate((m) => { const real = (window.__now ??= Date.now); Date.now = m === null ? real : () => Math.floor(real() / 22000) * 22000 + (m / 9) * 1000; }, metres);
    for (const [i, t] of TOYS.entries()) {
      if (tier === "low" && i === 3) continue; // Low leaves it out
      const a = t.yaw + 1.25, p = { x: t.x - Math.sin(a) * 2.4 + Math.cos(a) * 1.5, z: t.z - Math.cos(a) * 2.4 - Math.sin(a) * 1.5 }, by = { x: p.x + Math.sin(a), z: p.z + Math.cos(a) }; // on the road's side, looking past it
      for (const [when, behind] of [["before", 21.9], ["thrown", 1.9]]) {
        await V("setHour", 17.8); await V("teleport", p.x, p.z, "over"); await face(p, by, 0.14); await step(6);
        await hold((TOY_S[i] + behind) % 22); await V("teleport", p.x, p.z, "over"); await face(p, by, 0.14);
        await V("renderMin", 1); await step(2); await page.screenshot({ path: join(out, `${name}-toy${i}-${when}.png`), timeout: 120000 }); await V("renderMin", 1e6); await hold(null);
      }
    }
    console.log(name, "ok: every toy pictured before the pulse and after it");
  } else {
    await V("god", true);
    const legs = [road(158), road(148), road(138), road(128), road(118), road(109), toShrine(4), toShrine(12), toShrine(20)];
    await V("teleport", legs[0].x, legs[0].z, "over"); await step(20);
    for (const to of legs.slice(1)) {
      let at = await V("state"), n = 0;
      await page.keyboard.down("KeyW");
      for (; Math.hypot(at.x - to.x, at.z - to.z) > 1.5 && n < 90; n++) { await face(at, to, 0.1); await step(4); at = await V("state"); }
      await page.keyboard.up("KeyW");
      assert.ok(n < 90, `stopped at ${at.x.toFixed(1)}, ${at.z.toFixed(1)} on the way to ${to.x.toFixed(1)}, ${to.z.toFixed(1)}`);
    }
    assert.equal((await V("bossState", "bram")).st, "dormant");
    console.log(name, "ok: walked from the castle's step, round the fork and up to the watch-post, and Bram sleeps on");
  }
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
