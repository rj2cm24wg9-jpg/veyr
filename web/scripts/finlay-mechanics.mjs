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

const boss = () => V("bossState", "finlay");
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
async function camera(x, z, targetX, targetZ, pitch = 0.43, distance = 7) {
  await V("teleport", x, z, "keep");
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
    await V("strike", "finlay", 20);
    await frame(16);
    await new Promise((resolve) => setTimeout(resolve, 260)); // vm_boss_hit's wall-clock cooldown
  }
  assert.fail(`Finlay HP did not reach ${fraction}: ${JSON.stringify(await boss())}`);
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
  await V("loadZone", "keep");
  await V("setHour", 13);
  await V("setWeather", "clear");
  await camera(OX.keep + 1.5, 123, OX.keep, 126.5);
  await advance("intro camera settled", async () => (await V("lights")).intro <= 0 && (await boss()).st !== "intro");
  await waitBoss("tell");
  await shot("sword-warning");
  await damageTo(0.59, "helm");
  await waitBoss("helm");
  await advance("end of helm transition", (b) => b.phase === 2 && b.st !== "helm");
  await camera(OX.keep - 1, 120, OX.keep - 3.4, 128, 0.41, 11);
  await frame(24);
  await shot("helm-off-guards");
  await advance("leap or lunge warning", async (b) => {
    if (["leaptell", "lungetell"].includes(b.st)) return true;
    if (b.st === "stalk" && Math.hypot(b.x - (await state()).x, b.z - (await state()).z) < 4.8)
      await camera(b.x, b.z > 124 ? b.z - 8 : b.z + 8, b.x, b.z);
    return false;
  });
  await shot("gap-closer-warning");
  await damageTo(0.245, "rite");
  await waitBoss("rite");
  await camera(OX.keep + 3.5, 120, OX.keep, 125, 0.49, 8);
  await advance("rite marker", async () => (await V("hazards")).length === 1);
  const [hazard] = await V("hazards");
  assert.equal(hazard.r, baseline ? 2.2 : 2.6);
  assert.ok(hazard.left > (baseline ? 4.5 : 2.7));
  await camera(hazard.x + 3.1, hazard.z - 1.1, hazard.x - 1.7, hazard.z + 4, 0.55, 8.5);
  await shot("rite-hazard");
  const low = await damageTo(0.14);
  assert.equal(low.phase, 3);
  if (!baseline) {
    await advance("Last stand HUD", async () => (await page.locator(".vm-boss-phase").textContent()) === "Last stand");
  }
  await camera(low.x + 3, low.z - 4.5, low.x, low.z, 0.25, 5);
  await shot("finale");
  await damageTo(0);
  await advance("longsword and Black Knight set", async () => {
    const s = await state();
    return ["wpn_finlay_longsword", ...["head", "chest", "hands", "legs", "feet"].map((slot) => "arm_bk_" + slot)]
      .every((id) => s.items.includes(id + ":1"));
  });
  await page.waitForFunction(() => window.__veyr.state().mode === "reward");
  await shot("victory");
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${baseline ? "baseline" : "branch"} ${device}: Finlay three phases, rite radius ${hazard.r}, victory, longsword and all five armor pieces`);
} finally {
  await h.browser.close();
}
