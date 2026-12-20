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
  seed: 43,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const nightHome = { x: 12.2, z: 16.2 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function screenshot(label) {
  if (!out) return;
  await V("renderMin", 1);
  if ((await V("state")).mode === "play") await V("step", 2);
  else await h.settle(2);
  await page.screenshot({ path: `${out}/${platform}-${label}.png`, timeout: 30000 });
  await V("renderMin", 1000000);
}

async function talkToTanic() {
  const tanic = await V("npc", "tanic");
  assert.ok(tanic);
  await V("teleport", tanic.x, tanic.z - 1, "over");
  await V("face", 0);
  await V("interact");
  assert.equal((await V("state")).mode, "talk");
  await page.locator(".vm-talk-name").filter({ hasText: "Tanic" }).waitFor();
  return page.locator(".vm-talk p");
}

try {
  await page.addInitScript(() => {
    window.b06Hour = null;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => raf((t) => {
      if (window.b06Hour !== null) window.__veyr?.setHour(window.b06Hour);
      callback(t);
    });
    window.b06Snapshots = 0;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.transaction.db.name === "veyrmarch-solo-snapshot") {
        this.transaction.addEventListener("complete", () => window.b06Snapshots++, { once: true });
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
  await h.enter("B06 Observer");
  await page.evaluate(() => { window.b06Hour = 13; });
  await V("step", 30);
  const day = await V("npc", "mara");
  assert.ok(day && distance(day, nightHome) > 4, "Mara starts away from her night destination");
  await V("teleport", day.x - 4, day.z - 1, "over");
  await V("aim", day.x, day.z);
  await screenshot("mara-day");

  await V("teleport", -9, 14, "over");
  await page.evaluate(() => { window.b06Hour = 23; });
  for (let i = 0; i < 15 && distance(await V("npc", "mara"), nightHome) > 0.4; i++) await V("step", 60);
  const night = await V("npc", "mara");
  assert.ok(distance(night, nightHome) <= 0.4, `Mara reached home at night: ${JSON.stringify(night)}`);
  await V("teleport", nightHome.x - 4, nightHome.z - 1, "over");
  await V("aim", night.x, night.z);
  await screenshot("mara-night");

  await page.evaluate(() => { window.b06Hour = 13; });
  await V("step", 30);
  assert.equal((await V("state")).flags.talked, false);
  const intro = await talkToTanic();
  await intro.filter({ hasText: "You're awake. Good." }).waitFor({ timeout: 30000 });
  const snapshots = await page.evaluate(() => window.b06Snapshots);
  for (let i = 0; i < 3; i++) await V("press", "talk");
  assert.equal((await V("state")).flags.talked, true);
  await page.waitForFunction((n) => window.b06Snapshots > n, snapshots, { timeout: 30000 });
  await h.enter("B06 Observer");
  assert.equal((await V("state")).flags.talked, true, "Tanic introduction flag survives reload");
  const resumed = await talkToTanic();
  await resumed.filter({ hasText: "Flint in the creek north of the palisade." }).waitFor({ timeout: 30000 });
  await screenshot("tanic-after-reload");

  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: Mara day ${JSON.stringify(day)}, night ${JSON.stringify(night)}; Tanic follow-up survives solo reload; browser errors: []`);
} finally {
  await h.browser.close();
}
