// A new character's first loop in the real game: wake, read the board, speak to Tanic, gather, make the knife, go back, done.
// Every material is gathered where the gold marker stands; nothing is handed over.
//   VITE_MP_TEST=1 npx vite build --outDir <dir>, serve it, then
//   node scripts/first-loop.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir> [--before 1]
// --before: the same moments in a build without the loop, for comparison.
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const screens = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] };
const only = arg("only", "desktop"), out = arg("out", "."), before = !!arg("before", "");
const [width, height] = screens[only];
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", dpr: Number(arg("dpr", 1)), seed: 41, serviceWorkers: "block",
  query: "?bench=1&tier=low&seed=41&fixed=1&hold=1&batchSteps=1",
});
const { page } = h, t0 = Date.now();
const note = (...a) => console.log(only, `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
/** `step` only counts down in play: with a panel or a talk open, or if a step stalls, wait for the page instead. */
const V = async (fn, ...a) => {
  if (fn !== "step") return h.V(fn, ...a);
  if ((await h.V("state")).mode !== "play") return page.waitForTimeout(80);
  await Promise.race([h.V("step", ...a), new Promise((r) => setTimeout(r, 8000))]);
};
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(12); clearInterval(t); } }, 50); });
const shot = async (n) => {
  // a place's name has the tracker's slot on a phone for its first seconds
  for (let i = 0; i < 80 && await page.locator(".vm-place").count(); i++) { await V("step", 2); await page.waitForTimeout(100); }
  await V("renderMin", 1); await V("step", 5); await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${only}-${before ? "before" : "loop"}-${n}.png` });
  const p = await h.V("perf"); note(n, `calls ${p.calls} tris ${p.tris}`);
  await V("renderMin", 12);
};
const card = () => page.evaluate(() => {
  const c = document.querySelector(".vm-loop");
  return c && { title: c.querySelector("b").textContent, step: c.querySelectorAll(".vm-loop-pips .is-past").length + (c.classList.contains("is-done") ? 0 : 1), needs: [...c.querySelectorAll("em")].map((e) => e.textContent) };
});
async function expect(title, step, needs = []) {
  if (before) { await V("step", 8); return; }
  let c;
  for (let i = 0; i < 60; i++) { c = await card(); if (c?.title === title && c.needs.join() === needs.join()) break; await V("step", 4); await page.waitForTimeout(80); }
  assert.deepEqual(c, { title, step, needs });
  // on screen, and clear of the thumb stick and the minimap
  const overlaps = () => page.evaluate(() => {
    const b = (s) => document.querySelector(s)?.getBoundingClientRect(), c = b(".vm-loop"), bad = [];
    if (c.left < 0 || c.right > innerWidth || c.top < 0 || c.bottom > innerHeight) bad.push("off screen");
    for (const s of [".vm-stick", ".vm-minimap-button", ".vm-eye", ".vm-topright"]) { const o = b(s); if (o && c.left < o.right && o.left < c.right && c.top < o.bottom && o.top < c.bottom) bad.push("over " + s); }
    return bad;
  });
  // a new bar in the vitals pushes the card down as it arrives: judge where it comes to rest
  let bad = await overlaps();
  for (let i = 0; i < 20 && bad.length; i++) { await V("step", 4); await page.waitForTimeout(100); bad = await overlaps(); }
  assert.deepEqual(bad, [], title);
  note("ok:", title, needs.join(", "));
}
const BOARD = { x: -2.1, z: -15.3 }, FRONT = { x: Math.sin(Math.PI - 0.5), z: Math.cos(Math.PI - 0.5) };
async function readBoard() {
  await V("teleport", BOARD.x + FRONT.x * 1.9, BOARD.z + FRONT.z * 1.9, "over"); await V("face", Math.atan2(-FRONT.x, -FRONT.z));
  await V("step", 12); await V("renderMin", 1); await V("step", 3);
  const b = page.locator(".vm-nb-cluster button");
  for (let i = 0; i < 40 && !(await b.count()); i++) { await V("step", 3); await page.waitForTimeout(100); }
  await b.click({ force: true }); // it bobs, so it is never "stable"
  await page.waitForSelector(".vm-nb"); await V("renderMin", 12); await page.waitForTimeout(350);
}
const closeBoard = async () => { await page.locator(".vm-nb [aria-label=Close]").click(); await page.waitForSelector(".vm-nb", { state: "detached" }); };
async function talkToTanic() {
  for (let i = 0; i < 30 && (await V("state")).mode !== "talk"; i++) {
    if (i % 6 === 0) { const n = await V("npc", "tanic"); await V("teleport", n.x + 1.2, n.z, "over"); await V("face", -Math.PI / 2); }
    await V("step", 5); await V("interact"); await page.waitForTimeout(60);
  }
  assert.equal((await V("state")).mode, "talk");
  for (let i = 0; i < 60 && (await V("state")).mode === "talk"; i++) { await V("press", "talk"); await V("step", 4); await page.waitForTimeout(60); }
}
const count = async (id) => Number((await V("state")).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
/** To the nearest spot that still has something, `d` metres short of it, facing it. */
async function toSpot(kind, d) {
  const p = await V("state"), left = (await V("nodes", kind)).filter((n) => n.left > 0 && !n.id.startsWith("oak"));
  const n = left.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  await V("teleport", n.x + d, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 10);
}
async function gather(kind, id, n) {
  for (let i = 0; i < 25 && (await count(id)) < n; i++) { await toSpot(kind, 1); await V("interact"); await V("step", 60); await page.waitForTimeout(200); }
  assert.ok((await count(id)) >= n, `${id} gathered`);
}
let ok = false;
try {
  await h.enter("Newcomer");
  page.setDefaultTimeout(30000);
  await V("setHour", 11); await V("step", 20);
  await expect("Read the noticeboard", 1); await shot("1-wake");
  if (!before) {
    await readBoard();
    assert.equal(await page.locator(".vm-nb-won").count(), 0);
    await page.screenshot({ path: `${out}/${only}-loop-2-board.png` });
    await closeBoard();
    await expect("Speak to Tanic", 2);
  }
  await talkToTanic();
  await expect("Gather flint", 3, ["Flint 0/2", "Wood 0/1"]);
  await toSpot("flint", 6); await shot("3-gather-flint");
  await gather("flint", "mat_flint", 1);
  if ((await count("mat_flint")) === 1) await expect("Gather flint", 3, ["Flint 1/2", "Wood 0/1"]);
  await gather("flint", "mat_flint", 2);
  await expect("Gather wood", 3, ["Flint 2/2", "Wood 0/1"]);
  await toSpot("wood", 6); await shot("4-gather-wood");
  await gather("wood", "mat_wood", 1);
  await expect("Make a Stone Knife", 4, ["Flint 2/2", "Wood 1/1"]);
  await V("press", "bag"); await page.waitForSelector(".vm-panel.bag");
  await page.evaluate(() => [...document.querySelectorAll(".vm-panel.bag button")].find((b) => /^Craft/.test(b.textContent.trim()) && !b.classList.contains("vm-mbtn"))?.click());
  await page.waitForSelector('button[aria-label^="Craft Stone Knife"]:not([disabled])');
  await page.evaluate(() => document.querySelector('button[aria-label^="Craft Stone Knife"]').click());
  for (let i = 0; i < 60 && !(await count("wpn_stone_knife")); i++) await page.waitForTimeout(100);
  await V("press", "bag");
  await expect("Return to Tanic", 5);
  { const n = await V("npc", "tanic"); await V("teleport", n.x + 3.2, n.z, "over"); await V("face", -Math.PI / 2); await V("step", 10); }
  await shot("5-return");
  await talkToTanic();
  for (let i = 0; i < 40 && await page.locator(".vm-banner").count(); i++) { await V("step", 10); await page.waitForTimeout(200); }
  await expect("First notice done", 5);
  await V("teleport", 1.5, -22, "over"); await V("face", 0); await V("step", 10); await shot("6-done");
  if (!before) {
    await readBoard();
    assert.match(await page.locator(".vm-nb-won").innerText(), /Next: Wolves at Dusk, for Sera/);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".vm-nb-stamp")].slice(0, 2).map((e) => e.textContent)), ["Done", "Start here"]);
    await page.screenshot({ path: `${out}/${only}-loop-7-board-done.png` });
    await closeBoard();
    for (let i = 0; i < 20 && await card(); i++) { await V("step", 4); await page.waitForTimeout(80); }
    assert.equal(await card(), null, "the ordinary tracker is back");
    assert.match(await page.locator(".vm-tracker b").innerText(), /Sera/i);
  }
  assert.deepEqual(h.errors, []);
  ok = true; note("passed");
} catch (e) {
  note("FAIL", e.message.slice(0, 700), JSON.stringify(await card().catch(() => null)));
  await page.screenshot({ path: `${out}/${only}-${before ? "before" : "loop"}-fail.png` }).catch(() => {});
}
await h.browser.close();
process.exit(ok ? 0 : 1);
