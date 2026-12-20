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
  seed: 40,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const mana = page.getByRole("meter", { name: "EM", exact: true });
const breath = async () => Number(await mana.getAttribute("aria-valuenow"));
const state = () => V("state");

async function learnFromTanic() {
  const tanic = await V("npc", "tanic");
  assert.ok(tanic, "Tanic is present");
  await V("teleport", tanic.x, tanic.z - 1, "over");
  await V("face", 0);
  await V("interact");
  assert.equal((await state()).mode, "talk");
  for (let i = 0; i < 30 && (await state()).mode === "talk"; i++) await V("press", "talk");
  assert.equal((await state()).mode, "play", "Tanic dialogue finished");
}

async function cast() {
  if (!touch) return page.keyboard.press("KeyQ");
  const b = await page.getByRole("button", { name: "Ember", exact: true }).boundingBox({ timeout: 15000 });
  assert.ok(b, "the touch Ember control is visible");
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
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
  await h.enter("E07 Auditor");
  assert.equal((await state()).flags.ember, false);
  assert.equal(await mana.count(), 0);
  await V("ember");
  assert.equal((await state()).action, "none", "unlearned Ember cannot cast");
  await learnFromTanic();
  assert.equal((await state()).flags.ember, false, "the introduction alone does not teach Ember");
  await V("give", "wpn_stone_knife", 1);
  await learnFromTanic();
  assert.equal((await state()).flags.ember, true);
  assert.equal(await breath(), 30);

  await cast();
  assert.equal((await state()).action, "cast");
  const blow = await V("takeBlow", 1);
  assert.equal(blow.lost, 1);
  assert.equal((await state()).action, "cast", "a nonfatal hit during windup does not cancel shipped Ember");
  await V("renderMin", 1);
  await V("step", 11);
  assert.equal(await breath(), 22, "eight breath spent, as shown by the rounded HUD");
  if (out) await page.screenshot({ path: `${out}/${platform}-ember.png`, timeout: 30000 });
  await V("renderMin", 1000000);
  await V("step", 21);
  assert.equal((await state()).action, "none", "the cast animation has ended");
  await cast();
  assert.equal((await state()).action, "none", "cooldown still rejects recasting after the animation");
  await V("step", 6);
  await cast();
  assert.equal((await state()).action, "cast", "Ember can cast again after cooldown");

  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: learned from Tanic; 30 → 22 breath; nonfatal windup hit did not cancel; recast rejected at 32 steps and accepted at 38; browser errors: []`);
} finally {
  await h.browser.close();
}
