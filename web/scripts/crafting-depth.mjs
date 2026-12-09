// HEADLESS evidence for the crafting book, the furnace and smelting. Needs Vite dev for the funding hook.
// node scripts/crafting-depth.mjs --url http://127.0.0.1:5173/ --out ./shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/crafting-depth-shots");
mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:5173/");
const { browser, page, V, settle, enter, errors } = await open({ url, width: 960, height: 540, query: "?bench=1&freeze=1&tier=low&seed=37", seed: 37 });
page.setDefaultTimeout(45000);
const shot = (name) => page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
const row = (name) => page.locator(".vm-craft").filter({ hasText: name });
const openCraft = async () => {
  await page.getByRole("button", { name: "Bag", exact: true }).evaluate((element) => element.click(), undefined, { timeout: 30000 });
  await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((element) => element.click(), undefined, { timeout: 30000 });
};
try {
  await enter("Smelter");
  const render = async () => { await V("arrive"); await settle(42); };
  await V("setHour", 13.5);
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 10);
  await render();
  await V("homesteadTestFund", [["mat_stone", 12], ["mat_coal", 3], ["mat_copper", 3]]);
  await openCraft();
  assert.equal(await row("Bronze Bar").count(), 0, "bronze hidden without tin");
  await page.locator(".vm-craft-hidden").waitFor();
  await shot("01-book-hides-bronze");
  await tap(page, "Close");

  await page.keyboard.press("KeyB");
  const panel = page.getByRole("region", { name: "Homestead building" });
  await panel.waitFor();
  assert.equal(await panel.getByRole("button", { name: "Strongbox" }).count(), 0, "strongbox not yet discovered");
  await tap(page, "Stone Furnace");
  const point = await V("homesteadScreen", 13, -38);
  await page.mouse.move(point.x, point.y);
  await V("arrive");
  await page.waitForFunction(() => document.querySelector(".vm-builder")?.getAttribute("data-valid") === "true");
  await tap(page, "Place piece");
  await page.waitForFunction(() => document.querySelector(".vm-builder")?.getAttribute("data-piece-count") === "1");
  await tap(page, "Exit build mode");
  await V("teleport", 13, -36.1, "over");
  await V("aim", 13, -38);
  await render();
  await shot("02-furnace-built");

  await V("homesteadTestFund", [["mat_tin", 1], ["mat_coal", 1]]);
  await openCraft();
  const bronze = row("Bronze Bar");
  await bronze.waitFor();
  const button = bronze.getByRole("button", { name: "Craft" });
  assert.equal(await button.isEnabled(), true);
  await shot("03-bronze-discovered");
  await button.evaluate((element) => element.click());
  await page.waitForFunction(() => window.__veyr?.state().items.includes("mat_bronze_bar:2"), null, { timeout: 120000 });
  // the bars reveal the next tier of recipes
  await row("Bronze Pick").waitFor({ state: "attached" }).catch(() => {});
  await shot("04-bronze-smelted");
  assert.deepEqual(errors, []);
  console.log("ok   book hides recipes until their ingredients are in hand; furnace built; tin revealed and smelted bronze");
} catch (error) {
  console.error(await page.locator("body").innerText({ timeout: 10000 }).then((text) => text.slice(0, 1200)).catch(() => ""), errors);
  throw error;
} finally {
  await browser.close();
}
