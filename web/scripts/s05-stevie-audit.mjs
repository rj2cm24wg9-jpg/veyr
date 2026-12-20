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
  seed: 48,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const state = () => V("state");
const boss = () => V("bossState", "stevie");
const step = (n) => V("step", n);
const flippers = async () => (await state()).items
  .filter((s) => s.startsWith("wpn_stevie_flipper:"))
  .reduce((n, s) => n + Number(s.split(":")[1]), 0);
const click = (name) => page.getByRole("button", { name, exact: true })
  .evaluate((button) => button.click(), undefined, { timeout: 30000 });

async function portal(id, x, z, from, to) {
  await V("teleport", x, z, from);
  assert.deepEqual(await V("travel", id), { open: true, shut: null });
  await step(42);
  assert.equal((await state()).zone, to);
}

async function screenshot(label) {
  if (!out) return;
  await V("renderMin", 1);
  if ((await state()).mode === "play") await step(2);
  await page.screenshot({ path: `${out}/${platform}-${label}.png`, animations: "disabled", timeout: 60000 });
  await V("renderMin", 1000000);
}

try {
  await page.addInitScript(() => {
    window.s05Snapshots = 0;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.transaction.db.name === "veyrmarch-solo-snapshot") {
        this.transaction.addEventListener("complete", () => window.s05Snapshots++, { once: true });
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
  await h.enter("S05 Wayfarer");
  const first = await V("net");
  assert.ok(first?.world && first.char && !first.flags.stevie);
  assert.equal(await flippers(), 0);
  await V("give", "wpn_copper_sword", 1);
  await V("refresh");
  await click("Bag");
  await click("Backpack");
  await click("Copper Sword");
  await click("Equip");
  await page.locator(".vm-item.eq")
    .and(page.getByRole("button", { name: "Copper Sword" })).waitFor({ timeout: 30000 });
  await V("press", "bag");
  assert.equal(await V("loadZone", "burger"), true);
  await portal("over_burger", 1.5, -46.5, "over", "burger");
  assert.equal((await boss()).hp, 900);
  await V("teleport", 19000, 63, "burger");
  await V("face", 0, 0.18);
  await V("god", true);
  assert.equal(await V("soloPlace"), true);
  await step(155);
  for (let i = 0; i < 8 && (await boss()).st === "intro"; i++) await step(30);
  assert.notEqual((await boss()).st, "intro");
  await screenshot("stevie-before-victory");

  let landed = 0;
  for (let i = 0; i < 85 && (await boss()).hp > 0; i++) {
    const before = await boss();
    await V("strike", "stevie", 25);
    await step(24);
    if ((await boss()).hp < before.hp) landed++;
  }
  assert.equal((await boss()).hp, 0);
  assert.equal((await V("net")).flags.stevie, true);
  await page.evaluate(() => { void window.__veyr.step(500); });
  await page.waitForFunction(() => window.__veyr.state().mode === "reward", null, { timeout: 45000 });
  assert.equal(await flippers(), 1);
  const items = (await state()).items;
  assert.ok(items.includes("cons_greater_draught:2"));
  await screenshot("stevie-reward");
  await V("press", "rewardClose");
  await portal("burger_over", 19000, 1.8, "burger", "over");
  const snaps = await page.evaluate(() => window.s05Snapshots);
  assert.equal(await V("soloPlace"), true);
  await page.waitForFunction((n) => window.s05Snapshots > n, snaps, { timeout: 30000 });

  await h.enter("S05 Wayfarer");
  const reopened = await V("net");
  assert.equal(reopened.world, first.world);
  assert.equal(reopened.char, first.char);
  assert.equal(reopened.flags.stevie, true);
  assert.equal(await flippers(), 1);
  assert.equal(await V("loadZone", "burger"), true);
  await portal("over_burger", 1.5, -46.5, "over", "burger");
  assert.equal((await boss()).st, "dead");
  assert.equal((await state()).mode, "play");
  assert.equal(await flippers(), 1);
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: Burger Land open before and after Stevie, 900 HP defeated in ${landed} registered strikes, one Flipper and two Greater Draughts awarded, defeat and Flipper retained after reload; browser errors: []`);
} finally {
  await h.browser.close();
}
