// A watchfire built by hand, lit after dark, and three waves of raiders held off. On a production preview:
//   node scripts/homestead-watchfire.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-watchfire"), touch = process.argv.includes("--touch"), label = touch ? "phone" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${arg("tier", "low")}`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
/** The harness can wait ten minutes for the name field of a creator that has just closed; half a minute lets it look again. */
const enter = async (name) => { page.setDefaultTimeout(30000); await h.enter(name); page.setDefaultTimeout(600000); };
const wait = (fn, a, timeout = 45000) => page.waitForFunction(fn, a, { timeout });
const shot = async (name) => { await V("renderMin", 1); await h.settle(3); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); await V("renderMin", 24); };
const press = async (sel, code) => { if (touch) await page.locator(sel).first().tap({ force: true }); else await page.keyboard.press(code); };
let at;
const raid = () => V("raid");
const counts = async () => { await V("renderMin", 1); await h.settle(3); const { main } = (await V("benchFrame")).passes; await V("renderMin", 24); return main; };
const light = async () => { await V("teleport", at.x, at.z - 1.5, "over"); await V("aim", at.x, at.z); await h.settle(3); };
const said = (re) => wait((src) => new RegExp(src, "i").test(document.body.innerText), re.source, 90000);
try {
  await enter("Watchfire Check");
  await V("soloHour", 15);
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
  for (const [id, n] of [["mat_wood", 6], ["mat_stone", 6], ["mat_iron", 2]]) await V("give", id, n);
  await V("refresh");
  await V("face", 0, 0.5);
  await press(".vm-home-toggle", "KeyB");
  await page.locator(".vm-builder").waitFor();
  await page.locator(".vm-build-picker button").filter({ hasText: /^Watchfire$/ }).evaluate((b) => b.click());
  await wait(() => document.querySelector(".vm-builder").dataset.valid === "true");
  await V("teleport", at.x, at.z - 3.4, "over");
  await V("face", 0, 0.4);
  await shot("1-placing");
  if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
  await said(/Watchfire placed/);
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  await press(".vm-eye", "KeyV");
  at = (await V("watchfires"))[0];
  await light();
  await wait(() => /Watchfire · light it after dark/.test(window.__veyr.prompt() ?? ""));
  await press(".vm-prompt", "KeyE");
  await said(/Raiders keep off by day/);
  assert.equal(await raid(), null);
  console.log("ok  built by hand; by day it will not call anyone");

  await V("soloHour", 21);
  await light();
  await wait(() => window.__veyr.prompt() === "Light the watchfire");
  console.log("counts before it is lit", JSON.stringify(await counts()));
  await press(".vm-prompt", "KeyE");
  await wait(() => window.__veyr.raid()?.phase === "fight", null, 60000);
  await V("teleport", at.x, at.z + 55, "over");
  await said(/You leave the fire behind/);
  assert.equal(await raid(), null);
  console.log("ok  walking away puts the fire out and the raiders go");
  await light();
  await wait(() => window.__veyr.prompt() === "Light the watchfire", null, 60000);
  const before = await V("state");
  // refused for a few seconds after a fight, so ask again as a player would
  for (let i = 0; i < 12 && !(await raid()); i++) {
    await press(".vm-prompt", "KeyE");
    await wait(() => window.__veyr.raid(), null, 6000).catch(() => {});
  }
  assert.ok(await raid(), "the fire can be lit again after it was left");
  await shot("2-lit");
  for (let w = 1; w <= 3; w++) {
    await wait((n) => { const r = window.__veyr.raid(); return r?.wave === n && r.phase === "fight" && r.raiders.some((m) => m.alive); }, w, 60000);
    let r = await raid();
    const alive = r.raiders.filter((m) => m.alive);
    for (const m of alive) assert.ok(Math.hypot(m.x - at.x, m.z - at.z) > 7, "they come from outside");
    // let them reach the fire, then fight them where they stand
    await wait(() => { const v = window.__veyr, p = v.state(); return v.raid()?.raiders.some((m) => m.alive && Math.hypot(m.x - p.x, m.z - p.z) < 5); }, null, 60000);
    r = await raid();
    const near = r.raiders.filter((m) => m.alive).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
    await V("aim", near.x, near.z);
    await shot(`${w + 2}-wave-${w}`);
    if (w === 3) console.log("counts with the fire lit and wave 3 in view", JSON.stringify(await counts()));
    console.log(`ok  wave ${w}: ${alive.map((m) => m.k).join(", ")} came in to the fire`);
    if (w === 1) {
      const hp0 = near.hp;
      for (let i = 0; i < 12; i++) {
        const t = (await raid()).raiders.filter((m) => m.alive).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
        if (!t || t.hp < hp0) break;
        await V("aim", t.x, t.z);
        await press(".vm-attack", "KeyJ");
        await h.settle(12);
      }
    }
    // the fighting itself is the ordinary game's; this route proves the raid
    for (let i = 0; i < 12; i++) {
      const left = (await raid())?.raiders.filter((m) => m.alive) ?? [];
      if (!left.length) break;
      await V("hitMob", left[0].k, 999);
      await h.settle(2);
    }
  }
  await said(/Raid held/);
  await shot("6-held");
  await wait(() => window.__veyr.raid() === null);
  console.log("ok  all three waves held", before.hp, "->", (await V("state")).hp);
  await page.waitForTimeout(5000);
  assert.equal((await V("mobs")).filter((m) => Math.hypot(m.x - at.x, m.z - at.z) < 20 && /goblin|bandit/.test(m.k)).length, 0);
  await page.reload();
  await enter("Watchfire Check");
  await V("soloHour", 22);
  await light();
  await wait(() => /Watchfire · held tonight/.test(window.__veyr.prompt() ?? ""));
  await shot("7-after-reload");
  console.log("ok  after a reload the fire stands and will not pay twice in one night");
  assert.deepEqual(h.errors, []);
} catch (e) {
  await shot("zz-failure").catch(() => {});
  throw e;
} finally { await h.browser.close(); }
