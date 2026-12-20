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
const zone = "kingdom";
const step = (n) => V("step", n);
let key;
const enemy = async () => (await V("zoneMobs", zone)).find((m) => m.key === key);

async function reach(state) {
  for (let i = 0; i < 180; i++) {
    const foe = await enemy();
    if (foe.st === state) return foe;
    await step(1);
  }
  assert.fail(`Chalkwake did not reach ${state}: ${JSON.stringify(await enemy())}`);
}

async function screenshot(label) {
  if (!out) return;
  await V("renderMin", 1);
  await step(1);
  await page.screenshot({ path: `${out}/${platform}-chalkwake-${label}.png`, timeout: 60000 });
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
  await h.enter("Quarry Scout");
  assert.equal(await V("loadZone", zone), true);
  const x = OX.kingdom + 122;
  const z = 41;
  await V("teleport", x, z, zone);
  assert.equal((await V("state")).zone, zone);
  assert.equal((await V("ground", x, z)).blocked, false);
  assert.equal((await V("ground", x, z + 7)).blocked, false);
  const nearby = (await V("zoneMobs", zone)).filter((m) => m.alive && Math.hypot(m.x - x, m.z - z) < 18);
  assert.deepEqual(nearby, [], "the selected quarry patch has no authored foe nearby");
  await V("setHour", 13);
  await V("camDistance", 4);
  await V("face", 0, 0.14);
  key = `bench-${await V("spawnTest", "deserter", 1) - 1}`;
  const spawned = await enemy();
  assert.ok(spawned?.alive);
  assert.equal(spawned.k, "deserter");
  const tell = await reach("tell");
  await V("aim", tell.x, tell.z);
  await step(2);
  await screenshot("windup");
  const hp = (await V("state")).hp;
  await V("teleport", x - 5, z, zone);
  const recovery = await reach("recover");
  assert.equal((await V("state")).hp, hp, "leaving the attack lane avoids damage");
  await V("aim", recovery.x, recovery.z);
  await step(2);
  await screenshot("recovery");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: quarry deserter (${spawned.hp} HP) entered windup and recovered; leaving the attack lane lost 0 HP; browser errors: []`);
} finally {
  await h.browser.close();
}
