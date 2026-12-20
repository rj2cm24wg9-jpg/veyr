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
  seed: 47,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const state = () => V("state");
const step = (n) => V("step", n);

async function screenshot(label) {
  if (!out) return;
  await V("renderMin", 1);
  await step(2);
  await page.screenshot({ path: `${out}/${platform}-${label}.png`, timeout: 60000 });
  await V("renderMin", 1000000);
}

async function enterCastle() {
  const { castleDoor } = await V("anchors");
  await V("teleport", castleDoor.x, castleDoor.z - 1.5, "over");
  await V("aim", castleDoor.x, castleDoor.z);
  assert.match(await V("prompt"), /Enter Cookie's Castle/);
  await V("interact");
  for (let i = 0; i < 12 && (await state()).zone !== "castle"; i++) await step(20);
  assert.equal((await state()).zone, "castle");
  await step(20);
}

async function walkAtSlab(x) {
  await V("teleport", x, 56, "castle");
  await V("face", 0, 0.28);
  await page.keyboard.down("KeyW");
  try { await step(65); } finally { await page.keyboard.up("KeyW"); }
  return (await state()).z;
}

try {
  await page.addInitScript(() => {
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
  await h.enter("S04 Wayfarer");
  await V("give", "wpn_stone_knife", 1);
  assert.equal(await V("loadZone", "castle"), true);
  await enterCastle();
  assert.equal((await state()).flags.entered, true);
  assert.equal((await state()).flags.slab, false);
  const { dun: { weightHome }, castleDoor } = await V("anchors");
  const blockedZ = await walkAtSlab(weightHome.x + 4.5);
  assert.ok(blockedZ < 58, `closed slab blocks the hall: z=${blockedZ}`);
  await screenshot("closed-slab");

  for (let i = 0; i < 6; i++) {
    await V("teleport", weightHome.x + i * 1.6, weightHome.z - 1.7, "castle");
    await V("aim", weightHome.x + i * 1.6, weightHome.z);
    await step(12);
    assert.equal(await V("prompt"), "Heave the weight");
    if (touch) {
      await page.locator(".vm-prompt").filter({ hasText: "Heave the weight" }).dispatchEvent("pointerdown", { pointerType: "touch" });
    } else {
      await page.keyboard.press("KeyE");
    }
    await step(45);
    assert.equal((await state()).flags.slab, i === 5);
  }
  await step(100);
  const openZ = await walkAtSlab(weightHome.x + 4.5);
  assert.ok(openZ > 59, `raised slab lets the player through: z=${openZ}`);
  await screenshot("open-slab");

  assert.equal((await V("takeBlow", 1000, "S04 checkpoint fixture")).dead, true);
  await page.locator(".vm-dead-wake").evaluate((button) => {
    if (button.disabled) throw new Error("Wake is disabled");
    button.click();
  });
  await step(65);
  const woke = await state();
  assert.equal(woke.mode, "play");
  assert.equal(woke.zone, "over");
  assert.ok(Math.hypot(woke.x - castleDoor.x, woke.z - castleDoor.z) <= 4, "woke outside the castle entrance");
  await screenshot("castle-door-checkpoint");

  await enterCastle();
  assert.equal((await state()).flags.slab, true, "the opened slab survives waking and re-entry");
  assert.equal((await state()).flags.cookie, false);
  await V("teleport", weightHome.x + 4.5, 117.8, "castle");
  const shortcut = await V("travel", "castle_over_gate");
  assert.equal(shortcut.open, false, "the return shortcut requires the boss flag");
  assert.equal((await state()).zone, "castle");
  if (out) {
    await V("renderMin", 1);
    await page.getByText(shortcut.shut, { exact: true }).waitFor({ timeout: 30000 });
    await page.screenshot({ path: `${out}/${platform}-locked-return.png`, timeout: 60000 });
  }
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: slab blocked at z=${blockedZ.toFixed(2)}, six heaves opened it (walked to z=${openZ.toFixed(2)}), woke at castle door, slab stayed open on re-entry, return shortcut stayed locked; browser errors: []`);
} finally {
  await h.browser.close();
}
