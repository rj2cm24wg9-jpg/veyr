import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";

const touch = process.argv.includes("--mobile");
const label = touch ? "mobile" : "desktop";
const out = arg("out", "w12-evidence");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5197/"),
  width: touch ? 390 : 1280, height: touch ? 844 : 720, touch, seed: 41,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone&w12=1",
});
const { V, page } = h;
const step = (n) => V("step", n);
const upper = { x: OX.mine + 0.25, z: 4.75, y: 0 };
const lower = { x: OX.mine + 4.5, z: 18.15, y: -1.5795 };
const at = async (p) => {
  await page.waitForFunction(({ x, z }) => {
    const s = window.__veyr.state();
    return s.mode === "play" && s.zone === "mine" && Math.abs(s.x - x) < 0.001 && Math.abs(s.z - z) < 0.001;
  }, p, { timeout: 45000 });
  assert.ok(Math.abs((await V("state")).y - p.y) < 0.001);
};
const prompt = (name) => page.locator(".vm-prompt").filter({ hasText: name });
const shot = async (name, frames = 4) => {
  await step(frames);
  await V("renderMin", 1);
  await step(2);
  await page.screenshot({ path: `${out}/${label}-${name}.png` });
  await V("renderMin", 1000000);
};
const interact = async (name) => {
  const button = prompt(name);
  await button.waitFor({ timeout: 45000 });
  if (touch) await button.dispatchEvent("pointerdown", { pointerType: "touch", pointerId: 1 });
  else await page.keyboard.press("KeyE");
};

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
  await h.enter("Lanternvein Haulage");
  // Seed just the fresh local fixture's existing progression so reload can reopen the mine.
  await page.evaluate(async () => {
    const { soloBackend } = await import("/src/net/solo.ts");
    await (await soloBackend()).exec("update vm_worlds set flags = flags || '{\"gate\": true}'::jsonb");
  });
  assert.ok(await V("loadZone", "mine"));
  await V("teleport", upper.x, upper.z, "mine");
  await step(4);
  await shot("upper-entry");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    window.w12Snapshots = 0;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name === "veyrmarch-solo-snapshot" && args[1] === "db")
        this.transaction.addEventListener("complete", () => { window.w12Snapshots++; }, { once: true });
      return put.apply(this, args);
    };
  });
  await interact("Descend haulage shortcut");
  await at(lower);
  const afterMove = await page.evaluate(() => window.w12Snapshots);
  await page.waitForFunction((n) => window.w12Snapshots > n, afterMove, { timeout: 45000 });
  await shot("lower-landing");
  await h.enter("Lanternvein Haulage");
  await at(lower);
  await shot("reloaded");
  await interact("Climb haulage shortcut");
  await at(upper);
  await shot("upper-return", 45);
  assert.deepEqual(h.errors, []);
  console.log(`ok ${label}: descent, saved lower landing, reload, ascent; browser errors: []`);
} finally {
  if (h.errors.length) console.error(h.errors);
  await h.browser.close();
}
