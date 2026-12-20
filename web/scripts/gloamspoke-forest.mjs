import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";

const touch = process.argv.includes("--mobile");
const first = process.argv.includes("--first");
const platform = (touch ? "mobile" : "desktop") + (first ? "-first" : "");
const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({
  url: url.href, serviceWorkers: "block",
  storage: { "veyrmarch.view": JSON.stringify({ first, bob: 0 }) },
  width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 57,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const zone = "over";
const enemy = async () => (await V("zoneMobs", zone)).find((m) => m.key === "g1");

async function reach(state) {
  for (let i = 0; i < 90; i++) {
    const foe = await enemy();
    if (foe.st === state) return foe;
    await V("step", 1);
  }
  assert.fail(`g1 did not reach ${state}: ${JSON.stringify(await enemy())}`);
}

async function capture(label) {
  if (out) await V("renderMin", 1);
  await V("step", 1);
  if (!out) return;
  await page.screenshot({ path: `${out}/${platform}-gloamspoke-${label}.png`, timeout: 60000 });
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
  await h.enter("Forest Scout");
  const eye = page.getByRole("button", { name: "First-person view" });
  assert.equal(await eye.getAttribute("aria-pressed"), String(first));
  assert.equal(await V("loadZone", zone), true);
  const spawned = await enemy();
  assert.equal(spawned?.k, "goblin");
  assert.equal(spawned.alive, true);
  assert.equal(spawned.hp, 30, "stock g1 remains unchanged");
  const x = OX.over - 39;
  const z = 95.05;
  await V("setHour", 13);
  await V("face", Math.PI, 0.25);
  await V("teleport", x, z, zone);
  assert.equal((await V("state")).zone, zone);
  assert.equal((await V("ground", x, z)).blocked, false);
  await V("camDistance", 4);
  const tell = await reach("tell");
  await V("aim", tell.x, tell.z);
  await V("step", 18);
  assert.equal((await enemy()).st, "tell", "dodge should start before the strike");
  await capture("tell");
  const before = await V("state");
  const yaw = Math.atan2(tell.x - before.x, tell.z - before.z);
  await V("face", yaw, 0.25, yaw + Math.PI / 2);
  if (touch) {
    const button = await page.getByRole("button", { name: "Dodge", exact: true }).boundingBox();
    assert.ok(button, "Dodge control should be visible");
    await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
  } else {
    await page.keyboard.press("Space");
  }
  assert.equal((await V("state")).action, "dodge");
  await reach("recover");
  const after = await V("state");
  const distance = Math.hypot(after.x - before.x, after.z - before.z);
  assert.ok(distance > 1, "the dodge should move the player");
  assert.equal(after.hp, before.hp, "the dodge should avoid damage through recovery");
  assert.deepEqual(after.items, before.items);
  assert.deepEqual(after.flags, before.flags);
  assert.equal(await eye.getAttribute("aria-pressed"), String(first));
  await capture("recovery");
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: authored g1 (${spawned.hp} HP) entered tell and recovered; ${touch ? "touchscreen Dodge" : "Space"} moved ${distance.toFixed(2)} m with zero HP loss; browser errors: []`);
} finally {
  await h.browser.close();
}
