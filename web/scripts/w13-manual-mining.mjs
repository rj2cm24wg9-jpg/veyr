import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const touch = process.argv.includes("--mobile");
const platform = touch ? "mobile" : "desktop";
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5173/"),
  width: touch ? 844 : 1280, height: touch ? 390 : 720, touch,
  seed: 49, query: "?bench=1&tier=low&weather=zone",
});
const { page, V } = h;
const wait = (fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 30000, polling: 100 });
const button = (name) => page.getByRole("button", { name, exact: true })
  .evaluate((el) => el.click(), undefined, { timeout: 30000 });
const copper = "seam_mine_copper_0";
const count = async (item) => (await V("state")).items
  .filter((s) => s.startsWith(item + ":")).reduce((sum, s) => sum + Number(s.split(":")[1]), 0);
const shot = async (label) => {
  if (!out) return;
  await V("renderMin", 1);
  await h.settle(2);
  await page.screenshot({ path: `${out}/${platform}-${label}.png`, animations: "disabled", timeout: 30000 });
  await V("renderMin", 12);
};

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(12);
      clearInterval(timer);
    }, 50);
  });
  await h.enter("W13 Quarrier");
  await V("god", true);
  await wait(() => window.__veyr.mining().available);
  assert.equal(await V("loadZone", "mine"), true);
  await V("teleport", 17000, 5, "mine");
  await wait((id) => window.__veyr.mining().nodes.some((s) => s.id === id), copper);
  const { x, z, left } = (await V("mining")).nodes.find((s) => s.id === copper);
  assert.equal(left, 4);
  const px = x - Math.sign(x - 17004) * 1.7;
  await V("teleport", px, z - 1.1, "mine");
  await V("aim", x, z);
  await V("camDistance", 4);
  assert.equal(await V("soloPlace"), true);
  assert.equal(await V("prompt"), "Copper · Equip Stone Pick");
  await V("interact");
  assert.equal((await V("mining")).nodes.find((s) => s.id === copper).left, 4);
  await shot("tool-required");

  await V("give", "wpn_stone_pick", 1);
  await V("refresh");
  await button("Bag");
  await button("Backpack");
  await button("Stone Pick");
  await button("Equip");
  await page.locator(".vm-item.eq").and(page.getByRole("button", { name: "Stone Pick", exact: true }))
    .waitFor({ timeout: 30000 });
  await V("press", "close");
  const before = [await count("mat_copper"), await count("mat_stone")];
  for (const remaining of [3, 2, 1, 0]) {
    await wait(() => window.__veyr.state().action === "none" && window.__veyr.prompt().startsWith("Mine "));
    await V("interact");
    await wait(([id, n]) => window.__veyr.mining().nodes.some((s) => s.id === id && s.left === n), [copper, remaining]);
    if (remaining) assert.deepEqual([await count("mat_copper"), await count("mat_stone")], before);
  }
  assert.deepEqual([await count("mat_copper"), await count("mat_stone")], [before[0] + 3, before[1] + 1]);
  await shot("copper-depleted");
  assert.deepEqual(h.errors, [], "browser errors");
  console.log(`ok ${platform}: bare hands refused; four Stone Pick strikes yielded three copper and one stone on depletion; browser errors: []`);
} finally {
  await h.browser.close();
}
