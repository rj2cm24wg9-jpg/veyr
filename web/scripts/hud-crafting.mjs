// Run against Vite dev. Use the real solo backend for both crafts in each batch.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/hud-crafting");
mkdirSync(out, { recursive: true });
for (const [device, width, height, touch] of [["desktop", 1280, 720, false], ["mobile", 844, 390, true]]) {
  const { browser, page, enter, settle, V, errors } = await open({
    url: arg("url", "http://127.0.0.1:5173/"), width, height, touch, seed: 41,
    query: "?bench=1&freeze=1&tier=low&seed=41", serviceWorkers: "block",
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const activate = el => touch ? el.tap() : el.click();
  const count = async id => (await V("state")).items.reduce((n, item) =>
    n + (item.startsWith(id + ":") ? Number(item.split(":")[1]) : 0), 0);
  try {
    await page.addInitScript(() => {
      const timer = setInterval(() => {
        if (!window.__veyr) return;
        window.__veyr.renderMin(1000000);
        clearInterval(timer);
      }, 50);
    });
    await enter("Craft Scout");
    page.setDefaultTimeout(180000);
    await V("setHour", 12);
    await V("god", true);
    await V("give", "mat_flint", 10);
    await V("give", "mat_wood", 5);
    for (const camera of ["third", "first"]) {
      const shot = part => page.screenshot({ path: join(out, device + "-" + camera + "-" + part + ".png") });
      const eye = button("First-person view");
      if (camera === "first") await activate(eye);
      await page.waitForFunction(first => document.querySelector(".vm-eye")?.getAttribute("aria-pressed") === String(first), camera === "first");
      await V("arrive");
      await page.waitForFunction(() => !window.__veyr.bench().loading && document.querySelector(".vm-fade").style.opacity === "0", null, { timeout: 180000 });
      // Keep the renderer active through capture. Skipped draws can leave
      // a cleared WebGL buffer underneath the DOM overlays.
      await V("renderMin", 1);
      await settle(1);
      if (touch) {
        const home = await button("Open homestead building").boundingBox();
        const map = await page.locator(".vm-map-opener").boundingBox();
        assert.ok(home.x + home.width <= map.x, "Homestead must clear Map");
      }
      await shot("hud");
      await V("renderMin", 1000000);
      await activate(button("Bag"));
      await page.locator(".vm-pack-tabs").waitFor();
      await settle(2); // Let the overlay paint even on slow software WebGL.
      await page.waitForTimeout(400);
      await shot("bag");
      await activate(page.locator(".vm-pack-tabs").getByRole("button", { name: /^Craft/ }));
      await activate(page.locator(".vm-craft-pick").filter({ hasText: "Stone Knife" }));
      await activate(button("One more"));
      const go = button("Craft 2");
      await go.waitFor();
      await page.waitForTimeout(400);
      const categories = page.getByRole("group", { name: "Recipe categories" });
      assert.ok(await categories.evaluate(el => el.scrollWidth <= el.clientWidth), "category counts fit");
      await shot("craft");
      const ids = ["mat_flint", "mat_wood", "wpn_stone_knife"];
      const counts = () => Promise.all(ids.map(count));
      const [flint, wood, knives] = await counts();
      await activate(go);
      await page.waitForFunction(n => window.__veyr.state().items.reduce((sum, item) =>
        sum + (item.startsWith("wpn_stone_knife:") ? Number(item.split(":")[1]) : 0), 0) === n, knives + 2);
      assert.deepEqual(await counts(), [flint - 4, wood - 2, knives + 2]);
      await activate(button("Close"));
      console.log(device, camera, "batch passed");
    }
    assert.deepEqual(errors, []);
  } catch (error) {
    await page.screenshot({ path: join(out, device + "-failure.png") });
    throw error;
  } finally {
    await browser.close();
  }
}
