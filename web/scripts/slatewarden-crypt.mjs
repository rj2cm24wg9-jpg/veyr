import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";

const touch = process.argv.includes("--mobile");
const platform = touch ? "mobile" : "desktop";
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 57,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const zone = "keep";
const enemy = async () => (await V("zoneMobs", zone)).find((m) => m.key === "cd1");

async function reach(state) {
  for (let i = 0; i < 90; i++) {
    const foe = await enemy();
    if (foe.st === state) return foe;
    await V("step", 1);
  }
  assert.fail(`cd1 did not reach ${state}: ${JSON.stringify(await enemy())}`);
}

async function capture(label) {
  if (!out) return;
  await V("renderMin", 1);
  await V("step", 1);
  await page.screenshot({ path: `${out}/${platform}-slatewarden-${label}.png`, timeout: 60000 });
  await V("renderMin", 1000000);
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
  await h.enter("Crypt Scout");
  assert.equal(await V("loadZone", zone), true);
  const spawned = await enemy();
  assert.equal(spawned?.k, "crypt_dead");
  assert.equal(spawned.alive, true);
  const x = OX.keep - 4;
  const z = 66.1;
  assert.equal((await V("ground", x, z)).blocked, false);
  await V("teleport", x, z, zone);
  assert.equal((await V("state")).zone, zone);
  await V("camDistance", 3);
  await V("face", Math.PI, 0.14);
  const tell = await reach("tell");
  await V("aim", tell.x, tell.z);
  await capture("tell");
  const before = await V("state");
  if (touch) {
    await page.locator('button[aria-label="Dodge"]:visible').dispatchEvent("pointerdown", { pointerType: "touch" });
  } else {
    await page.keyboard.press("Space");
  }
  assert.equal((await V("state")).action, "dodge");
  await reach("recover");
  const after = await V("state");
  const distance = Math.hypot(after.x - before.x, after.z - before.z);
  assert.ok(distance > 1, "the dodge should move the player");
  assert.equal(after.hp, before.hp, "the dodge should avoid damage through recovery");
  await capture("recovery");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: authored cd1 (${spawned.hp} HP) entered tell and recovered; ${touch ? "Dodge control" : "Space"} moved ${distance.toFixed(2)} m with zero HP loss; browser errors: []`);
} finally {
  await h.browser.close();
}
