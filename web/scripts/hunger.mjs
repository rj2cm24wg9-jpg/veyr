// SURVIVAL-01 browser check (HEADLESS SwiftShader): hunger drains, raw food is eaten from the bag, a campfire
// is built and cooks a meal, the meal is eaten, and the HUD meter follows. Needs the Vite dev server (test hooks).
//   npm run dev &   node scripts/hunger.mjs --url http://127.0.0.1:5173/ --out hunger-shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/hunger-shots");
mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:5173/");
const { browser, page, V, settle, enter, errors } = await open({ url, width: 1280, height: 720, query: "?bench=1&tier=low&seed=41", seed: 41 });
page.setDefaultTimeout(60000);
const shot = (name) => page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
const count = async (id) => (await V("state")).items.filter((s) => s.startsWith(id + ":")).reduce((n, s) => n + Number(s.split(":")[1]), 0);
const meter = () => page.locator(".vm-vitals .vm-vbar.food");
const openBag = async (tab) => {
  await page.getByRole("button", { name: "Bag", exact: true }).evaluate((e) => e.click());
  await page.locator(".vm-tabs").getByRole("button", { name: tab === "craft" ? /^Craft/ : /^Backpack$/ }).first().evaluate((e) => e.click());
};
try {
  await enter("Hunger Check");
  await V("setHour", 13.5);
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 10);
  await V("arrive");
  await settle(30);

  // 1. the meter is on the HUD and drains while you play
  await meter().waitFor();
  const start = await V("hungerTest");
  assert.ok(start.hunger > 0 && start.hunger <= 100, "starts in range");
  await page.waitForTimeout(8000);
  const later = await V("hungerTest");
  assert.ok(later.hunger < start.hunger, `drains: ${start.hunger} -> ${later.hunger}`);
  console.log(`HEADLESS: hunger drains ${start.hunger.toFixed(2)} -> ${later.hunger.toFixed(2)} in 8 s`);

  // 2. hungry: the HUD shows it
  await V("hungerTest", 30);
  await page.waitForFunction(() => document.querySelector(".vm-vitals .vm-vbar.food")?.classList.contains("hungry"));
  assert.match(await meter().getAttribute("aria-label"), /Hunger: Hungry \(30\/100\)/);
  await shot("01-hud-hungry");

  // 3. eat raw meat from the bag: exactly one leaves, the meter rises by its raw value
  await V("homesteadTestFund", [["mat_meat", 3], ["mat_wheat", 4], ["mat_stone", 4], ["mat_wood", 2]]);
  const before = (await V("hungerTest")).hunger;
  await openBag("bag");
  await page.getByRole("button", { name: "Raw Meat", exact: true }).evaluate((e) => e.click());
  await page.getByText("Food: fills hunger by 6 (raw: cook it for far more)").waitFor();
  await shot("02-bag-raw-meat");
  await tap(page, "Eat raw");
  await page.waitForFunction(() => window.__veyr.state().items.includes("mat_meat:2"));
  const afterRaw = (await V("hungerTest")).hunger;
  assert.ok(afterRaw > before + 5 && afterRaw <= before + 6, `raw meat: ${before} -> ${afterRaw}`);
  assert.equal(await count("mat_meat"), 2);
  await page.getByText(/Hunger (Hungry|Satisfied) ·/).waitFor();
  await tap(page, "Close");
  console.log("HEADLESS: ate raw meat: one taken, hunger +6");

  // 4. build a campfire at the homestead, and cook Roast Meat on it
  await page.keyboard.press("KeyB");
  await page.getByRole("region", { name: "Homestead building" }).waitFor();
  await tap(page, "Campfire");
  const point = await V("homesteadScreen", 13, -38);
  await page.mouse.move(point.x, point.y);
  await V("arrive");
  await page.waitForFunction(() => document.querySelector(".vm-builder")?.getAttribute("data-valid") === "true");
  await tap(page, "Place piece");
  await page.waitForFunction(() => document.querySelector(".vm-builder")?.getAttribute("data-piece-count") === "1");
  await tap(page, "Exit build mode");
  await V("teleport", 13, -36.4, "over");
  await V("aim", 13, -38);
  await V("arrive");
  await settle(20);
  await page.getByText("Warm up and cook at the campfire").first().waitFor();
  await shot("03-campfire-built");
  await openBag("craft");
  const roast = page.locator(".vm-craft").filter({ hasText: "Campfire · Tier 1" }).filter({ hasText: "Roast Meat" });
  await roast.scrollIntoViewIfNeeded();
  const craft = roast.getByRole("button", { name: "Craft" });
  assert.equal(await craft.isEnabled(), true, "campfire roast is ready");
  await shot("04-campfire-recipes");
  await craft.evaluate((e) => e.click());
  await page.waitForFunction(() => window.__veyr.state().items.includes("cons_roast:1"), null, { timeout: 120000 });
  assert.equal(await count("mat_meat"), 1);
  console.log("HEADLESS: cooked Roast Meat at the campfire (one raw meat used)");

  // 5. eat the roast: exactly one taken, the meter rises by the cooked value (much more than raw)
  await page.locator(".vm-tabs").getByRole("button", { name: /^Backpack$/ }).first().evaluate((e) => e.click());
  await page.getByRole("button", { name: "Roast Meat", exact: true }).evaluate((e) => e.click());
  await page.getByText("Food: fills hunger by 28").waitFor();
  const preMeal = (await V("hungerTest")).hunger;
  await tap(page, "Eat");
  await page.waitForFunction(() => !window.__veyr.state().items.some((s) => s.startsWith("cons_roast:")), null, { timeout: 60000 });
  await page.waitForFunction((h) => window.__veyr.hungerTest().hunger > h + 20, preMeal, { timeout: 60000 });
  const postMeal = (await V("hungerTest")).hunger;
  assert.ok(postMeal - preMeal > 27 && postMeal - preMeal <= 28, `roast: ${preMeal} -> ${postMeal}`);
  await page.waitForTimeout(1500);
  assert.equal(await count("cons_roast"), 0, "exactly one eaten, none restored");
  await shot("05-ate-roast");
  await tap(page, "Close");
  await page.waitForFunction(() => document.querySelector(".vm-vitals .vm-vbar.food")?.classList.contains("satisfied"));
  console.log(`HEADLESS: ate Roast Meat: ${preMeal.toFixed(1)} -> ${postMeal.toFixed(1)}`);

  // 6. starving never kills: health bleeds to a floor and stops
  await V("hungerTest", 0);
  await page.waitForFunction(() => document.querySelector(".vm-vitals .vm-vbar.food")?.classList.contains("starving"));
  await shot("06-hud-starving");
  const s0 = await V("hungerTest");
  assert.ok(s0.hp > 0);
  console.log("HEADLESS: starving shown; hp " + Math.round(s0.hp) + "/" + s0.maxHp);

  // 7. the meter persists in this character's own save: leave, come back, same meter
  await V("hungerTest", 63);
  await page.waitForTimeout(1200);
  await enter("Hunger Check");
  const back = await V("hungerTest");
  assert.ok(Math.abs(back.hunger - 63) < 2, "kept across a reload: " + back.hunger);
  console.log("HEADLESS: after reload, hunger " + back.hunger.toFixed(1));

  assert.deepEqual(errors.filter((e) => !/favicon/.test(e)), []);
  console.log("HEADLESS SwiftShader: drain → hungry HUD → raw meat eaten → campfire built → Roast Meat cooked → eaten → starving HUD");
} catch (error) {
  await shot("99-failure").catch(() => {});
  console.error(await page.locator("body").innerText({ timeout: 10000 }).then((t) => t.slice(0, 900)).catch(() => ""), errors);
  throw error;
} finally {
  await browser.close();
}
