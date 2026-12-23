// The refining end of the mining loop, played in Single Player: build a Stone Furnace and a Home Forge, follow the
// objective, smelt bronze, see the furnace burn, make a Bronze Pick, reload and find it all still there.
// HEADLESS evidence: counts are counts, never frame rate. Needs a Vite dev server (material funding is a dev hook).
//   node scripts/homestead-smelt.mjs --url http://127.0.0.1:5173/ --out shots [--phone] [--first] [--measure-only]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";
import { snapPiece } from "../src/game/systems/homestead.ts";

const flag = (k) => process.argv.includes("--" + k);
const out = arg("out", "homestead-smelt-shots"), phone = flag("phone"), first = flag("first"), measure = flag("measure-only");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5173/"), width: phone ? 844 : 960, height: phone ? 390 : 540, touch: phone, dpr: Number(arg("dpr", 1)), seed: 31,
  query: "?bench=1&weather=zone&tier=low&seed=31", storage: { "veyrmarch.view": JSON.stringify({ first, bob: 0 }) },
});
const { browser, page, V, settle, enter, errors } = h;
page.setDefaultTimeout(60000);
const shot = (name) => page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
const t0 = Date.now();
const log = (...a) => console.log("SMELT", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const count = async (id) => Number((await V("state")).items.find((s) => s.startsWith(id + ":"))?.split(":")[1] ?? 0);
const until = (f, a) => page.waitForFunction(f, a, { timeout: 60000, polling: 250 });
const stand = async (x, z, hour, yaw = Math.PI, pitch = 0.3, dist = 5) => { await V("setHour", hour); await V("teleport", x, z, "over"); await V("face", yaw, pitch, Math.PI); if (!first) await V("camDistance", dist); await settle(10); };
const counts = async (what) => { const b = await V("benchFrame"); log("COUNTS", what, JSON.stringify(Object.fromEntries(Object.entries(b.passes ?? b).filter(([, v]) => v && typeof v === "object").map(([k, v]) => [k, [v.calls ?? v.draws, v.triangles ?? v.tris]])))); };
const objective = async () => { const o = await V("objective"); return `${o.text} | ${o.sub}`; };
const craft = async (name) => {
  await page.getByRole("button", { name: "Bag", exact: true }).evaluate((e) => e.click());
  await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((e) => e.click());
  const row = page.locator(".vm-craft").filter({ hasText: name }).first();
  await row.locator(".vm-craft-pick").evaluate((e) => e.click());
  return page.getByRole("button", { name: new RegExp("^Craft " + name) }).first();
};
try {
  await enter("Smelter");
  await V("god", true);
  await stand(12.9, -35, 13.5, Math.PI, 0.55, 10);
  await counts("empty plot");
  await V("homesteadTestFund", [["mat_stone", 30], ["mat_coal", 6], ["mat_copper", 14], ["mat_wood", 20], ["mat_tin", 3]]);
  // a phone aims by touch, which is the builder's own test; here its stations are simply stood in place
  if (phone) await V("homesteadReload", [["base_furnace", 13, -38], ["base_forge", 10, -38], ["base_sawmill", 16, -38], ["bench", 16, -35]].map(([kind, x, z]) => snapPiece(kind, x, z, 0)));
  else {
    await page.keyboard.press("KeyB");
    await page.getByRole("region", { name: "Homestead building" }).waitFor();
    const place = async (name, x, z, n) => {
      await tap(page, new RegExp("^" + name));
      for (let i = 0; i < 6; i++) {
        const p = await V("homesteadScreen", x, z);
        await page.mouse.move(p.x, p.y);
        await settle(2);
        if (await page.evaluate(() => document.querySelector(".vm-builder")?.getAttribute("data-valid") === "true")) break;
      }
      const status = await page.locator(".vm-build-status").innerText();
      log(name, status);
      if (!/ready/i.test(status)) { await shot("fail-place"); throw new Error(`${name} at ${x},${z}: ${status}`); }
      await tap(page, new RegExp("^Place " + name));
      await until((k) => document.querySelector(".vm-builder")?.getAttribute("data-piece-count") === String(k), n);
    };
    await place("Stone Furnace", 13, -38, 1);
    await place("Home Forge", 10, -38, 2);
    await place("Sawmill", 16, -38, 3);
    await place("Home Workbench", 16, -35, 4);
    await tap(page, "Exit build mode");
  }
  await stand(11.6, -34.4, 13.5, Math.PI, 0.3, 4);
  await counts("stations, cold");
  await shot("1-stations-day");
  if (measure) process.exitCode = 0;
  else {
    await V("homesteadTestFund", [["wpn_copper_pick", 1], ["mat_wood", 6]]);
    await stand(13, -36.4, 18.8, Math.PI, 0.28, 4.4);
    log("at the furnace:", await objective());
    assert.match(await objective(), /Smelt Bronze Bars/);
    await shot("2-objective-cold");
    for (let made = 2; made <= 4; made += 2) { // two smelts, the panel closed between them
      const button = await craft("Bronze Bar");
      if (made === 2) await shot("3-craft-panel");
      await button.evaluate((e) => e.click());
      await until((n) => window.__veyr.state().items.some((s) => s.startsWith("mat_bronze_bar:" + n)), made);
      await tap(page, "Close");
    }
    await settle(2);
    await shot("4-flare");
    await stand(14.6, -36.3, 18.8, Math.PI, 0.28, 4.2);
    await shot("5-furnace-lit-dusk");
    await counts("furnace lit");
    await stand(14.6, -36.3, 22.5, Math.PI, 0.28, 4.2);
    await shot("6-furnace-lit-night");
    log("bars in hand:", await objective());
    await stand(16, -36.6, 13);
    await (await craft("Oak Plank")).evaluate((e) => e.click());
    await until(() => window.__veyr.state().items.some((s) => s.startsWith("mat_plank:3")));
    await tap(page, "Close");
    log("planks in hand:", await objective());
    await (await craft("Bronze Pick")).evaluate((e) => e.click());
    await until(() => window.__veyr.state().items.some((s) => s.startsWith("wpn_home_bronze_pick")));
    await tap(page, "Close");
    await settle(4);
    await shot("7-bronze-pick");
    log("done:", await objective());
    const items = (await V("state")).items.filter((s) => /bronze/.test(s)).sort();
    await page.waitForTimeout(6000);
    await enter("Smelter");
    await until(() => window.__veyr.state().items.length > 0);
    assert.deepEqual((await V("state")).items.filter((s) => /bronze/.test(s)).sort(), items);
    await stand(13, -36.2, 13);
    await shot("8-after-reload");
    log("reload keeps", items.join(" "));
  }
  assert.deepEqual(errors, []);
  log("PASS");
} catch (e) {
  await shot("fail").catch(() => {});
  console.error(await page.locator("body").innerText({ timeout: 10000 }).then((t) => t.slice(0, 700)).catch(() => ""), errors);
  throw e;
} finally { await browser.close(); }
