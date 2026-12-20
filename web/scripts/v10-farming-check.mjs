// HEADLESS SwiftShader, on Vite dev: node scripts/v10-farming-check.mjs --url URL --base URL --out DIR
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/evidence/farming");
mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:5173/");
const base = arg("base");
const mode = arg("mode", "all");
const params = "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low";

async function run(label, address, touch, baseline = false) {
  const h = await open({ url: address, seed: 41, query: params + (baseline ? "" : "&v10=1"),
    touch, width: touch ? 500 : 1280, height: touch ? 900 : 720 });
  const { page, V, enter, errors } = h;
  page.setDefaultTimeout(90000);
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        window.__veyr.god(true);
        clearInterval(timer);
      }
    }, 50);
  });
  const shot = (stage) => page.screenshot({ path: join(out, `${label}-${stage}.png`), timeout: 120000 });
  const step = (n = 3) => V("step", n);
  const at = async (x, z, distance = 4) => {
    await V("teleport", x, z, "over");
    await V("face", Math.PI, 0.51);
    await V("camDistance", distance);
    await V("setHour", 13.5);
    await V("renderMin", 1);
    await step(45);
  };
  const prompt = page.locator(".vm-prompt");
  const expectPrompt = (pattern) => prompt.filter({ hasText: pattern }).waitFor();
  const interact = () => touch ? prompt.dispatchEvent("pointerdown", { pointerType: "touch" }) : page.keyboard.press("KeyE");
  const waitStock = (id, total) => page.waitForFunction(([def, n]) =>
    window.__veyr.state().items.filter((s) => s.startsWith(def + ":")).reduce((a, s) => a + Number(s.split(":")[1]), 0) === n, [id, total]);
  const reload = async () => {
    await V("beat");
    await page.evaluate(() => {
      window.farmingSnapshotWritten = false;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const result = put.apply(this, args);
        if (this.transaction.db.name === "veyrmarch-solo-snapshot")
          this.transaction.addEventListener("complete", () => { window.farmingSnapshotWritten = true; }, { once: true });
        return result;
      };
    });
    await tap(page, "Menu");
    await tap(page, "Save and quit");
    await page.waitForFunction(() => window.farmingSnapshotWritten);
    await enter("Wheat Grower");
  };
  const counts = async (view) => {
    await page.waitForFunction(() => window.__veyr.bench().loading === 0);
    await step();
    const { calls, tris } = await V("attribution", 0);
    assert.ok(calls > 0 && tris > 0);
    console.log(`HEADLESS Low ${label} ${view}: ${calls} draws / ${tris} tris`);
  };
  const place = async (name, x, z, n) => {
    await tap(page, name);
    await step(5);
    const point = await V("homesteadScreen", x, z);
    if (touch) {
      const layer = page.locator(".vm-touch");
      const event = { pointerType: "touch", pointerId: 9, clientX: point.x, clientY: point.y };
      await layer.dispatchEvent("pointerdown", event);
      await layer.dispatchEvent("pointerup", event);
    } else await page.mouse.move(point.x, point.y);
    await step(5);
    await page.locator('.vm-builder[data-valid="true"]').waitFor();
    await tap(page, "Place piece");
    await page.locator(`.vm-builder[data-piece-count="${n}"]`).waitFor();
  };
  try {
    console.log(`entering ${label}`);
    await enter("Wheat Grower");
    console.log(`entered ${label}`);
    await V("god", true);
    await at(13, -35, 7);
    if (!touch) await counts("empty site");
    if (baseline) return;

    // The Kingdom approach and resource carry are outside this farming preview.
    await V("homesteadTestFund", [["mat_wood", 4], ["mat_stone", 4], ["mat_wheat", 1]]);
    await tap(page, /^Homestead/);
    await place("Wheat plot", 13, -38, 1);
    await place("Campfire", 11, -38, 2);
    await tap(page, "Exit build mode");
    await at(13, -35.4);
    await expectPrompt("Sow wheat");
    await interact();
    await waitStock("mat_wheat", 0);
    await expectPrompt("Wheat sown");
    await step();
    await shot("sown");
    console.log(`ok ${label}: placed and sowed wheat`);

    // Advance the same client simulation used by live play, not the database clock.
    await step(60 * 33);
    await expectPrompt("Wheat sprouts");
    await shot("sprout");
    await step(60 * 61);
    await expectPrompt("Harvest wheat");
    await shot("ripe");
    if (!touch) await counts("ripe plot and campfire");
    console.log(`ok ${label}: simulated 94 seconds, saw sprouts and ripe wheat`);

    await reload();
    await at(13, -35.4);
    await expectPrompt("Harvest wheat");
    await interact();
    await waitStock("mat_wheat", 3);
    await expectPrompt("Sow wheat");
    await tap(page, "Bag");
    await page.locator(".vm-tabs").getByRole("button", { name: /^Backpack$/ }).first().evaluate((e) => e.click());
    await page.getByRole("button", { name: "Wheat", exact: true }).waitFor();
    await shot("harvest");
    await tap(page, "Close");

    await at(11, -35.8);
    await expectPrompt("Warm up and cook");
    await tap(page, "Bag");
    await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).first().evaluate((e) => e.click());
    const recipe = page.locator(".vm-craft").filter({ hasText: "Campfire Flatbread" });
    await recipe.getByRole("button", { name: "Craft" }).evaluate((b) => { if (!b.disabled) b.click(); });
    await waitStock("cons_home_flatbread", 2);
    await waitStock("mat_wheat", 1);
    await shot("flatbread");
    await tap(page, "Close");
    await reload();
    await waitStock("cons_home_flatbread", 2);
    await waitStock("mat_wheat", 1);
    await at(13, -35.4);
    await expectPrompt("Sow wheat");
    console.log(`ok ${label}: ripe crop survived reload, harvested 3 wheat, baked 2 flatbreads, and empty plot and bag survived reload`);
  } finally {
    await h.browser.close();
    assert.deepEqual(errors, []);
    console.log(`ok ${label}: browser errors: []`);
  }
}

if (base && (mode === "all" || mode === "base")) await run("main", base, false, true);
if (mode === "all" || mode === "desktop") await run("desktop", url, false);
if (mode === "all" || mode === "mobile") await run("mobile", url, true);
