// A new character's first hot meal in the real game: Tanic's knife, then meat, a stick of wood, the glade fire, the roast, eating it.
// The meat is handed over (a rabbit hunt is aim and luck); the wood, the fire, the cooking and the eating are all played.
//   VITE_MP_TEST=1 npx vite build --outDir <dir>, serve it, then
//   node scripts/first-meal.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir> [--before 1]
// --before: the same places in a build without the beat, for comparison.
// --dawn 1: supper at night, then on into the first dawn: home to the bedroll, the board, Sera's notice taken (systems/first-dawn.ts).
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const screens = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] };
const only = arg("only", "desktop"), out = arg("out", "."), before = !!arg("before", ""), dawn = !!arg("dawn", "");
const [width, height] = screens[only], FIRE = { x: -11, z: 53 };
const BOARD = { x: -2.1, z: -15.3 }, FRONT = { x: Math.sin(Math.PI - 0.5), z: Math.cos(Math.PI - 0.5) };
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", seed: 41, serviceWorkers: "block", query: "?bench=1&tier=low&seed=41&fixed=1&hold=1&batchSteps=1" });
const { page } = h, t0 = Date.now();
const note = (...a) => console.log(only, `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const V = async (fn, ...a) => {
  if (fn !== "step") return h.V(fn, ...a);
  if ((await h.V("state")).mode !== "play") return page.waitForTimeout(80);
  await Promise.race([h.V("step", ...a), new Promise((r) => setTimeout(r, 8000))]);
};
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(12); clearInterval(t); } }, 50); });
const until = async (ok, what, n = 80) => { for (let i = 0; i < n; i++) { if (await ok()) return; await V("step", 4); await page.waitForTimeout(80); } assert.fail(what); };
const shot = async (n) => {
  for (let i = 0; i < 80 && await page.locator(".vm-place").count(); i++) { await V("step", 2); await page.waitForTimeout(100); }
  await V("renderMin", 1); await V("step", 6); await page.waitForTimeout(300);
  for (let i = 0; n === "7-night" && i < 30; i++) { await V("setHour", 22); await V("step", 4); await page.waitForTimeout(100); if ((await page.locator(".vm-loop b").textContent()) === "Sleep till first light") break; }
  await page.screenshot({ path: `${out}/${only}-${before ? "before" : "meal"}-${n}.png` });
  const p = await h.V("perf"); note(n, `calls ${p.calls} tris ${p.tris}`);
  await V("renderMin", 12);
};
const count = async (id) => Number((await V("state")).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
const onward = async () => { const t = await V("talkView"); if (t?.choices.length && !t.more) await V("choose", t.choices.at(-1).i); else await V("press", "talk"); };
async function tanic() {
  for (let i = 0; i < 40 && (await V("state")).mode !== "talk"; i++) {
    if (i % 6 === 0) { const n = await V("npc", "tanic"); await V("teleport", n.x + 1.2, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 2); }
    await V("step", 5); await V("interact"); await page.waitForTimeout(60);
  }
  assert.equal((await V("state")).mode, "talk", "Tanic answers");
  for (let i = 0; i < 60 && (await V("state")).mode === "talk"; i++) { await onward(); await V("step", 4); await page.waitForTimeout(60); }
}
const meal = () => page.evaluate(() => {
  const c = document.querySelector(".vm-meal"); if (!c) return null;
  const a = c.getBoundingClientRect(), over = [".vm-stick", ".vm-minimap-button", ".vm-eye", ".vm-topright", ".vm-vitals", ".vm-compass", ".vm-tracker", ".vm-loop", ".vm-hotbar", ".vm-touch button"].filter((s) => [...document.querySelectorAll(s)].some((e) => { const o = e.getBoundingClientRect(); return o.width && a.left < o.right && o.left < a.right && a.top < o.bottom && o.top < a.bottom; }));
  return { title: c.querySelector(".vm-meal-title").textContent, off: a.left < 0 || a.right > innerWidth || a.bottom > innerHeight, over };
});
async function expect(title) {
  if (before) return V("step", 8);
  await until(async () => (await meal())?.title === title, `the card says "${title}", not ${JSON.stringify(await meal())}`);
  const m = await meal(); assert.deepEqual([m.off, m.over], [false, []], title); note("ok:", title);
}
// from beside it, so the player does not stand in front of the flames
const atFire = async () => { await V("teleport", FIRE.x - 1.7, FIRE.z - 1.6, "over"); await V("face", 0.35); await V("camDistance", 6); await V("step", 30); };

try {
  await h.enter("Newcomer"); await V("god", true); await V("setHour", dawn ? 22 : 18.4);
  if (!before) assert.equal(await meal(), null, "nothing about supper before Tanic has seen the knife");
  await tanic();
  // handed over, not made (first-loop.mjs plays the making): only once Tanic's work is taken, then worn from the card
  await until(async () => !/Speak to Tanic/.test((await V("objective")).text ?? ""), "Tanic's work is taken");
  await V("give", "wpn_stone_knife", 1);
  if (!before) { const equip = page.locator(".vm-loop button", { hasText: "Equip it" }); await until(async () => (await equip.count()) > 0, "the card offers to equip the knife"); await equip.click(); await V("step", 10); }
  await tanic();
  // supper is put to a newcomer only once a piece of armour is on (mealHeld)
  await V("give", "arm_leather_head", 1); await V("press", "bag"); await page.waitForSelector(".vm-panel.bag");
  await page.getByRole("button", { name: "Leather Cap", exact: true }).first().evaluate((e) => e.click());
  await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => b.textContent.trim() === "Equip")?.click());
  await V("step", 10); await V("press", "bag"); await V("step", 10);
  await V("hungerTest", 62);
  await expect("Catch your supper"); await V("teleport", 0, 8, "over"); await V("step", 20); await shot("1-hungry");
  await V("give", "mat_meat", 2);
  if (!(await count("mat_wood"))) {
    await expect("Fetch a stick of wood");
    for (let i = 0; i < 25 && !(await count("mat_wood")); i++) {
      const p = await V("state"), n = (await V("nodes", "wood")).filter((x) => x.left > 0 && !x.id.startsWith("oak")).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      await V("teleport", n.x + 1, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 10); await V("interact"); await V("step", 60); await page.waitForTimeout(200);
    }
    assert.ok(await count("mat_wood"), "the wood is gathered");
    await V("step", 10);
    if ((await V("state")).mode === "bag") await V("press", "bag");
  }
  await expect("Stir up the hunters' fire");
  await atFire(); if (!before) assert.equal(await V("prompt"), "Stir up the fire"); await shot("2-cold");
  const wood = await count("mat_wood");
  await V("interact"); await V("step", 30);
  if (!before) {
    await expect("Roast the meat"); assert.equal(await count("mat_wood"), wood, "the wood is kept");
    assert.equal(await V("prompt"), "Roast the meat"); await shot("3-fire");
    await V("interact"); await page.waitForSelector(".vm-panel.bag");
  }
  if (before) { if ((await V("state")).mode !== "bag") await V("press", "bag"); await page.waitForSelector(".vm-panel.bag"); }
  const tab = (re) => page.evaluate((s) => [...document.querySelectorAll(".vm-panel.bag button, .vm-tabs button")].find((b) => new RegExp(s).test(b.textContent.trim()))?.click(), re);
  await tab("^Craft");
  await page.waitForSelector('button[aria-label^="Craft Roast Meat"]:not([disabled])', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('button[aria-label^="Craft Roast Meat"]:not([disabled])').click());
  await until(async () => (await count("cons_roast")) === 1, "the roast is cooked");
  await V("press", "bag"); await V("step", 10);
  await expect("Eat while it's hot"); await atFire(); await shot("4-cooked");
  await V("press", "bag"); await page.waitForSelector(".vm-panel.bag"); await tab("^Backpack$");
  await page.getByRole("button", { name: "Roast Meat", exact: true }).first().evaluate((e) => e.click());
  await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => b.textContent.trim() === "Eat")?.click());
  await until(async () => (await count("cons_roast")) === 0, "the roast is eaten");
  await V("press", "bag"); await V("step", 10);
  await expect("A hot meal");
  if (!before) assert.equal((await V("hungerTest")).state, "well_fed");
  await atFire(); await shot("5-fed");
  if (dawn) {
    const card = () => page.evaluate(() => document.querySelector(".vm-loop b")?.textContent ?? null);
    const says = async (t) => {
      for (let i = 0; i < 150 && (await card()) !== t; i++) { await V("step", 4); await page.waitForTimeout(80); }
      assert.equal(await card(), t); note("ok:", t);
    };
    const clear = () => page.evaluate(() => { const c = document.querySelector(".vm-loop"), a = c.getBoundingClientRect(); return [a.left >= 0 && a.right <= innerWidth, [".vm-meal", ".vm-touch button", ".vm-vitals", ".vm-minimap-button"].filter((s) => [...document.querySelectorAll(s)].some((e) => { const o = e.getBoundingClientRect(); return o.width && a.left < o.right && o.left < a.right && a.top < o.bottom && o.top < a.bottom; }))]; });
    // the realm owns the clock and puts its own hour back within seconds, so the night is laid on again at each look
    for (let i = 0; i < 40 && (await card()) !== "Sleep till first light"; i++) { await V("setHour", 22); await V("step", 4); await page.waitForTimeout(60); }
    assert.equal(await card(), "Sleep till first light"); note("ok: Sleep till first light"); assert.deepEqual(await clear(), [true, []]); await V("setHour", 22); await shot("7-night");
    await V("teleport", -7.4, -10.9, "over"); await V("face", Math.PI); await V("step", 20);
    assert.match(await V("prompt"), /bedroll/); await V("interact");
    await until(async () => ((await V("step", 10)), (await page.locator(".vm-panel").count()) > 0 || (await card()) === "First dawn"), "the night passes", 150);
    await V("step", 40); await page.waitForTimeout(1200);
    if (await page.locator(".vm-panel").count()) { await V("press", "close"); await V("step", 10); }
    await says("First dawn"); await V("setHour", 6.6); await V("teleport", 1.5, -30, "over"); await V("face", 0); await V("camDistance", 7); await V("step", 40); await shot("8-dawn");
    await V("camDistance", 5.8); await V("teleport", BOARD.x + FRONT.x * 1.9, BOARD.z + FRONT.z * 1.9, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z)); await V("step", 12); await V("renderMin", 1); await V("step", 3);
    const read = page.locator(".vm-nb-cluster button");
    await until(async () => (await read.count()) > 0, "the board can be read"); await read.evaluate((e) => e.click());
    await page.waitForSelector(".vm-nb .is-fresh");
    assert.match(await page.locator(".vm-nb .is-fresh .vm-nb-stamp").textContent(), /New this morning/);
    await page.waitForTimeout(700);
    const seen = await page.locator(".vm-nb-take").evaluate((e) => { const a = e.getBoundingClientRect(), o = e.closest(".vm-scroll").getBoundingClientRect(); return a.top >= o.top && a.bottom <= o.bottom + 1 && a.height >= 40; });
    assert.ok(seen, "the take button is on screen");
    await page.screenshot({ path: `${out}/${only}-meal-9-board.png` }); note("ok: the new notice is lit");
    await page.locator(".vm-nb-take").evaluate((e) => e.click()); await V("step", 10);
    await says("Sera's notice is yours"); await page.waitForTimeout(900);
    assert.equal(await page.locator(".vm-dawn-won").count(), 1);
    await page.screenshot({ path: `${out}/${only}-meal-10-taken.png` });
    await page.waitForTimeout(10_000); await V("step", 10);
    await says("Speak to Sera");
    assert.equal(await page.locator(".vm-dawn-won").count(), 0);
  }
  if (!before) {
    await page.reload(); await h.enter("Newcomer"); await V("god", true); await V("hungerTest", 30); await atFire(); await V("step", 30);
    assert.equal(await meal(), null, "once is enough: no card after a reload, even hungry");
    assert.equal(await V("prompt"), "Hunters' campfire", "and the fire is just the fire again");
    await shot("6-after-reload");
  }
  assert.deepEqual(h.errors, []);
  note("passed");
} catch (e) {
  note("FAIL", e.message.slice(0, 500), JSON.stringify(await meal().catch(() => null)));
  await page.screenshot({ path: `${out}/${only}-fail.png` }).catch(() => {});
  process.exitCode = 1;
}
await h.browser.close();
