// The Keeper of Tolls by the Kingsroad, on the player's own realm and with their own controls: seen from the road, his price
// told, turned back from, one stamp given and turned back from again, then paid, and the bricked gate looked at.
//   npx vite preview --host 127.0.0.1 --port 5191 --strictPort &   node scripts/keeper-approach/approach.mjs --out <dir> [--profile mobile|landscape] [--tier high] [--hour 17.6]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OX, arg, open } from "../lib/harness.mjs";
import { GATE, PANS, PRICE, TOLL, from, place } from "../../src/game/world/keeper-approach-run.ts";

const out = arg("out", "/tmp/keeper-approach"), tier = arg("tier", "low"), profile = arg("profile", "desktop"), mobile = profile !== "desktop", side = profile === "landscape", hour = Number(arg("hour", "17.6"));
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: side ? 844 : mobile ? 390 : 1280, height: side ? 390 : mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, name = `${profile}-${tier}`;
// the realm owns the clock: the hour is pinned at the start of every frame instead, so no picture is lit for another one
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { if (window.__hour) window.__veyr?.setHour?.(window.__hour); cb(t); });
  const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30);
});
const text = () => page.evaluate(() => document.body.innerText);
const step = async (n) => { for (; n > 0; n -= 30) { await V("setHour", hour); await V("step", Math.min(30, n)); } };
const draw = async () => { await V("renderMin", 1); await V("setHour", hour); await V("step", 2); await V("renderMin", 1e6); };
const shot = async (s) => { await draw(); await page.screenshot({ path: join(out, `${name}-${s}.png`), timeout: 120000 }); };
const at = async () => { const s = await V("state"); return { x: s.x - OX.kingdom, z: s.z, y: s.y, hp: s.hp, zone: s.zone, crowns: s.crowns }; };
const face = async (to, pitch = 0.16) => { const a = await at(); await V("face", Math.atan2(to.x - a.x, to.z - a.z), pitch); };
const says = async (re, max = 120) => { for (let n = 0; n < max; n += 6) { if (re.test(await text())) return true; await V("step", 6); await page.waitForTimeout(20); } console.log("heard:", (await text()).slice(-300)); return false; };
/** The forward key, or the stick pushed right up. */
const push = async (on) => {
  if (!mobile) return on ? page.keyboard.down("KeyW") : page.keyboard.up("KeyW");
  const cdp = (push.cdp ??= await page.context().newCDPSession(page)), q = await page.evaluate(() => { const b = document.querySelector(".vm-stick").getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  if (!on) return cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [q] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: q.x, y: q.y - 48 }] });
};
const walk = async (to, { near = 0.45, max = 900, done, pitch } = {}) => {
  await face(to, pitch); await push(true); let a;
  for (let n = 0; n < max; n += 3) { await V("step", 3); await face(to, pitch); a = await at(); if (Math.hypot(a.x - to.x, a.z - to.z) < near || (done && (await done(a)))) break; }
  await push(false); await V("step", 3); return at();
};
const act = async (label) => {
  await V("step", 6);
  if (!mobile) return page.keyboard.press("KeyE");
  await page.waitForFunction((l) => [...document.querySelectorAll("button")].some((b) => b.innerText.includes(l)), label, { timeout: 5000 });
  const q = await page.evaluate((l) => { const b = [...document.querySelectorAll("button")].find((x) => x.innerText.includes(l)).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, label);
  await page.touchscreen.tap(...q); // it pulses, so it is never still enough for a locator
};
const WEST = { x: -140, z: 0.6 }, ROAD = { x: -115.4, z: 0.2 }, BY = place(0, 2.5), OFF = { x: -127, z: 0 };

try {
  await h.enter("Payer"); await page.evaluate((q) => { window.__hour = q; }, hour);
  await V("god", true); await V("beat"); await V("loadZone", "kingdom");
  await V("teleport", OX.kingdom + WEST.x, WEST.z, "kingdom"); await page.waitForTimeout(2500); await step(60);
  const crowns = (await at()).crowns;
  await face(TOLL, 0.1); await step(12); await face(TOLL, 0.1); await shot("1-road"); const far = await V("perf");
  let a = await walk(ROAD, { done: async () => /A bell tolls ahead/.test(await text()) });
  assert.ok(from(a) > 18, "the bell is heard well up the road: " + from(a).toFixed(1)); await face(TOLL, 0.1); await shot("2-bell");
  a = await walk(BY, { done: async () => /Toll: two stamps/.test(await text()) });
  assert.match(await text(), /Stand on each pan, or turn back/); await face(TOLL, 0.02); await step(20); await face(TOLL, 0.02); await shot("3-price"); const near = await V("perf");
  await walk(BY, { near: 0.8 }); await act("Ask the price"); assert.ok(await says(/One crossing, two stamps/), "he says it himself");
  // no: back the way you came
  await walk(OFF, { near: 1 }); assert.ok(await says(/You turn back\. Nothing owed: the road is open/), "let go"); await step(9); await face(TOLL, 0.08); await step(12); await face(TOLL, 0.08); await shot("4-back");
  // one stamp, and then no after all
  await walk(PANS[1]); await step(20); assert.ok(await says(/One stamp\. Now the other pan/), "one given");
  const stood = await at(); await face(place(0, -1), 0.0); await step(20); await face(place(0, -1), 0.0); await shot("5-stamp");
  await step(120); assert.ok(!/Paid\. Gold/.test(await text()), "one is not two");
  await walk({ x: ROAD.x - 2, z: 0 }); await walk(OFF, { near: 1 }); assert.ok(await says(/He wipes the stamp\. Nothing owed/), "wiped");
  // and paid
  await walk({ x: ROAD.x - 2, z: 0 }); await walk(PANS[1]); assert.ok(await says(/One stamp\. Now the other pan/), "asked afresh");
  await walk(BY, { near: 0.7 }); await walk(PANS[0]); assert.ok(await says(/Paid\. Gold runs along the ruts/), "paid");
  await walk(place(0.4, 4.6), { near: 0.5 }); await face(TOLL, 0.04); await step(10); await face(TOLL, 0.04); await shot("6-paid");
  await walk(BY, { near: 0.8 }); await act("Ask about his book"); assert.ok(await says(/I wrote down one cart/), "what paying buys: what he left out");
  await walk({ x: GATE.x - 0.4, z: 1.2 }); await face(GATE, 0.06); await step(10); await face(GATE, 0.06); await shot("7-ruts");
  await walk(GATE, { near: 1.6, max: 240 }); await act("Look at the bricked gate"); assert.ok(await says(/something heavy shifts its feet/), "the lead");
  a = await at(); assert.ok(a.z < GATE.z - 0.5, "the gate is solid");
  // no dead end: the road goes on, both ways, and he asks nothing more
  await walk({ x: -96, z: -0.4 }); a = await at(); assert.ok(a.x > -98, "on down the road"); assert.equal(a.crowns, crowns, "not a crown spent");
  await V("teleport", OX.kingdom + PRICE.x - 1.9, PRICE.z + 1.3, "kingdom"); await step(6); await face(PRICE, 0.02); await step(12); await face(PRICE, 0.02); await shot("8-board"); await act("Read the toll board"); assert.ok(await says(/A cart is two red stamps/), "the board");
  assert.ok(!/turn back/i.test((await text()).split("A cart is")[0].slice(-200)), "paid once, not asked again");
  console.log(name, "stood on the pan at", stood.y.toFixed(2), "| draws", `road ${far.calls}/${far.tris}, at him ${near.calls}/${near.tris}`);
  assert.deepEqual(h.errors, []);
  console.log(name, "ok");
} catch (e) { await draw().catch(() => {}); await page.screenshot({ path: join(out, name + "-failed.png") }).catch(() => {}); console.log(JSON.stringify(await at().catch(() => null))); throw e; } finally { await h.browser.close(); }
