// The sap and the warden: it runs while he can wake, all through the fight; he is beaten by real blows on the player's own
// realm and it goes out; it is still out after a reload; and it runs again if he is called back for a rematch.
//   npx vite --host 127.0.0.1 --port 5191 --strictPort &   node scripts/w10/sap.mjs --url http://127.0.0.1:5191/ --out <dir> [--profile mobile] [--tier high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";
import { PATH_MAIN } from "../../src/game/world/layout.ts";
import { GROVE, WAKE_S, toShrine } from "../../src/game/world/warden-line.ts";

const out = arg("out", "/tmp/w10"), tier = arg("tier", "low"), mobile = arg("profile", "desktop") === "mobile";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: mobile ? 390 : 1280, height: mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, name = `sap-${mobile ? "mobile" : "desktop"}-${tier}`;
const road = (z, side = 0) => { const p = PATH_MAIN.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a)); return { x: p[0] + side, z: p[1] }; };
const face = (a, b, pitch) => V("face", Math.atan2(b.x - a.x, b.z - a.z), pitch);
const small = (on) => page.evaluate((on) => { document.getElementById("lb")?.remove(); if (on) { const s = document.createElement("style"); s.id = "lb"; s.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important}"; document.head.append(s); } window.dispatchEvent(new Event("resize")); }, on);

await page.addInitScript(() => {
  // how far the sap has gone out, as the graphics card is given it
  const gl = WebGL2RenderingContext.prototype, where = gl.getUniformLocation, set = gl.uniform1f, ours = new WeakSet();
  gl.getUniformLocation = function (p, n) { const l = where.call(this, p, n); if (l && n === "uRest") ours.add(l); return l; };
  gl.uniform1f = function (l, v) { if (l && ours.has(l)) window.__rest = v; return set.call(this, l, v); };
  document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.id = "lb"; s.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important}"; document.head.append(s); });
  const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30);
});
/** Draws, and says how far the sap has gone out. three.js sends a value only when it changes, so nothing sent yet is 0. */
const rest = async () => { await V("renderMin", 1); await V("step", 2); await V("renderMin", 1e6); return page.evaluate(() => window.__rest ?? 0); };
const settled = async (to, ms = 14000) => { let r; for (const t0 = Date.now(); Date.now() - t0 < ms;) { r = await rest(); if (r === to) return r; await page.waitForTimeout(250); } return r; };
const boss = () => V("bossState", "bram");
const views = { road: [road(149), road(136, 3), 0.1], door: [toShrine(WAKE_S - 9), GROVE, 0.05], ring: [toShrine(WAKE_S - 2.5), GROVE, 0.3] };
const look = async (shot, only = Object.keys(views)) => {
  await small(false);
  for (const v of only) {
    const [p, at, pitch] = views[v];
    for (let n = 0; n < 2; n++) { await V("setHour", 16.5); await V("teleport", p.x, p.z, "over"); await face(p, at, pitch); if (!n) await V("step", 24); }
    await rest();
    await page.screenshot({ path: join(out, `${name}-${v}-${shot}.png`), timeout: 120000 });
  }
  await small(true);
};

try {
  await h.enter("Resin");
  await V("god", true);
  // the realm believes nobody who runs faster than a horse: up the road in hops, a save at each and the first where he starts
  await V("beat");
  const me = await V("state");
  for (let i = 1; i <= 4; i++) { await V("teleport", me.x + ((GROVE.x - me.x) * i) / 4, me.z + ((GROVE.z - 14 - me.z) * i) / 4, "over"); await V("step", 2); await page.waitForTimeout(4600); await V("beat"); }
  await V("give", "wpn_grave_blade", 1); await page.keyboard.press("Digit1"); await page.waitForTimeout(500);
  assert.equal(await rest(), 0, "awake on the way in");
  await look("1-awake");

  await V("teleport", GROVE.x, GROVE.z - 4, "over"); await V("step", 30); await V("beat"); await page.waitForTimeout(400);
  let b, blows = 0, worst = 0;
  for (; blows < 200; blows++) {
    b = await boss();
    if (b.st === "dying" || b.st === "dead") break;
    if (blows % 5 === 0) await V("teleport", GROVE.x + Math.cos(blows) * 4, GROVE.z + Math.sin(blows) * 4, "over");
    await V("step", 12); worst = Math.max(worst, await rest());
    await V("strike", "bram", 50); await page.waitForTimeout(200);
  }
  assert.ok(b.st === "dying" || b.st === "dead", `beaten by real blows: ${JSON.stringify(b)}`);
  assert.equal(worst, 0, "the sap runs all through the fight");
  // his reward card stops the world until it is closed, in the middle of a step if it comes to it: so nudged, not waited for
  let card = false;
  for (let n = 0; n < 150 && !card; n++) {
    await page.evaluate(() => void window.__veyr.step(20)); await page.waitForTimeout(150);
    if ((card = (await V("state")).mode === "reward")) await V("press", "rewardClose");
  }
  assert.ok(card, "the realm paid for him");
  await page.waitForTimeout(500);
  assert.equal((await boss()).st, "dead");
  assert.equal(await settled(1), 1, "it goes out once he is down");
  await look("2-beaten");

  await page.waitForTimeout(6000); await V("beat"); await page.waitForTimeout(1500);
  await page.reload();
  await h.enter("Resin");
  await V("god", true); await page.waitForTimeout(1500);
  await V("teleport", road(149).x, road(149).z, "over"); await V("step", 10);
  assert.equal((await boss()).st, "dead", "the save still has him beaten");
  assert.equal(await settled(1, 5000), 1, "and the sap is out from the first look, down at the castle's end of the road");
  await look("3-reloaded", ["road", "door"]);

  await V("teleport", toShrine(WAKE_S - 6).x, toShrine(WAKE_S - 6).z, "over");
  assert.ok(await V("rematch", "bram")); await V("step", 30);
  assert.equal(await settled(0, 8000), 0, "called back for a rematch, he wakes it");
  assert.deepEqual(h.errors, []);
  console.log(name, `ok: awake through ${blows} real blows, out when he fell, out after a reload, awake again for a rematch`);
} finally {
  await h.browser.close();
}
