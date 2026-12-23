// HEADLESS evidence; use Vite dev for the material funding hook.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/homestead-forge-shots");
mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:5173/");
const { browser, page, V, settle, enter, errors } = await open({ url, width: 960, height: 540, query: "?bench=1&freeze=1&tier=low&seed=31", seed: 31 });
page.setDefaultTimeout(45000);
const shot = (name) => page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
const blade = page.locator(".vm-craft").filter({ hasText: "Hearthforged Blade" });
const openCraft = async () => {
  await page.getByRole("button", { name: "Bag", exact: true }).evaluate((element) => element.click(), undefined, { timeout: 30000 });
  await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((element) => element.click(), undefined, { timeout: 30000 });
  await blade.scrollIntoViewIfNeeded({ timeout: 30000 });
};
try {
  console.log("HEADLESS: entering solo");
  await enter("Forge Check");
  console.log("HEADLESS: arrived in solo; preparing homestead");
  const render = async () => { await V("arrive"); await settle(42); };
  await V("setHour", 13.5);
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 10);
  await render();
  await V("homesteadTestFund", [["mat_wood", 6], ["mat_stone", 8], ["mat_copper", 7], ["mat_iron", 1], ["mat_coal", 3]]);
  await openCraft();
  assert.equal(await blade.getByRole("button", { name: "Craft" }).isDisabled(), true);
  assert.match(await blade.innerText(), /Requires Home Forge · Tier 1/);
  await shot("01-forge-required");
  console.log("HEADLESS: confirmed forge lock");
  await tap(page, "Close");

  await page.keyboard.press("KeyB");
  const panel = page.getByRole("region", { name: "Homestead building" });
  await panel.waitFor();
  const place = async (name, x, z, count) => {
    await tap(page, new RegExp(`^${name}: `));
    const point = await V("homesteadScreen", x, z);
    await page.mouse.move(point.x, point.y);
    await V("arrive");
    await page.waitForFunction(() => document.querySelector(".vm-builder")?.getAttribute("data-valid") === "true");
    await tap(page, `Place ${name}`);
    await page.waitForFunction((n) => document.querySelector(".vm-builder")?.getAttribute("data-piece-count") === String(n), count);
  };
  await place("Home Forge", 13, -38, 1);
  await place("Chest", 11, -38, 2);
  await tap(page, "Exit build mode");
  await V("teleport", 11, -36.1, "over");
  await V("aim", 11, -38);
  await render();
  await page.keyboard.press("KeyE");
  const storage = page.getByRole("dialog", { name: "Storage chest" });
  await storage.waitFor();
  // pick the copper in the backpack, then store one at a time, waiting for each to land
  await tap(page, /^Copper( ×\d+)? in your backpack$/);
  for (let n = 1; n <= 4; n++) {
    await tap(page, /^Store 1 /);
    await storage.getByRole("button", { name: n === 1 ? "Copper in the chest" : `Copper ×${n} in the chest` }).waitFor();
  }
  await tap(page, "Close Storage chest");
  await V("teleport", 13, -36.1, "over");
  await V("aim", 13, -38);
  await render();
  assert.equal(await V("soloPlace"), true);
  console.log("HEADLESS: forge and chest placed; copper stocked");
  await openCraft();
  const button = blade.getByRole("button", { name: "Craft" });
  assert.equal(await button.isEnabled(), true);
  await shot("02-forge-craft-ready");
  await button.evaluate((element) => element.click());
  await page.waitForFunction(() => window.__veyr?.state().items.includes("wpn_home_forged_blade:1"), null, { timeout: 120000 });
  assert.equal((await V("state")).items.some((s) => s.startsWith("mat_copper:")), false);
  await tap(page, "Close");
  await page.locator(".vm-weapon").getByText("Hearthforged Blade", { exact: true }).waitFor({ timeout: 30000 });
  await shot("03-hearthforged-blade-crafted");
  assert.deepEqual(errors, []);
  console.log("HEADLESS SwiftShader: forge required → forge built → chest ingredients enabled craft → Hearthforged Blade crafted");
} catch (error) {
  console.error(await page.locator("body").innerText({ timeout: 10000 }).then((text) => text.slice(0, 900)).catch(() => ""), errors);
  throw error;
} finally {
  await browser.close();
}
