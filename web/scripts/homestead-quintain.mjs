// A quintain built by hand, struck, and rolled clear of. On a production preview:
//   node scripts/homestead-quintain.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-quintain"), touch = process.argv.includes("--touch"), label = touch ? "phone" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${arg("tier", "low")}`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
/** The harness can wait ten minutes for the name field of a creator that has just closed; half a minute lets it look again. */
const enter = async (name) => { page.setDefaultTimeout(30000); await h.enter(name); page.setDefaultTimeout(600000); };
const wait = (fn, a, timeout = 45000) => page.waitForFunction(fn, a, { timeout });
const shot = async (name) => { await V("renderMin", 1); await h.settle(3); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); await V("renderMin", 24); };
const arm = async () => (await V("quintains"))[0];
const press = async (sel, code) => { if (touch) await page.locator(sel).first().tap({ force: true }); else await page.keyboard.press(code); };
let at, cdp;
/** Beside the post, facing it, `d` metres out. */
const beside = async (d = 1.3) => {
  await V("teleport", at.x, at.z - d, "over");
  await V("aim", at.x, at.z);
  await h.settle(2);
};
const strike = async () => {
  for (let i = 0; i < 8; i++) {
    await V("aim", at.x, at.z);
    await press(".vm-attack", "KeyJ");
    if (await wait(() => Math.abs(window.__veyr.quintains()[0].spin) > 2, null, 5000).then(() => true, () => false)) return;
  }
  throw new Error("the blow never turned the arm");
};
try {
  await enter("Quintain Check");
  await V("setHour", 11);
  await V("renderMin", 24);
  at = await page.evaluate(() => {
    const g = window.__veyr.ground;
    for (let x = 5; x <= 15; x += 2) for (let z = -60; z <= -46; z += 2) { // the old homestead plot: level, and clear of the road
      let clear = true, lo = Infinity, hi = -Infinity;
      for (let dx = -2; dx <= 2 && clear; dx += 0.4) for (let dz = -5; dz <= 2; dz += 0.4) {
        const p = g(x + dx, z + dz);
        if (p.blocked || p.solid) { clear = false; break; }
        lo = Math.min(lo, p.y); hi = Math.max(hi, p.y);
      }
      if (clear && hi - lo < 0.9) return { x, z };
    }
    return null;
  });
  assert.ok(at, "no open ground");
  console.log("building at", JSON.stringify(at));
  await V("teleport", at.x, at.z - 3, "over");
  await V("soloPlace");
  for (const [id, n] of [["mat_wood", 8], ["mat_fibre", 4], ["mat_iron", 1]]) await V("give", id, n);
  await V("refresh");
  await V("face", 0, 0.5);
  await press(".vm-home-toggle", "KeyB");
  await page.locator(".vm-builder").waitFor();
  await page.locator(".vm-build-picker button").filter({ hasText: /^Quintain$/ }).evaluate((b) => b.click());
  await wait(() => document.querySelector(".vm-builder").dataset.valid === "true").catch(async (e) => { console.error(await page.locator(".vm-build-status").innerText()); throw e; });
  await V("teleport", at.x, at.z - 4.4, "over");
  await V("face", 0, 0.35);
  await shot("1-placing");
  for (let i = 0; i < 6 && !(await arm()); i++) {
    if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
    await wait(() => window.__veyr.quintains().length, null, 6000).catch(() => {});
  }
  const q = await arm();
  assert.ok(q, "placed: " + await page.locator(".vm-builder").innerText());
  at = { x: q.x, z: q.z };
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  await press(".vm-eye", "KeyV"); // the rest is played over the shoulder
  await beside(3.4);
  await shot("2-standing");
  console.log("ok  built by hand from wood, fibre and one iron");

  // stand still after a blow and the sandbag comes round
  const before = await V("state"), marks = await V("progress");
  await beside();
  await strike();
  await shot("3-struck");
  await wait(() => /Knocked/.test(document.body.innerText) || Math.abs(window.__veyr.quintains()[0].spin) < 1, null);
  let moved = 0;
  for (let i = 0; i < 4 && moved < 0.3; i++) {
    await beside();
    await strike();
    const from = await V("state");
    await wait(() => window.__veyr.quintains()[0].touching, null, 30000).catch(() => {});
    await h.settle(30);
    const now = await V("state");
    moved = Math.hypot(now.x - from.x, now.z - from.z);
  }
  assert.ok(moved >= 0.3, `the bag shoves whoever stands still (moved ${moved.toFixed(2)} m)`);
  assert.equal((await V("state")).hp, before.hp, "and takes no health");
  console.log(`ok  the sandbag knocked them ${moved.toFixed(1)} m and took no health`);

  if (touch) {
    cdp = await page.context().newCDPSession(page);
    const b = await page.locator(".vm-dodge").boundingBox();
    const p = { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 };
    await page.exposeFunction("roll", async () => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    });
  }
  let best = 0, tries = 0;
  for (; tries < 20 && !best; tries++) {
    await beside();
    await strike();
    best = await page.evaluate(async ([lead, touch]) => {
      const v = window.__veyr, frame = () => new Promise((r) => requestAnimationFrame(r)), end = performance.now() + 15000;
      for (;;) {
        const q = v.quintains()[0], me = v.state();
        if (Math.abs(q.spin) < 1.2 || performance.now() > end) return 0;
        // seconds until the bag reaches the player, going the way it turns
        const mine = Math.atan2(me.z - q.z, -(me.x - q.x)), full = Math.PI * 2;
        const gap = ((mine - q.angle - q.yaw) * Math.sign(q.spin) % full + full) % full;
        if (q.travelled > 0.7 && gap - 0.46 < Math.abs(q.spin) * lead && gap > 0.46) break;
        await frame();
      }
      if (touch) void window.roll();
      else { window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true })); window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", bubbles: true })); }
      for (let i = 0; i < 25; i++) { await frame(); if (v.quintains()[0].best) return v.quintains()[0].best; }
      return 0;
    }, [0.04 + (tries % 5) * (touch ? 0.09 : 0.04), touch]);
  }
  assert.ok(best, "no roll went clear of the bag");
  await shot("4-clean");
  console.log(`ok  rolled clear of the bag on try ${tries}`);
  assert.deepEqual(await V("progress"), marks, "practice pays no experience and no marks");

  await beside();
  await wait(() => window.__veyr.prompt()?.includes("Steady it · best run 1"));
  await press(".vm-prompt", "KeyE");
  await wait(() => /Hardest blow \d+\. Best run: 1 clean roll\./.test(document.body.innerText));
  await page.screenshot({ path: `${out}/${label}-5-tally.png`, timeout: 90000 }); // at once: the line fades
  assert.equal((await arm()).spin, 0);

  await page.waitForTimeout(6000);
  await page.reload();
  await enter("Quintain Check");
  await V("renderMin", 24);
  await V("setHour", 11);
  await beside(3.4);
  const kept = await arm();
  assert.ok(kept && kept.x === at.x && kept.z === at.z && kept.best === 1 && kept.blow > 0, JSON.stringify(kept));
  await shot("6-after-reload");
  console.log("ok  the quintain, the best run and the hardest blow are there after a reload");
  assert.deepEqual(h.errors, []);
} catch (e) {
  await shot("zz-failure").catch(() => {});
  throw e;
} finally { await h.browser.close(); }
