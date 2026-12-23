import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://localhost:5173/");
const out = new URL("../../Docs/screenshots/gp-building/", import.meta.url);
await mkdir(out, { recursive: true });

const part = (kind, i, j, turn = 0) => ({ kind, i, j, turn });
const cabin = [
  part("floor", 1, 6), part("floor", 2, 6), part("floor", 3, 6), part("floor", 1, 7), part("floor", 2, 7),
  part("wall", 1, 6), part("wall", 2, 6), part("wall", 1, 6, 1), part("wall", 3, 6, 1),
  part("roof", 1, 6), part("roof", 2, 6), part("wall", 1, 7, 1), part("doorway", 2, 8),
  part("fence", 3, 7), part("bed", 1, 6, 1), part("bench", 2, 6), part("campfire", 4, 7),
  part("stairs", 2, 7, 2), part("chest", 1, 7, 1),
];
const many = Array.from({ length: 100 }, (_, q) => [part("floor", q % 10, Math.floor(q / 10)), part("wall", q % 10, Math.floor(q / 10))]).flat();

// --width 1280 or --width 390 runs one size, so the two can run side by side; without it both run
const only = Number(arg("width", "0"));
const sizes = [{ width: 1280, height: 720, touch: false }, { width: 390, height: 844, touch: true }].filter((size) => !only || size.width === only);
assert.ok(sizes.length > 0, "--width must be 1280 or 390");
for (const { width, height, touch } of sizes) {
  const { browser, page, enter, V, settle, errors } = await open({ url, width, height, touch, query: "?bench=1&freeze=1&tier=low&seed=31", seed: 31 });
  page.setDefaultTimeout(45000);
  try {
    console.log(`Starting ${width}×${height}`);
    await enter("Hearthwright");
    console.log("Entered Single Player");
    await V("homesteadReload", cabin);
    console.log("Seeded cabin and materials");
    await V("setHour", 13.5);
    await V("teleport", 12.9, -35.0, "over");
    await V("face", Math.PI, 0.55);
    await V("camDistance", 10);
    const render = async () => {
      await V("arrive");
      await settle(42);
    };
    await render();

    const button = (name) => page.getByRole("button", { name, exact: true });
    if (touch) await page.getByRole("button", { name: "Open homestead building" }).tap();
    else await page.keyboard.press("KeyB");
    const panel = page.getByRole("region", { name: "Homestead building" });
    await panel.waitFor();
    const initial = cabin.length;
    const count = (n) => page.waitForFunction((count) => document.querySelector(".vm-builder")?.getAttribute("data-piece-count") === String(count), n);
    const aim = async (x, z) => {
      const spot = await V("homesteadScreen", x, z);
      assert.ok(spot.x > 0 && spot.x < width && spot.y > 0 && spot.y < height, JSON.stringify(spot));
      if (touch) await page.touchscreen.tap(spot.x, spot.y);
      else await page.mouse.move(spot.x, spot.y);
      await V("arrive");
      return spot;
    };
    const ready = (valid) => page.waitForFunction((v) => document.querySelector(".vm-builder")?.getAttribute("data-valid") === String(v), valid);

    await aim(11, -38);
    await ready(false);
    await aim(13, -38);
    await ready(true);
    if (touch) await button(/^Place /).tap();
    else await page.keyboard.press("KeyE");
    await count(initial + 1);
    await V("arrive"); // freeze stops the HUD's own refresh, so ask for one, as aim() does
    await ready(false);

    if (touch) await button("Enter salvage mode").tap();
    else await page.keyboard.press("KeyX");
    await aim(13, -38);
    await ready(true);
    if (touch) await button("Remove piece").tap();
    else await page.keyboard.press("KeyE");
    await count(initial);
    if (touch) await button(/^Fence: /).tap();
    else await tap(page, /^Fence: /);
    if (touch) await button(/^Rotate /).tap();
    else await page.keyboard.press("KeyR");
    await aim(14.15, -38);
    await ready(true);
    const screen = fileURLToPath(new URL(`${width}x${height}.jpg`, out));
    await page.screenshot({ path: screen, type: "jpeg", quality: 90 });
    if (touch) await button(/^Place /).tap();
    else {
      const spot = await aim(14.15, -38);
      await page.mouse.click(spot.x, spot.y);
    }
    await count(initial + 1);

    if (touch) await button("Exit build mode").tap();
    else await page.keyboard.press("Escape");
    await V("teleport", 10.2, -37.1, "over");
    await V("aim", 9, -38);
    await render();
    if (touch) await page.getByRole("button", { name: /Open storage chest/ }).tap({ force: true });
    else await page.keyboard.press("KeyE");
    const chest = page.getByRole("dialog", { name: "Storage chest" });
    await chest.waitFor();
    if (touch) {
      const section = chest.locator(".vm-storage");
      const area = await section.evaluate((panel) => {
        panel.style.maxHeight = "145px";
        const rect = panel.getBoundingClientRect();
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.bottom - 24) };
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [area] });
      for (let dy = 15; dy <= 90; dy += 15) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...area, y: area.y - dy }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForFunction(() => document.querySelector(".vm-storage").scrollTop > 0);
      await section.evaluate((panel) => { panel.style.maxHeight = ""; panel.scrollTop = 0; });
    } else {
      // focus stays in the dialog: Shift+Tab from the first button wraps to the last one, and back
      const lastLabel = () => page.evaluate(() => { const b = [...document.querySelectorAll(".vm-storage button:not(:disabled)")]; return b[b.length - 1]?.getAttribute("aria-label") || b[b.length - 1]?.textContent; });
      const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent);
      assert.equal(await focused(), "Close Storage chest");
      await page.keyboard.press("Shift+Tab");
      assert.equal(await focused(), await lastLabel());
      await page.keyboard.press("Tab");
      assert.equal(await focused(), "Close Storage chest");
      await page.keyboard.press("Tab");
      assert.match(await focused(), / in your backpack/);
    }
    // the chest screen: pick the wood slot in the backpack, store one, then pick it in the chest and take it back
    await tap(page, /^Wood( ×\d+)? in your backpack$/);
    await tap(page, /^Store 1 /);
    await chest.getByRole("button", { name: /^Wood( ×\d+)? in the chest$/ }).waitFor();
    await tap(page, /^Wood( ×\d+)? in the chest$/);
    await tap(page, /^Take 1 /);
    await chest.getByRole("button", { name: /^Wood( ×\d+)? in the chest$/ }).waitFor({ state: "detached" });
    await tap(page, "Close Storage chest");
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}×${height}: invalid/valid snap, place, rotate, salvage, chest transfers — ${screen}`);

    if (!touch) {
      const sample = async (pieces) => {
        await V("homesteadReload", pieces);
        await V("teleport", 14, -36, "over");
        await V("face", Math.PI, 0.9);
        await V("camDistance", 9);
        await render();
        const call = await V("attribution");
        return { calls: call.calls, triangles: call.tris, plot: call.byOwner.homestead };
      };
      const empty = await sample([]);
      const full = await sample(many);
      assert.equal(full.plot.calls - empty.plot.calls, 2, "200 placed pieces add two instanced submissions");
      console.log("HEADLESS SwiftShader Low 1280×720, empty vs 200 pieces:", JSON.stringify({ empty, full }));
    }
  } finally {
    await browser.close();
  }
}

const climb = await open({ url, width: 960, height: 540, query: "?bench=1&fixed=1&hold=1&tier=low&seed=31", seed: 31 });
try {
  const { enter, page, V, errors } = climb;
  await enter("Stairwright");
  await V("homesteadReload", [part("stairs", 2, 6), part("wall", 2, 7), part("roof", 2, 7)]);
  const walk = async (z, yaw) => {
    await V("teleport", 11, z, "over");
    await V("face", yaw);
    await page.keyboard.down("KeyW");
    await V("step", 40);
    await page.keyboard.up("KeyW");
    return V("state");
  };
  const wall = await walk(-36.8, Math.PI);
  assert.ok(wall.z > -39 && wall.y < 2.4, JSON.stringify(wall));
  const roof = await walk(-41.6, 0);
  assert.ok(roof.z > -39 && roof.z < -37 && roof.y >= 2.4, JSON.stringify(roof));
  assert.deepEqual(errors, []);
  console.log("PASS walking up stairs, over the supporting wall, and onto the roof");
} finally {
  await climb.browser.close();
}
