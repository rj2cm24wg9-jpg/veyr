import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const touch = process.argv.includes("--mobile");
const platform = touch ? "mobile" : "desktop";
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: touch ? 844 : 1280, height: touch ? 390 : 720, touch,
  seed: 48, query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const name = "S07 Homecomer";
const state = () => V("state");
const step = (n) => V("step", n);
const boss = () => V("bossState", "stevie");
const count = async (id) => (await state()).items.filter((s) => s.startsWith(id + ":"))
  .reduce((n, s) => n + Number(s.split(":")[1]), 0);
const wait = (fn, value = null) => page.waitForFunction(fn, value, { timeout: 45000 });
const click = (button) => button.evaluate((el) => {
  assertEnabled(el);
  el.click();
  function assertEnabled(el) {
    if (el.disabled) throw new Error(`Disabled control: ${el.getAttribute("aria-label")}`);
  }
}, undefined, { timeout: 30000 });
const button = (name) => page.getByRole("button", { name, exact: true });
const panel = page.getByRole("region", { name: "Homestead building" });
const snapshots = () => page.evaluate(() => window.s07Snapshots);
const savedAfter = (n) => wait((n) => window.s07Snapshots > n, n);

async function portal(id, x, z, from, to) {
  await V("teleport", x, z, from);
  assert.deepEqual(await V("travel", id), { open: true, shut: null });
  await step(42);
  assert.equal((await state()).zone, to);
}

async function screenshot(label) {
  if (!out) return;
  await V("renderMin", 1);
  await step(2);
  await page.screenshot({ path: `${out}/${platform}-${label}.png`, animations: "disabled", timeout: 60000 });
  await V("renderMin", 1000000);
}

async function openBuilder() {
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 8);
  await step(6);
  await click(page.getByRole("button", { name: /^Homestead/ }));
  await panel.waitFor({ timeout: 30000 });
}

const pieces = (n) => wait((n) => document.querySelector(".vm-builder")?.dataset.pieceCount === String(n), n);
async function checkVictory(first) {
  const session = await V("net");
  assert.equal(session.world, first.world);
  assert.equal(session.char, first.char);
  assert.equal(session.flags.stevie, true);
  assert.equal(await count("wpn_stevie_flipper"), 1);
}

try {
  await page.addInitScript(() => {
    window.s07Snapshots = 0;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.transaction.db.name === "veyrmarch-solo-snapshot") {
        this.transaction.addEventListener("complete", () => window.s07Snapshots++, { once: true });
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
  await h.enter(name);
  const first = await V("net");
  assert.ok(first?.world && first.char && !first.flags.stevie);
  await V("give", "wpn_copper_sword", 1);
  await V("give", "mat_wood", 4);
  await V("refresh");
  await click(button("Bag"));
  await click(button("Backpack"));
  await click(button("Copper Sword"));
  await click(button("Equip"));
  await page.locator(".vm-item.eq").and(button("Copper Sword")).waitFor({ timeout: 30000 });
  await V("press", "bag");
  assert.equal(await V("loadZone", "burger"), true);
  await portal("over_burger", 1.5, -46.5, "over", "burger");
  await V("teleport", 19000, 63, "burger");
  await V("face", 0, 0.18);
  await V("god", true);
  assert.equal(await V("soloPlace"), true);
  await step(155);
  for (let i = 0; i < 8 && (await boss()).st === "intro"; i++) await step(30);
  assert.notEqual((await boss()).st, "intro");
  for (let i = 0; i < 85 && (await boss()).hp > 0; i++) {
    await V("strike", "stevie", 25);
    await step(24);
  }
  assert.equal((await boss()).hp, 0);
  await page.evaluate(() => { void window.__veyr.step(500); });
  await wait(() => window.__veyr.state().mode === "reward");
  await checkVictory(first);
  await V("press", "rewardClose");
  await portal("burger_over", 19000, 1.8, "burger", "over");
  const victorySnap = await snapshots();
  assert.equal(await V("soloPlace"), true);
  await savedAfter(victorySnap);

  await h.enter(name);
  await checkVictory(first);
  assert.equal(await V("loadZone", "burger"), true);
  await portal("over_burger", 1.5, -46.5, "over", "burger");
  await V("teleport", 19000, 63, "burger");
  await V("face", 0, 0.18);
  await step(30);
  assert.equal((await boss()).st, "dead");
  assert.equal((await state()).mode, "play");
  await screenshot("burger-after-victory");
  await portal("burger_over", 19000, 1.8, "burger", "over");

  await openBuilder();
  await pieces(0);
  const wood = await count("mat_wood");
  assert.ok(wood >= 2);
  await click(panel.getByRole("button", { name: "Floor", exact: true }));
  const spot = await V("homesteadScreen", 13, -38);
  if (touch) await page.touchscreen.tap(spot.x, spot.y);
  else await page.mouse.move(spot.x, spot.y);
  const buildingSnap = await snapshots();
  await click(panel.getByRole("button", { name: "Place piece", exact: true }));
  await pieces(1);
  assert.equal(await count("mat_wood"), wood - 2);
  await savedAfter(buildingSnap);

  await h.enter(name);
  await checkVictory(first);
  assert.equal(await count("mat_wood"), wood - 2);
  await openBuilder();
  await pieces(1);
  await screenshot("restored-home-floor");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: victorious save revisited Burger Land with Stevie dead, built a floor for two wood, and restored the floor, debit and one Flipper on second reload; browser errors: []`);
} finally {
  await h.browser.close();
}
