// The shelter and the chest, in the real game: Tanic's knife, the card home, the chest, what was in it, a reload.
//   VITE_MP_TEST=1 npx vite build --outDir <dir>, serve it, then
//   node scripts/first-shelter.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir>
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
  await page.screenshot({ path: `${out}/${only}-shelter-${n}.png` });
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
const says = async (title) => {
  await until(async () => (await card())?.title === title, `the side card says "${title}"`, 100);
  const c = await card(); assert.deepEqual([c.off, c.over], [false, []], title); note("ok:", title, c.way);
};

try {
  await h.enter("Newcomer"); await V("god", true); await V("setHour", 12);
  await V("camDistance", 5.8); await V("teleport", -2, -13, "over"); await V("face", -Math.PI / 2); await V("step", 20);
  assert.equal(await card(), null, "no card before Tanic has seen the knife");
  await tanic();
  await until(async () => !/Speak to Tanic/.test((await V("objective")).text ?? ""), "Tanic's work is taken");
  await V("give", "wpn_stone_knife", 1);
  const equip = page.locator(".vm-loop button", { hasText: "Equip it" }); await until(async () => (await equip.count()) > 0, "the card offers to equip the knife"); await equip.click(); await V("step", 10);
  await tanic();
  await V("teleport", -2, -13, "over"); await V("face", -Math.PI / 2 - 0.3); await V("step", 30);
  await says("Your shelter"); await until(async () => /\d+ m/.test((await card()).way), "it says how far", 100); await until(async () => !(await page.locator(".vm-banner").count()), "the quest banner clears", 200); await shot("1-lead");
  const before = { fibre: await count("mat_fibre"), wood: await count("mat_wood") };
  await V("teleport", CHEST.x + 0.9, CHEST.z + 1.3, "over"); await V("face", -Math.PI / 2 - 0.5); await V("step", 40);
  await until(async () => (await V("prompt")) === "Open your chest", "the chest can be opened", 100); await shot("2-chest");
  await V("interact"); await V("step", 10);
  await until(async () => (await count("mat_fibre")) === before.fibre + 2 && (await count("mat_wood")) === before.wood + 1, "the fibre and wood are in the bag", 100);
  await says("Home, then"); await shot("3-opened");
  // the solo realm writes itself to the device a few seconds after a change: give it that before leaving
  await page.waitForTimeout(20_000);
  await page.reload(); await h.enter("Newcomer"); await V("god", true); await V("teleport", CHEST.x + 1.3, CHEST.z, "over"); await V("face", -Math.PI / 2); await V("step", 40); await page.waitForTimeout(600);
  assert.notEqual(await V("prompt"), "Open your chest", "the chest stays open");
  assert.deepEqual([await count("mat_fibre"), await count("mat_wood")], [before.fibre + 2, before.wood + 1], "what came out of it is still carried");
  assert.notEqual((await card())?.title, "Your shelter", "once is enough"); note("ok: after reload"); await shot("4-reloaded");
  assert.deepEqual(h.errors, []);
  note("passed");
} catch (e) {
  note("FAIL", e.message.slice(0, 500), JSON.stringify(await card().catch(() => null)));
  await page.screenshot({ path: `${out}/${only}-fail.png` }).catch(() => {});
  process.exitCode = 1;
}
await h.browser.close();
