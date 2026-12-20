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
  seed: 44,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;

async function screenshot(label) {
  if (!out) return;
  await V("renderMin", 1);
  await V("step", 2);
  await page.screenshot({ path: `${out}/${platform}-${label}.png`, timeout: 60000 });
  await V("renderMin", 1000000);
}

async function whistle() {
  if (!touch) return page.keyboard.press("KeyG");
  const button = page.getByRole("button", { name: "Whistle for your steed", exact: true });
  const box = await button.boundingBox({ timeout: 30000 });
  assert.ok(box, "mobile whistle control is visible");
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

async function blockedRoad(label) {
  await V("teleport", 224, 3, "over");
  await V("face", Math.PI / 2);
  await V("step", 2);
  const result = await V("travel", "over_kingdom");
  assert.equal(result.open, false);
  assert.match(result.shut, /road is closed until the Green Gate opens/);
  await V("step", 5);
  assert.equal((await V("state")).zone, "over");
  await screenshot(label);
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
  await h.enter("B07 Rider");
  await V("teleport", 6, 24, "over");
  await V("face", 2.6);
  await V("soloXp", 5);
  await whistle();
  assert.equal((await V("steed")).calling, true, "level-five whistle starts the call");
  await V("step", 48);
  const steed = await V("steed");
  await screenshot("after-whistle");
  console.log(`${platform}: level-five whistle accepted; after 48 steps, riding=${steed.riding}, calling=${steed.calling}, modelReady=${steed.ready}`);

  const first = await V("net");
  assert.ok(first?.world && first.char, "entered a persisted solo session");
  await blockedRoad("locked-road");
  await h.enter("B07 Rider");
  const reopened = await V("net");
  assert.equal(reopened?.char, first.char, "re-entered the same character");
  assert.equal(reopened?.world, first.world, "re-entered the same world");
  await blockedRoad("locked-road-after-reload");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: the Kingsroad remains locked after solo reload; browser errors: []`);
  assert.equal(steed.riding, true, "the solo rider should remain mounted after the call");
} finally {
  await h.browser.close();
}
