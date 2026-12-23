// The way in to the goblin stilt camp, seen and walked in the real game (production build, `vite preview`).
//   node scripts/w10/approach.mjs --url http://127.0.0.1:4173/ --out <dir> [--profile desktop|mobile] [--tier low|high] [--part look|walk] [--only fork,line]
// look: a picture and the main-pass counts at each stop.  walk: the line means what it shows.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";
import { GATE, GATE_S, STAND, STANDARD, WATCH, along, signed } from "../../src/game/world/warband-line.ts";

const out = arg("out", "/tmp/w10"), tier = arg("tier", "low"), only = arg("only", "");
const mobile = arg("profile", "desktop") === "mobile", part = arg("part", "look");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width: mobile ? 390 : 1280, height: mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h;
const name = `${mobile ? "mobile" : "desktop"}-${tier}`;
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
  await V("teleport", STAND.x, STAND.z + 2, "over"); await V("beat");
  await page.waitForTimeout(1500); // the kit's one file

  if (part === "look") {
    await V("god", true);
    const stops = {
      fork: [along(1), along(11), 0.12], stand: [along(GATE_S - 12), STAND, 0.16], line: [along(GATE_S - 6), GATE, 0.1],
      inside: [along(GATE_S + 5), STANDARD, 0.06], back: [along(GATE_S + 6), along(GATE_S - 8), 0.14], night: [along(GATE_S - 7), GATE, 0.1],
    };
    for (const [stop, [p, at, pitch]] of Object.entries(stops)) {
      if (only && !only.split(",").includes(stop)) continue;
      await V("setHour", stop === "night" ? 23 : 16.5);
      await V("teleport", p.x, p.z, "over"); await face(p, at, pitch);
      await step(stop === "night" ? 60 : 24);
      await V("setHour", stop === "night" ? 23 : 16.5);
      await V("teleport", p.x, p.z, "over"); await face(p, at, pitch);
      await V("renderMin", 1); await step(2);
      const s = await V("perf");
      await page.screenshot({ path: join(out, `${name}-${stop}.png`), timeout: 120000 });
      await V("renderMin", 1e6);
      console.log(name, stop, "foes", (await V("mobs")).filter((m) => Math.hypot(m.x - p.x, m.z - p.z) < 60).length, "calls", s.calls, "tris", s.tris);
    }
  } else {
    const camp = async () => (await V("mobs")).filter((m) => WATCH.some((w) => w.kind === m.k && Math.hypot(m.x - w.x, m.z - w.z) < 40));
    const strayed = async () => (await camp()).filter((m) => !WATCH.some((w) => w.kind === m.k && Math.hypot(m.x - w.x, m.z - w.z) < 4.6));
    const safe = along(GATE_S - 1.2);
    await V("teleport", safe.x, safe.z, "over"); await face(safe, GATE, 0.1);
    assert.equal((await camp()).length, WATCH.length);
    for (let i = 0; i < 20; i++) { await step(60); assert.deepEqual(await strayed(), [], `second ${i}: nobody comes for someone outside the line`); }
    console.log(name, "ok: twenty seconds a step outside the line, and nobody stirs", (await V("state")).hp);
    const a = await V("state");
    await page.keyboard.down("KeyW"); await step(150); await page.keyboard.up("KeyW");
    const b = await V("state");
    assert.ok(signed(b.x, b.z) > 3, `walked in through the gate: ${signed(a.x, a.z).toFixed(1)} -> ${signed(b.x, b.z).toFixed(1)}`);
    let came = [];
    for (let i = 0; i < 12 && !came.length; i++) { await step(30); came = await strayed(); }
    assert.ok(came.length, "past the line the camp comes for you");
    console.log(name, "ok: walked", signed(b.x, b.z).toFixed(1), "m in through the gate, and", came.map((m) => m.k).join(", "), "came");
  }
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
