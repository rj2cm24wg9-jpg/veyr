// The Hearthfen noticeboard in the real game: walk up, read it, answer Tanic's notice, and see the board move on.
//   VITE_MP_TEST=1 npx vite build --outDir <dir>, serve it, then
//   node scripts/noticeboard.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir> [--before 1]
// --before: the same views from a build without the board, for comparison.
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const screens = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] };
const only = arg("only", "desktop"), out = arg("out", "."), before = !!arg("before", "");
const [width, height] = screens[only];
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", dpr: Number(arg("dpr", 1)), seed: 41, serviceWorkers: "block",
  query: `?bench=1&tier=${arg("tier", "low")}&seed=41&fixed=1&hold=1&batchSteps=1`,
});
const { page } = h;
/** `step` only counts down in play: with the board or a talk open, or if a step stalls, wait for the page instead. */
const V = async (fn, ...a) => {
  if (fn !== "step") return h.V(fn, ...a);
  if ((await h.V("state")).mode !== "play") return page.waitForTimeout(80);
  const r = await Promise.race([h.V("step", ...a).then(() => "ok"), new Promise((res) => setTimeout(res, 8000, "stalled"))]);
  if (r !== "ok") console.log(only, "step stalled in mode", (await h.V("state")).mode);
};
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(12); clearInterval(t); } }, 50); });
const shot = async (n) => { await V("renderMin", 1); await V("step", 6); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${only}-${before ? "before" : "after"}-${n}.png` }); };
const BOARD = { x: -2.1, z: -15.3 }, FRONT = { x: Math.sin(Math.PI - 0.5), z: Math.cos(Math.PI - 0.5) };
const prompt = page.locator(".vm-nb-cluster button");
/** Stand `d` metres in front of the board, facing it, with a frame drawn every step so that it is seen. */
async function stand(d) {
  await V("teleport", BOARD.x + FRONT.x * d, BOARD.z + FRONT.z * d, "over");
  await V("face", Math.atan2(-FRONT.x, -FRONT.z));
  await V("step", 20); await V("renderMin", 1); await V("step", 3);
}
async function readBoard(key) {
  await stand(1.9);
  for (let i = 0; i < 40 && !(await prompt.count()); i++) { await V("step", 3); await page.waitForTimeout(100); }
  assert.equal(await prompt.count(), 1, "the board offers itself");
  await page.screenshot({ path: `${out}/${only}-after-2b-prompt.png` });
  if (key) await page.keyboard.press("KeyE"); else await prompt.click({ force: true }); // it bobs, so it is never "stable"
  await page.waitForSelector(".vm-nb");
  await V("renderMin", 12);
}
const notices = () => page.evaluate(() => [...document.querySelectorAll(".vm-nb-note")].map((n) => ({
  title: n.querySelector(".vm-nb-top b").textContent, stamp: n.querySelector(".vm-nb-stamp").textContent,
  now: n.querySelector(".vm-nb-steps > .is-now > span")?.firstChild.textContent ?? null, needs: [...n.querySelectorAll(".vm-nb-needs span")].map((s) => s.textContent),
})));
const close = async () => { await page.locator(".vm-nb [aria-label=Close]").click(); await page.waitForSelector(".vm-nb", { state: "detached" }); };
let ok = false;
try {
  await h.enter("Newcomer");
  page.setDefaultTimeout(30000);
  await V("setHour", 11);
  await V("step", 30);
  await shot("1-wake");
  const cost = await h.V("perf").catch(() => null);
  await stand(3.4);
  await shot("2-walk-up");
  console.log(only, before ? "before" : "after", "wake", JSON.stringify(cost?.calls ?? cost).slice(0, 200), "board", JSON.stringify((await h.V("perf").catch(() => null))).slice(0, 300));
  if (!before) {
    await readBoard(only === "desktop");
    let n = await notices();
    assert.deepEqual(n.map((x) => x.stamp), ["Start here", "Later", "Later", "Later", "Open"]);
    assert.equal(n[0].now, "Speak to Tanic");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${only}-after-3-board.png` });
    // nothing is cut off, and every control is big enough for a thumb
    const bad = await page.evaluate(() => {
      const p = document.querySelector(".vm-nb").getBoundingClientRect(), r = [];
      if (p.left < 0 || p.right > innerWidth || p.top < 0 || p.bottom > innerHeight) r.push("panel off screen");
      for (const e of document.querySelectorAll(".vm-nb *")) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 2 && getComputedStyle(e).display !== "inline" && !e.matches(".vm-mbtn")) r.push("clipped " + e.className);
      for (const e of document.querySelectorAll(".vm-nb button")) { const b = e.getBoundingClientRect(); if (b.height < 40 || b.width < 40) r.push(`small ${e.textContent} ${b.width}x${b.height}`); }
      return r;
    });
    assert.deepEqual(bad, []);
    await close();
    // Tanic's notice, answered: talk to him, come back, and the board names what to gather
    const { at } = await V("objective");
    await V("teleport", at.x + 1.2, at.z, "over"); await V("face", -Math.PI / 2); await V("step", 8);
    for (let i = 0; i < 30 && (await V("state")).mode !== "talk"; i++) { await V("interact"); await V("step", 6); await page.waitForTimeout(60); }
    for (let i = 0; i < 60 && (await V("state")).mode === "talk"; i++) { await V("press", "talk"); await V("step", 4); await page.waitForTimeout(60); }
    await readBoard(false);
    n = await notices();
    assert.equal(n[0].now, "Make an edge");
    assert.deepEqual(n[0].needs, ["Flint 0/2", "Wood 0/1"]);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${only}-after-4-gather.png` });
    // the Journal is one press away, and opening the Journal itself still opens the Journal
    await page.locator(".vm-nb-journal").click();
    await page.waitForSelector('[aria-label="Journal"][role=dialog]');
    await V("press", "close"); await V("step", 4);
    await page.locator('button[aria-label="Journal"]').first().click();
    await page.waitForSelector('[aria-label="Journal"][role=dialog]');
    assert.equal(await page.locator(".vm-nb").count(), 0);
    await V("press", "close"); await V("step", 4);
    // walk away: the button goes
    await V("teleport", 1.5, -22, "over"); await V("face", Math.PI); await V("step", 10); await page.waitForTimeout(2000);
    assert.equal(await prompt.count(), 0, "the button leaves with the board");
  }
  assert.deepEqual(h.errors, []);
  ok = true;
  console.log(only, "passed");
} catch (e) {
  console.log(only, "FAIL", e.message.slice(0, 600));
  await page.screenshot({ path: `${out}/${only}-fail.png` }).catch(() => {});
}
await h.browser.close();
process.exit(ok ? 0 : 1);
