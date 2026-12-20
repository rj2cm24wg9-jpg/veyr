import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX, tap } from "./lib/harness.mjs";

const mobile = process.argv.includes("--mobile");
const baseline = process.argv.includes("--baseline");
const device = mobile ? "mobile" : "desktop";
const out = arg("out", "./shots");
mkdirSync(out, { recursive: true });
const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
url.search = "bench=1&tier=low&fixed=1&hold=1";
const h = await open({
  url: url.href, seed: 17,
  width: mobile ? 844 : 1280, height: mobile ? 390 : 720, touch: mobile, quality: "low",
});
const { V, page, ctx } = h;
page.setDefaultTimeout(60_000);
await ctx.addInitScript(() => {
  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.id = "test-buffer";
    style.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important;transform-origin:0 0;transform:scale(8)}";
    document.head.append(style);
    const overlay = document.createElement("style");
    overlay.textContent = ".vm-tip,.vm-banner{visibility:hidden!important}";
    document.head.append(overlay);
  });
  const throttle = () => window.__veyr ? window.__veyr.renderMin(1_000_000) : setTimeout(throttle, 30);
  throttle();
});

const boss = () => V("bossState", "stevie");
const state = () => V("state");
async function frame(n = 10) {
  await page.evaluate(async (count) => {
    const game = window.__veyr;
    if (game.state().mode !== "play") return;
    let stepped = false;
    void game.step(count).then(() => { stepped = true; });
    while (!stepped && game.state().mode === "play") await new Promise(requestAnimationFrame);
  }, n);
}
async function advance(description, predicate) {
  for (let i = 0; i < 180; i++) {
    const b = await boss();
    if (await predicate(b)) return b;
    await frame();
  }
  assert.fail(`never reached ${description}: ${JSON.stringify(await boss())}`);
}
const waitBoss = (st) => advance(st, (b) => b?.st === st);
async function camera(x, z, targetX, targetZ, pitch = 0.38, distance = 6) {
  await V("teleport", x, z, "burger");
  await V("face", Math.atan2(targetX - x, targetZ - z), pitch);
  await V("camDistance", distance);
  await V("soloPlace");
}
async function shot(id) {
  const buffer = (disabled) => page.evaluate((disabled) => {
    document.getElementById("test-buffer").disabled = disabled;
    window.dispatchEvent(new Event("resize"));
  }, disabled);
  await buffer(true);
  await V("renderMin", 1);
  if ((await state()).mode === "play") await frame(3);
  else await h.settle(2);
  await V("renderMin", 1_000_000);
  await page.screenshot({ path: join(out, `${device}-${id}.png`), scale: "css" });
  await buffer(false);
}
async function damageTo(fraction, stopAt) {
  for (let i = 0; i < 190; i++) {
    const b = await boss();
    if (b.hp <= b.max * fraction || b.st === stopAt) return b;
    await V("strike", "stevie", 20);
    await frame(16);
    await new Promise((resolve) => setTimeout(resolve, 260)); // vm_boss_hit's wall-clock cooldown
  }
  assert.fail(`Stevie HP did not reach ${fraction}: ${JSON.stringify(await boss())}`);
}

try {
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await tap(page, /^Single Player/);
  await tap(page, "New Character");
  await page.getByPlaceholder("Name your character").fill("March Pilot");
  await tap(page, "Create");
  await tap(page, "Play");
  await tap(page, "New World");
  await tap(page, "Create");
  await page.waitForFunction(() => window.__veyr?.state().mode === "play");
  await V("god", true);
  await V("soloXp", 25);
  await V("give", "wpn_steel_greatsword", 1);
  await V("press", "bag");
  await frame(1);
  await tap(page, "Steel Greatsword");
  await tap(page, "Equip");
  await V("press", "bag");
  await V("loadZone", "burger");
  await V("setHour", 13);
  await V("setWeather", "clear");
  await camera(OX.burger + 1.5, 70, OX.burger, 74.5);
  await advance("intro camera settled", async () => (await V("lights")).intro <= 0 && (await boss()).st !== "intro");
  await waitBoss("tell");
  await shot("flipper-warning");
  await damageTo(0.59, "helm");
  await waitBoss("helm");
  await camera(OX.burger + 0.5, 69, OX.burger - 1.5, 75, 0.45, 8);
  await advance("Apron off", (b) => b.phase === 2 && b.st !== "helm");
  const floater = (label) => page.locator(".vm-float").filter({ hasText: label }).count();
  if (!baseline) await advance("kitchen crew", () => floater("Kitchen crew!"));
  await shot("apron-off");
  if (!baseline) {
    await advance("griddle sweep", () => floater("Griddle sweep!"));
    await frame(8);
    await shot("sweep-warning");
  }
  await damageTo(0.245, "rite");
  await waitBoss("rite");
  await advance("rite marker", async () => (await V("hazards")).some((h) => h.r === 2.2));
  const [rite] = (await V("hazards")).filter((h) => h.r === 2.2);
  await camera(rite.x + 3.2, rite.z - 2.1, rite.x - 0.8, rite.z + 1.2, 0.48, 7);
  await shot("rite-hazard");
  await advance("end of rite", (b) => b.st !== "rite");
  if (!baseline) {
    const close = await boss();
    await camera(close.x + 1.7, close.z - 3.1, close.x, close.z, 0.44, 8);
    await advance("overlapping heat and sweep", async () => (await V("hazards")).some((h) => h.r === 2.8) &&
      await floater("Griddle sweep!"));
    await frame(8);
    await shot("overlap");
  }
  const low = await damageTo(0.175);
  assert.equal(low.phase, 3);
  if (!baseline) {
    await advance("Full heat HUD", async () => (await page.locator(".vm-boss-phase").textContent()) === "Full heat");
  }
  await camera(low.x + 2.1, low.z - 3, low.x, low.z, 0.34, 6);
  await shot("finale");
  await damageTo(0);
  await advance("Flipper and draughts", async () => {
    const s = await state();
    return s.items.includes("wpn_stevie_flipper:1") && s.items.includes("cons_greater_draught:2");
  });
  await page.waitForFunction(() => window.__veyr.state().mode === "reward");
  await shot("victory");
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${baseline ? "baseline" : "branch"} ${device}: Stevie three phases, victory, one Flipper and two Greater Draughts`);
} finally {
  await h.browser.close();
}
