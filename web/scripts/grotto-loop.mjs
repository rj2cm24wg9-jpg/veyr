// The Glowcap Grotto in Moss Hollow, played on foot from the forest and back, with a page reload, on a production build:
// node --experimental-strip-types scripts/grotto-loop.mjs --url http://127.0.0.1:4173/ --out <folder>   (phone, touch, Low)
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { CAVE_BY_ID, caveLayout } from "../src/game/data/caves.ts";
import { CAVE_SKETCHES, inSight } from "../src/game/data/caveSketch.ts";
import { toWorld } from "../src/game/data/zones.ts";

const out = arg("out", "scripts/mp/.build/grotto");
mkdirSync(out, { recursive: true });
const t0 = Date.now();
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 844), height: +arg("h", 390), quality: "low", touch: true, query: "?bench=1&seed=7&tier=low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const state = () => V("state");
const sketch = CAVE_SKETCHES[0], c = CAVE_BY_ID[sketch.cave], L = caveLayout(c), hall = L.rooms[sketch.room];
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
    if (!f) return { row: !!document.querySelector('[data-cave="cave_mosshollow"]'), page: null };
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
  await V("face", c.yaw, 0.15);
  await h.settle(4);
};
const way = L.tunnels[1].pts;
try {
  await h.enter("Delver");
  await V("god", true);
  await V("setHour", 12);
  await V("give", "wpn_copper_pick", 1);
  await beforeMouth(3);
  await V("interact");
  await h.settle(6);
  await beforeMouth(3);
  check(/^Enter Moss Hollow/.test(await V("prompt")), `the ore wall breaks and the mouth offers itself ("${await V("prompt")}")`);
  await V("interact");
  await waitZone(c.id);
  await h.settle(8);
  await V("face", 0, 0.1); await h.settle(3);
  await shot("1-arrival");
  let j = await journal("2-journal-before");
  check(j.row && !j.page, "the journal lists the cave, with no sketch yet");

  // in on foot, to the step where the grotto opens up
  let seenAt = null;
  check(await walk([way[1], [hall.x, hall.z - 1]], async (x, z) => { if (inSight(sketch, x, z)) { seenAt = [x, z]; return true; } }) && !!seenAt, `walked in to first sight (${seenAt?.map((v) => v.toFixed(1))})`);
  const title = await page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t), sketch.title.toLowerCase(), { timeout: 15_000 }).then(() => true, () => false);
  check(title, "its name comes up as it opens in front of you");
  await shot("3-first-sight");
  j = await journal("4-journal-sketch");
  check(j.page === sketch.title && j.count === 1, `the journal now has one sketch, "${j.page}"`);
  check(j.fits && j.w >= 120, `the page is whole and readable on the phone (drawing ${j.w} × ${j.h})`);

  // all the way through it, and the light
  check(await walk([[hall.x, hall.z - 1]]), "walked into the middle of it");
  await V("face", 0, 0.12); await h.settle(8);
  await shot("5-grotto");
  await page.waitForTimeout(700);
  await shot("6-grotto-later");
  let most = { calls: 0, tris: 0, shadow: 0 };
  for (let k = 0; k < 8; k++) {
    await V("face", k * Math.PI / 4, 0.12); await h.settle(3);
    const p = (await V("benchFrame")).passes;
    most = { calls: Math.max(most.calls, p.main.calls), tris: Math.max(most.tris, p.main.tris), shadow: Math.max(most.shadow, p.shadow.tris) };
    if (k === 6) await shot("7-pool-side");
  }
  check(most.calls <= 120 && most.tris <= 250_000 && most.shadow === 0, `inside the Low budget all the way round (${most.calls} calls, ${most.tris} triangles, ${most.shadow} shadow)`);
  check(await walk([way[2].map((v, i) => v + (i ? 5 : 0))]), "the way on past the caps is open");
  check(await walk([[hall.x, hall.z - 1]]), "and so is the way back into it");

  // out by the real way
  check(await walk([way[1], [0, 5], [0, 1.2]], async () => /climb out/i.test(await V("prompt") ?? "")), "walked back to the mouth");
  await h.settle(3);
  check(/climb out/i.test(await V("prompt")), `the way out offers itself ("${await V("prompt")}")`);
  await V("interact"); await waitZone(c.host); await h.settle(6);
  const s1 = await state();
  check(s1.hp > 0 && !(await V("ground", s1.x, s1.z)).blocked, "you stand safe in the forest");
  check((await journal()).page === sketch.title, "the sketch stays in the journal outside");

  // saved
  await page.waitForTimeout(3000);
  await h.enter("Delver");
  await V("god", true);
  j = await journal("8-journal-after-reload");
  check(j.page === sketch.title && j.count === 1, "after a reload the sketch is still there, once");
  await V("setHour", 12);
  await beforeMouth(3);
  check(/^Enter Moss Hollow/.test(await V("prompt")), "after a reload the mouth is still open");
  await V("interact"); await waitZone(c.id); await h.settle(6);
  check(await walk([way[1], [hall.x, hall.z - 1]]), "and the grotto can be walked into again");
  await V("face", 0, 0.12); await h.settle(6);
  await shot("9-grotto-after-reload");
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 3).join("; ")})`);
} catch (e) {
  check(false, String(e).split("\n")[0]);
  await shot("crash").catch(() => {});
}
await h.browser.close();
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
