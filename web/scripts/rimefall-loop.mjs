// The ice at the mouth of Rimefall, walked under from the Wasteland and back, with a page reload, on a production build:
// node --experimental-strip-types scripts/rimefall-loop.mjs --url http://127.0.0.1:4173/ --out <folder>   (phone, touch, Low)
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { CAVE_BY_ID } from "../src/game/data/caves.ts";
import { CAVE_SKETCHES, inSight } from "../src/game/data/caveSketch.ts";
import { toWorld } from "../src/game/data/zones.ts";

const out = arg("out", "scripts/mp/.build/rimefall");
mkdirSync(out, { recursive: true });
const t0 = Date.now();
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 844), height: +arg("h", 390), quality: "low", touch: true, query: "?bench=1&seed=7&tier=low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const state = () => V("state");
const sketch = CAVE_SKETCHES.find((s) => s.id === "rimefall"), c = CAVE_BY_ID[sketch.cave];
const X = toWorld(c.id, 0, 0).x;
const waitZone = (z) => page.waitForFunction((z) => window.__veyr.state().zone === z && window.__veyr.state().mode === "play", z, { timeout: 120_000 });
const local = async () => { const s = await state(); return [s.x - X, s.z]; };
/** Walks on the W key through cave-local points, turning toward each; true when the last is reached. */
const walk = async (pts, each) => {
  await page.keyboard.down("w");
  let ok = true;
  for (const [tx, tz] of pts) {
    const end = Date.now() + 60_000;
    for (;;) {
      const [x, z] = await local();
      if (Math.hypot(tx - x, tz - z) < 0.9) break;
      if (Date.now() > end) { ok = false; break; }
      await V("face", Math.atan2(tx - x, tz - z), 0.15);
      if (await each?.(x, z)) { await page.keyboard.up("w"); return true; }
      await page.waitForTimeout(60);
    }
  }
  await page.keyboard.up("w");
  return ok;
};
/** Opens the map from its button and reads the journal page as a player sees it. */
const journal = async (name) => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /map/i.test(b.getAttribute("aria-label") || ""))?.click());
  await page.waitForSelector(".vm-chart-pin", { state: "attached", timeout: 30_000 });
  const j = await page.evaluate(() => {
    const f = document.querySelector(".vm-sketch");
    f?.scrollIntoView({ block: "center" });
    if (!f) return { row: !!document.querySelector('[data-cave="cave_rimefall"]'), page: null };
    const b = f.getBoundingClientRect(), svg = f.querySelector("svg").getBoundingClientRect(), cap = f.querySelector("figcaption");
    return { row: true, page: f.querySelector("b").textContent, fits: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight && cap.scrollWidth <= cap.clientWidth + 1, w: Math.round(svg.width), h: Math.round(svg.height), count: document.querySelectorAll(".vm-sketch").length };
  });
  await page.waitForTimeout(300);
  if (name) await shot(name);
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.offsetParent && /close/i.test(b.getAttribute("aria-label") || ""))?.click());
  await page.waitForFunction(() => window.__veyr.state().mode === "play", null, { timeout: 30_000 });
  return j;
};
const beforeMouth = async (d) => {
  const w = toWorld(c.host, c.x - Math.sin(c.yaw) * d, c.z - Math.cos(c.yaw) * d);
  await V("loadZone", c.host);
  for (let k = 0; k < 2; k++) { await V("teleport", w.x, w.z, c.host); await V("soloPlace"); await h.settle(3); }
  await V("face", c.yaw, 0.12);
  await h.settle(4);
};
const says = (t) => page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t), t.toLowerCase(), { timeout: 15_000 }).then(() => true, () => false);
const budget = async (where) => {
  const p = (await V("benchFrame")).passes;
  check(p.main.calls <= 120 && p.main.tris <= 250_000 && p.shadow.tris === 0, `${where}: inside the Low budget (${p.main.calls} calls, ${p.main.tris} triangles, ${p.shadow.tris} shadow)`);
};
try {
  await h.enter("Delver");
  await V("god", true);
  await V("setHour", 12);
  await beforeMouth(6);
  await budget("before the mouth");
  await shot("1-mouth");
  await beforeMouth(2);
  check(/^Enter Rimefall Grotto/.test(await V("prompt")), `the mouth offers itself ("${await V("prompt")}")`);
  await V("interact");
  await waitZone(c.id);
  check(await says("Out of the ash-wind"), "you arrive outside the ice, and are not told the name yet");
  await V("face", 0, 0.1); await h.settle(3);
  await shot("2-arrival");
  await budget("in the first chamber");
  let j = await journal();
  check(j.row && !j.page, "the journal lists the cave, with no sketch yet");

  let at = null;
  check(await walk([[0, 8.5]], async (x, z) => { if (inSight(sketch, x, z)) { at = [x, z]; return true; } }) && !!at, `walked in under the ice (${at?.map((v) => v.toFixed(1))})`);
  await shot("3-the-ice-rings");
  check(await says(sketch.title), "its name comes up as you pass under");
  await shot("4-named");
  j = await journal("5-journal");
  check(j.page === sketch.title && j.count === 1 && j.fits, `the journal now has its page, whole on the phone (drawing ${j.w} × ${j.h})`);
  check(await walk([[0, 11]]), "the way on is open");
  check(await walk([[0, 6], [0, 1]], async () => /climb out/i.test(await V("prompt") ?? "")), "walked back out under the ice");
  await h.settle(3);
  check(/climb out/i.test(await V("prompt")), `the way out offers itself ("${await V("prompt")}")`);
  await V("interact"); await waitZone(c.host); await h.settle(6);
  const s = await state();
  check(s.hp > 0 && !(await V("ground", s.x, s.z)).blocked, "you stand safe in the Wasteland");

  await page.waitForTimeout(3000);
  await h.enter("Delver");
  await V("god", true);
  j = await journal("6-journal-after-reload");
  check(j.page === sketch.title && j.count === 1, "after a reload the page is still there, once");
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 3).join("; ")})`);
} catch (e) {
  check(false, String(e).split("\n")[0]);
  await shot("crash").catch(() => {});
}
await h.browser.close();
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
