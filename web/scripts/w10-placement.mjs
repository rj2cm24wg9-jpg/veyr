import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/w10-shots");
mkdirSync(out, { recursive: true });
const screens = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] };
for (const [screen, [width, height]] of Object.entries(screens)) for (const first of [false, true]) {
  const touch = screen !== "desktop";
  const label = screen + (first ? "-first" : "-third");
  if (arg("only", label) !== label) continue;
  const h = await open({ url: arg("url", "http://127.0.0.1:5173/"), width, height,
    touch, dpr: Number(arg("dpr", 1)), seed: 41, serviceWorkers: "block", query: "?bench=1&w02=1&tier=low&seed=41&fixed=1&hold=1&batchSteps=1",
    storage: { "veyrmarch.view": JSON.stringify({ first, bob: 0 }) } });
  const { V, page } = h;
  const click = async locator => touch ? locator.tap() : locator.click();
  const press = name => click(page.getByRole("button", { name, exact: true }));
  const cell = (x, z = 10) => click(page.locator(`[data-cell="${x},${z}"]`));
  const edits = async n => page.waitForFunction(n => window.__veyr.excavation().edits.length === n, n);
  const shot = async name => {
    await V("renderMin", 1);
    await V("step", 4);
    await page.screenshot({path: out + "/" + label + "-" + name + ".png"});
    await V("renderMin", 1000000);
  };
  try {
    await page.addInitScript(() => {
      const timer = setInterval(() => {
        if (!window.__veyr) return;
        window.__veyr.renderMin(1000000);
        clearInterval(timer);
      }, 30);
    });
    await h.enter("Earthworks");
    page.setDefaultTimeout(90000);
    await V("god", true);
    await V("teleport", -71, 21, "over");
    await V("setHour", 14);
    await V("face", Math.PI / 2, first ? 0.48 : 0.66);
    await V("give", "mat_stone", 2);
    await V("wield", "wpn_stone_pick");
    await V("step", 45);
    assert.equal((await V("perspective")).atEye, first);
    if (first) assert.equal(await page.locator(".vm-reticle").count(), 1);
    await shot("closed");
    await press("Earthworks");
    // the open panel stands clear of the attack buttons and fits the screen
    assert.equal(await page.locator(".vm-cluster").count(), 0);
    const box = await page.locator(".earth-panel").boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, JSON.stringify(box));
    await press("Terrace");
    await cell(-35);
    await press("Rotate · E");
    await press("Rotate · N");
    await press("Rotate · W");
    await press("Rotate · S");
    console.log(label, await page.locator(".earth-options").innerText());
    let row = 10;
    for (const z of [10, 9, 11]) {
      row = z;
      await cell(-35, z);
      if (await page.getByRole("button", { name: "Apply Terrace" }).isEnabled()) break;
      console.log(z, await page.locator(".earth-options").innerText());
    }
    await press("Apply Terrace");
    await edits(1);
    await shot("terrace");
    await press("Flatten");
    await press("Apply Flatten");
    await edits(0);
    await V("wield", "wpn_stone_pick");
    await press("Terrace");
    await press("Apply Terrace");
    await edits(1);
    await press("Backfill");
    await cell(-34, row);
    await press("Fill · Soil");
    await shot("backfill");
    await press("Apply Backfill");
    await edits(0);
    assert.ok((await V("state")).items.includes("mat_stone:1"));
    await press("Terrace");
    await cell(-35, row);
    await press("Apply Terrace");
    await edits(1);
    await press("Close earthworks");
    assert.equal(await page.locator(".vm-cluster").count(), 1);
    if (arg("reload", "")) {
      const soil = async () => { await press("Earthworks"); return page.locator(".earth-panel header span").innerText(); };
      const before = await soil();
      await page.waitForTimeout(5000);
      await h.enter("Earthworks");
      await V("teleport", -71, 21, "over");
      await V("step", 45);
      await edits(1);
      assert.equal(await soil(), before);
      console.log(label, "reloaded", before);
    }
    assert.deepEqual(h.errors, []);
    console.log(label, "passed");
  } catch (e) {
    console.log(label, await page.locator("body").innerText(), h.errors);
    await page.screenshot({ path: out + "/" + label + "-failure.png" });
    throw e;
  } finally { await h.browser.close(); }
}
