// A new character's first steps, played in Single Player: meet Tanic, gather flint and wood, make the knife from the
// bag, show him. Every material is gathered at the marker the objective gives; nothing is handed over.
//   VITE_MP_TEST=1 npx vite build --outDir <dir>, serve it, then
//   node scripts/first-steps.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir>
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const screens = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] };
const only = arg("only", "desktop"), out = arg("out", ".");
const [width, height] = screens[only];
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", dpr: Number(arg("dpr", 1)), seed: 41, serviceWorkers: "block",
  query: "?bench=1&tier=low&seed=41&fixed=1&hold=1&batchSteps=1",
});
const { page } = h;
/** `step` only counts down in play: with a talk or the bag open, wait for the page instead. */
const V = async (fn, ...a) => (fn === "step" && (await h.V("state")).mode !== "play" ? page.waitForTimeout(80) : h.V(fn, ...a));
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(12); clearInterval(t); } }, 50); });
const shot = async (n) => {
  // a place's name has the tracker's slot on a phone for its first seconds
  for (let i = 0; i < 150 && await page.locator(".vm-place").count(); i++) { await V("step", 2); await page.waitForTimeout(100); }
  await V("renderMin", 1); await V("step", 6); await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${only}-${n}.png` }); await V("renderMin", 12); };
const tracker = () => page.evaluate(() => ({
  title: document.querySelector(".vm-tracker-head b")?.textContent ?? "",
  needs: [...document.querySelectorAll(".vm-track-needs em")].map((e) => e.textContent + (e.classList.contains("is-done") ? " done" : "")),
  step: document.querySelector(".vm-first-steps")?.getAttribute("aria-label") ?? null,
}));
/** Steps the game until the tracker's title matches. */
async function expect(re, step) {
  let t;
  for (let i = 0; i < 80; i++) { t = await tracker(); if (re.test(t.title)) break; await V("step", 6); await page.waitForTimeout(80); }
  assert.match(t.title, re);
  assert.equal(t.step, step ? `First steps: ${step} of 4` : null, t.title);
  console.log(only, JSON.stringify(t));
  return t;
}
/** Walks up to the marker, facing it from `off` metres. */
async function toMarker(off) {
  const { at } = await V("objective");
  assert.ok(at, "the objective has a marker");
  await V("teleport", at.x + off, at.z, "over");
  await V("face", -Math.PI / 2);
  await V("step", 8);
}
async function talk() {
  await toMarker(1.2);
  for (let i = 0; i < 30 && (await V("state")).mode !== "talk"; i++) { await V("interact"); await V("step", 6); await page.waitForTimeout(60); }
  assert.equal((await V("state")).mode, "talk");
  for (let i = 0; i < 60 && (await V("state")).mode === "talk"; i++) { await V("press", "talk"); await V("step", 4); await page.waitForTimeout(60); }
}
const count = async (id) => Number((await V("state")).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
async function gather(id, n) {
  for (let i = 0; i < 40 && (await count(id)) < n; i++) { await toMarker(0.9); await V("interact"); await V("step", 60); await page.waitForTimeout(250); }
  assert.ok((await count(id)) >= n, `${id}: gathered at the marker`);
}
let ok = false;
try {
  await h.enter("Newcomer");
  page.setDefaultTimeout(60000);
  await V("setHour", 11);
  await expect(/^Speak to Tanic$/, 1);
  await shot("1-wake");
  await talk();
  assert.deepEqual((await expect(/^Gather for a Stone Knife$/, 2)).needs, ["Flint 0/2", "Wood 0/1"]);
  await shot("2-gather");
  await gather("mat_flint", 2);
  assert.deepEqual((await expect(/^Gather for a Stone Knife$/, 2)).needs, ["Flint 2/2 done", "Wood 0/1"]);
  await shot("3-flint-done");
  if (arg("reload", "")) {
    await page.waitForTimeout(5000);
    await h.enter("Newcomer");
    assert.deepEqual((await expect(/^Gather for a Stone Knife$/, 2)).needs, ["Flint 2/2 done", "Wood 0/1"], "kept over a reload");
  }
  await gather("mat_wood", 1);
  await expect(/^Make a Stone Knife$/, 3);
  await shot("4-make");
  await V("press", "bag");
  await page.waitForSelector(".vm-panel.bag");
  await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => /^Craft/.test(b.textContent.trim()) && !b.classList.contains("vm-mbtn"))?.click());
  await page.waitForSelector('button[aria-label^="Craft Stone Knife"]:not([disabled])');
  await shot("5-craft");
  await page.evaluate(() => document.querySelector('button[aria-label^="Craft Stone Knife"]').click());
  for (let i = 0; i < 60 && !(await count("wpn_stone_knife")); i++) await page.waitForTimeout(100);
  await V("press", "bag");
  await expect(/^Show Tanic your knife$/, 4);
  assert.match(await page.locator(".vm-weapon").innerText(), /Stone Knife/, "the knife is in hand without opening the bag again");
  await shot("6-show");
  await talk();
  await expect(/^Speak to Sera$/, null);
  await shot("7-next");
  assert.deepEqual(h.errors, []);
  ok = true;
  console.log(only, "passed");
} catch (e) {
  console.log(only, "FAIL", e.message.slice(0, 600));
  await page.screenshot({ path: `${out}/${only}-fail.png` }).catch(() => {});
}
await h.browser.close();
process.exit(ok ? 0 : 1);
