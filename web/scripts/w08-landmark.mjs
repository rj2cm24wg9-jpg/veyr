import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";
import { mineLandmarks } from "../src/game/data/w08-landmarks.ts";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const touch = process.argv.includes("--mobile");
const tag = touch ? "mobile" : "desktop";
const url = arg("url", "http://127.0.0.1:4173/");
const h = await open({
  url, width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 11,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const timeout = 60000;
const [landmark] = mineLandmarks;
const pin = page.getByRole("button", { name: `Landmark: ${landmark.label}`, exact: true });
const chart = page.getByRole("img", { name: /^Map of The Lanternvein Mine/ });

async function tap(target) {
  await target.waitFor({ state: "visible", timeout });
  const box = await target.boundingBox();
  assert.ok(box);
  const { x, y } = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function mine(x, z, draw = false) {
  await V("loadZone", "mine");
  await V("teleport", OX.mine + x, z, "mine");
  if (draw) await V("renderMin", 1);
  await V("step", 4);
  await tap(page.locator(touch ? ".vm-map-opener" : ".vm-minimap-button"));
  await chart.waitFor({ timeout });
  await page.locator(".vm-chart-pin.me").waitFor({ timeout });
}

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        void window.__veyr.step(30);
        clearInterval(timer);
      }
    }, 50);
  });
  await h.enter("W08 Surveyor");
  console.log(`${tag}: entered solo`);
  await mine(0, 4);
  assert.equal(await pin.count(), 0);
  assert.ok(!(await chart.getAttribute("aria-label")).includes(landmark.label));
  await tap(page.locator(".vm-map-panel .vm-panel-head button"));
  await mine(landmark.x, landmark.z, Boolean(out));
  assert.match(await chart.getAttribute("aria-label"), /Landmark: The Amethyst Hollow/);
  await tap(pin);
  assert.equal(await pin.getAttribute("aria-pressed"), "true");
  assert.match(await page.locator(".vm-chart-inspect").innerText(), /The Amethyst Hollow/);
  if (out) {
    await page.screenshot({ path: resolve(out, `${tag}-amethyst-hollow.png`), timeout, animations: "disabled" });
  }
  await h.enter("W08 Surveyor");
  await mine(0, 4);
  assert.equal(await pin.count(), 1, "same character retains the landmark after reload away from its survey radius");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${tag}: hidden before discovery, inspected after discovery, retained after reload; browser errors: []`);
} finally {
  await h.browser.close();
}
