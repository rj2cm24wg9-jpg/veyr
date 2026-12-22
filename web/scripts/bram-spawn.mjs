// node scripts/bram-spawn.mjs [--url http://127.0.0.1:4173/] [--profile desktop|touch] [--out dir]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const profile = arg("profile", "desktop");
assert.ok(["desktop", "touch"].includes(profile), "profile must be desktop or touch");
const touch = profile === "touch";
const [width, height] = touch ? [844, 390] : [1280, 720];
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width, height, touch,
  query: "?bench=1&tier=low&seed=11&fixed=1&hold=1&batchSteps=1",
});
const { V, page } = h;

try {
  await h.enter("Bram Spawn Check");
  await V("setHour", 13);
  await V("setWeather", "clear");
  await V("teleport", 40, 108, "over");
  await V("face", 0, 0.13);
  await V("step", 8);
  const player = await V("state");
  const bram = await V("bossState", "bram");
  console.log(`${width}x${height}: zone=${player.zone} player=(${player.x}, ${player.z}) bossState=${JSON.stringify(bram)}`);
  assert.equal(player.mode, "play");
  assert.equal(player.zone, "over");
  assert.deepEqual(h.errors, [], "no browser errors at Bram's shrine");
  if (out) await page.screenshot({ path: join(out, `bram-spawn-${width}x${height}.png`), timeout: 90_000 });
  assert.ok(bram && bram.hp > 0 && bram.max > 0 && bram.st !== "dead", "expected naturally spawned, live Bram at the Giant Forest shrine");
  assert.ok(Math.hypot(bram.x - 40, bram.z - 114) < 10, "Bram is inside his shrine arena");
  console.log(`ok ${width}x${height}: live Bram spawned without rematch; no browser errors`);
} finally {
  await h.browser.close();
}
