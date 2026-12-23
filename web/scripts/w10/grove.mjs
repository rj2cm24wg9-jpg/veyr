// The way in to Bram's ground, seen and walked in the real game (production build, `vite preview`).
//   node scripts/w10/grove.mjs --url http://127.0.0.1:4173/ --out <dir> [--profile desktop|mobile] [--tier low|high] [--part look|walk] [--only fork,door]
// look: a picture and the main-pass counts at each stop.  walk: the line means what it shows.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";
import { DOOR, GROVE, WAKE_S, WATCHPOST, toShrine, within } from "../../src/game/world/warden-line.ts";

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
  await V("teleport", toShrine(4).x, toShrine(4).z, "over"); await V("beat");
  await page.waitForTimeout(1500); // the kit's one file

  if (part === "look") {
    await V("god", true);
    const stops = { // the inside comes last: he wakes
      fork: [toShrine(0.5), GROVE, 0.1], post: [toShrine(WAKE_S - 17), toShrine(WAKE_S - 8, -2.5), 0.12], door: [toShrine(WAKE_S - 9), GROVE, 0.05],
      night: [toShrine(WAKE_S - 11), GROVE, 0.06], ring: [toShrine(WAKE_S - 0.6), GROVE, 0.3], inside: [{ x: GROVE.x + 1, z: GROVE.z + 6 }, DOOR, 0.1],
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
    const asleep = async () => (await V("bossState", "bram")).st;
    const at = toShrine(WAKE_S - 5);
    await V("teleport", at.x, at.z, "over"); await face(at, GROVE, 0.1);
    for (const s of [WAKE_S - 5, WAKE_S - 0.5]) {
      const p = toShrine(s);
      await V("teleport", p.x, p.z, "over"); await step(300);
      assert.equal(await asleep(), "dormant", `he sleeps on for someone ${(WAKE_S - s).toFixed(1)} m outside the ring`);
    }
    console.log(name, "ok: five seconds half a metre outside the ring, and he sleeps on");
    await V("teleport", at.x, at.z, "over"); await face(at, GROVE, 0.1); await step(5);
    const a = await V("state");
    await page.keyboard.down("KeyW");
    let b = a;
    for (let i = 0; i < 40 && (await asleep()) === "dormant"; i++) { await step(6); b = await V("state"); }
    await page.keyboard.up("KeyW");
    assert.notEqual(await asleep(), "dormant");
    assert.ok(Math.abs(within(b.x, b.z)) < 1.2, `he wakes at the ring, not before or after: ${within(b.x, b.z).toFixed(2)}`);
    console.log(name, "ok: walked in under the door from", within(a.x, a.z).toFixed(1), "to", within(b.x, b.z).toFixed(1), "m, and he woke");
  }
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
