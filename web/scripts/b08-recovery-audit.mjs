import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const touch = process.argv.includes("--mobile");
const platform = touch ? "mobile" : "desktop";
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: touch ? 844 : 1280,
  height: touch ? 390 : 720,
  touch,
  seed: 46,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const panel = page.getByRole("region", { name: "Homestead building" });
const button = (name) => panel.getByRole("button", { name, exact: true });
const wood = async () => (await V("state")).items.reduce((n, stack) => n + (stack.startsWith("mat_wood:") ? Number(stack.split(":")[1]) : 0), 0);
const count = (n) => page.waitForFunction((n) => document.querySelector(".vm-builder")?.dataset.pieceCount === String(n), n, { timeout: 30000 });
const click = (locator) => locator.evaluate((el) => {
  if (el.disabled) throw new Error(`Disabled control: ${el.getAttribute("aria-label")}`);
  el.click();
});

async function approach() {
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 8);
  await V("step", 6);
  await click(page.getByRole("button", { name: /^Homestead/ }));
  await panel.waitFor({ timeout: 30000 });
}

async function aim() {
  const spot = await V("homesteadScreen", 13, -38);
  if (touch) await page.touchscreen.tap(spot.x, spot.y);
  else await page.mouse.move(spot.x, spot.y);
}

async function screenshot(label) {
  if (!out) return;
  await V("renderMin", 1);
  await V("step", 2);
  await page.screenshot({ path: `${out}/${platform}-${label}.png`, timeout: 60000 });
  await V("renderMin", 1000000);
}

try {
  await page.addInitScript(() => {
    window.b08Snapshots = 0;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.transaction.db.name === "veyrmarch-solo-snapshot") {
        this.transaction.addEventListener("complete", () => window.b08Snapshots++, { once: true });
      }
      return request;
    };
    const timer = setInterval(() => {
      const game = window.__veyr;
      if (!game) return;
      game.renderMin(1000000);
      if (game.state().mode === "play") {
        void game.step(30);
        clearInterval(timer);
      }
    }, 50);
  });
  await h.enter("B08 Builder");
  await V("give", "mat_wood", 4);
  const initial = await wood();
  await approach();
  await count(0);
  await click(button("Floor"));
  await aim();
  const snapshots = await page.evaluate(() => window.b08Snapshots);
  await click(button("Place piece"));
  await count(1);
  assert.equal(await wood(), initial - 2, "placing the floor spends two wood");
  await page.waitForFunction((n) => window.b08Snapshots > n, snapshots, { timeout: 30000 });

  await h.enter("B08 Builder");
  await approach();
  await count(1);
  assert.equal(await wood(), initial - 2, "wood debit survives reload with the floor");
  await click(button("Salvage mode"));
  await aim();
  await screenshot("restored-floor");
  await click(button("Remove piece"));
  await count(0);
  assert.equal(await wood(), initial - 1, "salvage returns one wood");
  await screenshot("after-salvage");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: placed floor for two wood, restored floor and debit after reload, salvaged for one wood; browser errors: []`);
} finally {
  await h.browser.close();
}
