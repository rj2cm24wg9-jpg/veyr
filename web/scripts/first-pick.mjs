// The first stone pick, in the real game: from the chest at home to the flint, the wood, the bench and the first stone, with a
// reload part way. VITE_MP_TEST=1 npx vite build --outDir <dir>, serve it, then
//   node scripts/first-pick.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir>
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const screens = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] };
const only = arg("only", "desktop"), out = arg("out", "."), before = false;
const [width, height] = screens[only], CHEST = { x: -7.9, z: -15.6 };
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", seed: 41, serviceWorkers: "block", query: "?bench=1&tier=low&seed=41&fixed=1&hold=1&batchSteps=1" });
const { page } = h, t0 = Date.now();
const note = (...a) => console.log(only, `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const V = async (fn, ...a) => {
  if (fn !== "step") return h.V(fn, ...a);
  if ((await h.V("state")).mode !== "play") return page.waitForTimeout(80);
  await Promise.race([h.V("step", ...a), new Promise((r) => setTimeout(r, 8000))]);
};
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(12); clearInterval(t); } }, 50); });
const until = async (ok, what, n = 80) => { await V("renderMin", 1); for (let i = 0; i < n; i++) { if (await ok()) return void (await V("renderMin", 12)); await V("step", 4); await page.waitForTimeout(80); } assert.fail(what); };
const shot = async (n) => {
  for (let i = 0; i < 80 && await page.locator(".vm-place").count(); i++) { await V("step", 2); await page.waitForTimeout(100); }
  await V("renderMin", 1); await V("step", 6); await page.waitForTimeout(300);
  for (let i = 0; n === "7-night" && i < 30; i++) { await V("setHour", 22); await V("step", 4); await page.waitForTimeout(100); if ((await page.locator(".vm-loop b").textContent()) === "Sleep till first light") break; }
  await page.screenshot({ path: `${out}/${only}-pick-${n}.png` });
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
const card = () => page.evaluate(() => {
  const c = document.querySelector(".vm-toy"); if (!c) return null;
  const a = c.getBoundingClientRect(), over = [".vm-stick", ".vm-minimap-button", ".vm-eye", ".vm-topright", ".vm-vitals", ".vm-compass", ".vm-tracker", ".vm-hotbar", ".vm-touch button", ".vm-meal", ".vm-loop"].filter((s) => [...document.querySelectorAll(s)].some((e) => { const o = e.getBoundingClientRect(); return o.width && a.left < o.right && o.left < a.right && a.top < o.bottom && o.top < a.bottom; }));
  return { title: c.querySelector("b").textContent, way: c.querySelector("em")?.textContent ?? "", off: a.left < 0 || a.right > innerWidth || a.bottom > innerHeight, over };
});
const sub = () => page.evaluate(() => document.querySelector(".vm-toy span")?.textContent ?? "");
const says = async (title) => {
  await until(async () => (await card())?.title === title, `the side card says "${title}"`, 100);
  const c = await card(); assert.deepEqual([c.off, c.over], [false, []], title); note("ok:", title, c.way);
};

// gather at the nearest of the world's own nodes until enough is carried; the card's distance must agree that it is the place
async function gather(kind, id, n, name) {
  const p = await V("state"), nodes = (await V("nodes", kind)).filter((x) => x.left > 0 && !x.id.startsWith("oak")).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  const at = nodes[0];
  await V("teleport", at.x + 1.2, at.z, "over"); await V("face", -Math.PI / 2); await V("step", 30);
  await until(async () => { const m = ((await card())?.way ?? "").match(/(\d+) m/); return !!m && Number(m[1]) <= 3; }, `the card points at this ${kind}`, 100); note("ok: points at", kind, (await card()).way);
  if (name) await shot(name);
  await until(async () => { if ((await count(id)) >= n) return true; await V("interact"); await V("step", 40); return false; }, `${kind} is gathered`, 60);
}
try {
  await h.enter("Newcomer"); await V("god", true); await V("setHour", 12); await V("camDistance", 5.8);
  await tanic();
  await until(async () => !/Speak to Tanic/.test((await V("objective")).text ?? ""), "Tanic's work is taken");
  await V("give", "wpn_stone_knife", 1);
  const equip = page.locator(".vm-loop button", { hasText: "Equip it" }); await until(async () => (await equip.count()) > 0, "the card offers to equip the knife"); await equip.click(); await V("step", 10);
  await tanic();
  await V("teleport", CHEST.x + 0.9, CHEST.z + 1.3, "over"); await V("face", -Math.PI / 2 - 0.5); await V("step", 40);
  await until(async () => (await V("prompt")) === "Open your chest", "the chest can be opened", 100);
  // the realm refuses a chest you were nowhere near a moment ago: let it hear where the jump ended
  await page.waitForTimeout(6_000); await V("step", 10); await V("interact"); await V("step", 10);
  await until(async () => (await count("mat_fibre")) === 2 && (await count("mat_wood")) === 1, "the fibre and wood are in the bag", 100);
  await says("Home, then");
  await page.waitForTimeout(12_500); await V("step", 10);
  await says("A stone pick"); assert.match(await sub(), /flint.*0 of 3/); await until(async () => /\d+ m/.test((await card()).way), "it says how far", 100); await shot("1-flint");
  await gather("flint", "mat_flint", 3, "2-at-flint");
  await until(async () => /wood.*1 of 2/.test(await sub()), "the card moves on to wood", 100); note("ok: wood next");
  // leaving part way: the solo realm writes itself to the device a few seconds after a change
  await page.waitForTimeout(20_000);
  await page.reload(); await h.enter("Newcomer"); await V("god", true); await V("camDistance", 5.8); await V("step", 40);
  await says("A stone pick"); assert.match(await sub(), /wood.*1 of 2/); note("ok: the same step after a reload");
  await gather("wood", "mat_wood", 2, "3-wood");
  await until(async () => /workbench/.test(await sub()), "the card sends you to the bench", 100);
  await V("teleport", 6.6, 13.2, "over"); await V("face", 0); await V("step", 40);
  const bench = page.locator(".vm-prompt", { hasText: "Workbench" });
  await until(async () => (await bench.count()) > 0 && /Open the workbench/.test(await sub()), "the card and the game both point at the bench", 100); await says("A stone pick"); await shot("4-bench");
  await bench.evaluate((e) => e.click()); await V("step", 10); await page.waitForSelector(".vm-panel.bag");
  const make = 'button[aria-label^="Craft Stone Pick"]:not([disabled])';
  await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button, .vm-tabs button")].find((b) => /^Craft/.test(b.textContent.trim()))?.click());
  await page.waitForSelector(make, { timeout: 60000 }); await page.evaluate((s) => document.querySelector(s).click(), make);
  await until(async () => (await count("wpn_stone_pick")) === 1, "the pick is made", 100); await V("press", "bag"); await V("step", 10); note("ok: pick made");
  await until(async () => /stone/i.test(await sub()), "the card sends you to stone", 100);
  await gather("stone", "mat_stone", 1, "5-stone");
  await says("Pick and stone"); await shot("6-done");
  await page.waitForTimeout(13_000); await V("step", 10);
  assert.notEqual((await card())?.title, "A stone pick"); assert.notEqual((await card())?.title, "Pick and stone"); note("ok: cleared");
  assert.deepEqual(h.errors, []);
  note("passed");
} catch (e) {
  note("FAIL", e.message.slice(0, 500), JSON.stringify(await card().catch(() => null)));
  await page.screenshot({ path: `${out}/${only}-fail.png` }).catch(() => {});
  process.exitCode = 1;
}
await h.browser.close();
