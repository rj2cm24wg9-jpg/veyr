import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const mobile = process.argv.includes("--mobile");
const baseline = process.argv.includes("--baseline");
const out = arg("out", "./shots");
mkdirSync(out, { recursive: true });
const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname), "run against a local test build");
url.search = "bench=1&tier=medium&fixed=1&hold=1";
const h = await open({
  url: url.href, seed: 17,
  width: mobile ? 844 : 1280, height: mobile ? 390 : 720, touch: mobile, quality: "medium",
});
const { V, page, ctx } = h;
page.setDefaultTimeout(60_000);
await ctx.addInitScript(() => {
  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.id = "test-buffer";
    style.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important;transform-origin:0 0;transform:scale(8)}";
    document.head.append(style);
  });
  const throttle = () => window.__veyr ? window.__veyr.renderMin(1_000_000) : setTimeout(throttle, 30);
  throttle();
});
const boss = () => V("bossState", "cookie");
const state = () => V("state");
async function frame(n = 12) {
  await page.evaluate(async (count) => {
    const game = window.__veyr;
    if (game.state().mode !== "play") return;
    let stepped = false;
    void game.step(count).then(() => { stepped = true; });
    while (!stepped && game.state().mode === "play") await new Promise(requestAnimationFrame);
  }, n);
}
async function advance(description, predicate) {
  for (let i = 0; i < 120; i++) {
    if (await predicate(await boss())) return;
    await frame();
  }
  assert.fail(`never reached ${description}: ${JSON.stringify(await boss())}`);
}
const waitBoss = (st) => advance(st, (b) => b?.st === st);
async function shot(id) {
  const buffer = (disabled) => page.evaluate((disabled) => {
    document.getElementById("test-buffer").disabled = disabled;
    window.dispatchEvent(new Event("resize"));
  }, disabled);
  await buffer(true);
  await V("renderMin", 1);
  if ((await state()).mode === "play") await frame(2);
  else await h.settle(2);
  await V("renderMin", 1_000_000);
  await page.screenshot({ path: join(out, `${mobile ? "mobile" : "desktop"}-${id}.png`), scale: "css" });
  await buffer(false);
}

async function damageTo(fraction) {
  for (let i = 0; i < 140; i++) {
    const b = await boss();
    if (b.hp <= b.max * fraction) return b;
    if (["intro", "phase", "climb"].includes(b.st)) {
      await advance("end of transition", (b) => !["intro", "phase", "climb"].includes(b?.st));
      continue;
    }
    await V("strike", "cookie", 20);
    await frame(20);
    await new Promise((resolve) => setTimeout(resolve, 260)); // the local RPC enforces a wall-clock hit cooldown
  }
  assert.fail(`boss HP did not reach ${fraction}: ${JSON.stringify(await boss())}`);
}

try {
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await tap(page, /^Single Player/);
  await tap(page, "New Character");
  await page.getByPlaceholder("Name your character").fill("Cookie Pilot");
  await tap(page, "Create");
  await tap(page, "Play");
  await tap(page, "New World");
  await tap(page, "Create");
  await page.waitForFunction(() => window.__veyr?.state().mode === "play");
  await V("god", true);
  await V("loadZone", "castle");
  await V("teleport", 1200, 96, "castle");
  await V("face", 0);
  await V("soloPlace");
  await waitBoss("call");
  await frame(48);
  await shot("opening-call");
  await V("teleport", 1200, 99, "castle");
  await waitBoss("pecktell");
  await shot("peck-warning");
  await damageTo(0.63);
  await advance("second phase", (b) => b?.phase === 2);
  await shot("coat-opens");
  await damageTo(0.3);
  await waitBoss("perch");
  assert.equal((await boss()).phase, 3);
  await frame(44);
  await shot("music-box");
  await damageTo(0.13);
  await waitBoss("perch");
  await shot("finale");
  await damageTo(0);
  await advance("unique reward", async () => {
    const s = await state();
    return s.items.includes("wpn_cookie_blade:1") && s.flags.cookie;
  });
  await page.waitForFunction(() => window.__veyr.state().mode === "reward");
  await shot("victory");
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${baseline ? "baseline" : "branch"} ${mobile ? "mobile" : "desktop"}: Cookie three phases, win, and unique blade`);
} finally {
  await h.browser.close();
}
