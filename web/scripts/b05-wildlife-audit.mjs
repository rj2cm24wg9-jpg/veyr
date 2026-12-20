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
  seed: 42,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const caps = { over: { deer: 6, rabbit: 8, wolf: 8 }, hunt: { deer: 6, rabbit: 8, wolf: 0 } };

async function population(zone) {
  assert.equal(await V("loadZone", zone), true, `loaded ${zone}`);
  const animals = (await V("wild", zone)).filter((m) => m.alive);
  assert.equal(new Set(animals.map((m) => m.key)).size, animals.length, `unique spawn keys in ${zone}`);
  assert.ok(animals.every((m) => Object.hasOwn(caps[zone], m.k)), `known wildlife in ${zone}`);
  const counts = {};
  for (const [species, cap] of Object.entries(caps[zone])) {
    const n = animals.filter((m) => m.k === species).length;
    assert.ok(cap === 0 ? n === 0 : n > 0 && n <= cap, `${species} in ${zone}: ${n} (cap ${cap})`);
    counts[species] = n;
  }
  return { counts, keys: animals.map(({ key, k }) => `${k}:${key}`).sort() };
}

try {
  await page.addInitScript(() => {
    window.b05Snapshots = 0;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.transaction.db.name === "veyrmarch-solo-snapshot") {
        this.transaction.addEventListener("complete", () => window.b05Snapshots++, { once: true });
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
  await h.enter("B05 Ranger");
  const over = await population("over");
  const hunt = await population("hunt");
  const deer = (await V("wild", "over")).find((m) => m.k === "deer" && m.alive);
  assert.ok(deer);
  const waypoint = { x: deer.x, z: deer.z - 9 };
  await V("teleport", waypoint.x, waypoint.z, "over");
  assert.equal(await V("soloPlace"), true, "saved the solo viewing waypoint");
  const snapshots = await page.evaluate(() => window.b05Snapshots);
  await page.waitForFunction((n) => window.b05Snapshots > n, snapshots, { timeout: 30000 });

  // enter navigates again in the same browser profile and resumes the saved character.
  await h.enter("B05 Ranger");
  const restored = await V("state");
  assert.equal(restored.zone, "over");
  assert.ok(Math.hypot(restored.x - waypoint.x, restored.z - waypoint.z) < 1,
    `restored the saved waypoint (${restored.x}, ${restored.z} vs ${waypoint.x}, ${waypoint.z})`);
  assert.deepEqual(await population("over"), over);
  assert.deepEqual(await population("hunt"), hunt);
  const visible = (await V("wild", "over")).find((m) => m.key === deer.key);
  assert.ok(visible?.alive);
  await V("aim", visible.x, visible.z);
  await V("setHour", 13);
  await V("camDistance", 3);
  await V("renderMin", 1);
  await V("step", 3);
  if (out) await page.screenshot({ path: `${out}/${platform}-wildlife-reloaded.png`, timeout: 30000 });

  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: same wildlife keys and caps after solo reload; over ${JSON.stringify(over.counts)}, hunt ${JSON.stringify(hunt.counts)}; browser errors: []`);
} finally {
  await h.browser.close();
}
