// The Hearthfen waylights, played in Single Player: walk out of the gate and wake the first, wake the rest, see the way
// home lit at night, reload and find them still lit. HEADLESS evidence: counts are counts, never frame rate.
//   node scripts/waylights.mjs --url http://127.0.0.1:5173/ --out shots [--phone] [--first] [--dpr 2] [--before]
// --before takes the same views and counts on a build without the waylights, and checks nothing else.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { WAYLIGHTS } from "../src/game/world/waylight-places.ts";

const flag = (k) => process.argv.includes("--" + k);
const out = arg("out", "waylight-shots"), phone = flag("phone"), first = flag("first"), before = flag("before");
mkdirSync(out, { recursive: true });
const tag = `${before ? "before-" : ""}${phone ? "phone-" : ""}${first ? "first-" : ""}`;
const { browser, page, V, settle, enter, errors } = await open({
  url: arg("url", "http://127.0.0.1:5173/"), width: phone ? 844 : 960, height: phone ? 390 : 540, touch: phone, dpr: Number(arg("dpr", 1)), seed: 31,
  query: "?bench=1&weather=zone&tier=low&seed=31", storage: { "veyrmarch.view": JSON.stringify({ first, bob: 0 }) },
});
page.setDefaultTimeout(60000);
const t0 = Date.now();
const log = (...a) => console.log(tag || "desk", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const lit = () => page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.waylights." + localStorage.getItem("veyrmarch.char")) ?? "[]"));
const until = async (n) => { if (before) return; for (let i = 0; i < 80 && (await lit()).length < n; i++) await page.waitForTimeout(250); assert.equal((await lit()).length, n); };
const shot = async (name, hour) => {
  await V("renderMin", 1);
  // the world's own clock comes back every few seconds, so the hour is held while the picture is taken
  await page.evaluate((h) => { clearInterval(window.__hour); window.__hour = setInterval(() => window.__veyr.setHour(h), 30); }, hour);
  await settle(3);
  await page.screenshot({ path: join(out, `${tag}${name}.png`), timeout: 120000 });
  await page.evaluate(() => clearInterval(window.__hour));
  const { passes } = await V("excavation");
  await V("renderMin", 24);
  log(name, JSON.stringify(Object.fromEntries(Object.entries(passes).filter(([, v]) => v && typeof v === "object").map(([k, v]) => [k, Object.values(v)]))));
};
const stand = async (x, z, yaw, pitch = 0.22, dist = 5) => { await V("teleport", x, z, "over"); await V("face", yaw, pitch, yaw); if (!first) await V("camDistance", dist); await settle(5); };
try {
  await enter("Waylight");
  log("in play");
  await V("god", true);
  await V("renderMin", 24);
  const gate = WAYLIGHTS[0];
  await stand(1.2, 24, 0.12);
  if (!before) assert.deepEqual(await lit(), [], "every light starts cold");
  await shot("1-gate-cold", 18.6);
  if (!phone && !before) {
    await page.keyboard.down("KeyW");
    try { await until(1); } finally { await page.keyboard.up("KeyW"); }
    log("walked up to the gate light");
  } else await stand(1.8, gate.z - 1.5, 0.3);
  await until(1);
  await settle(45);
  await stand(1.4, gate.z - 3.5, 0.3);
  await shot("2-gate-woken", 18.6);
  for (const [i, w] of WAYLIGHTS.entries()) {
    if (!i) continue;
    await stand(w.x + (w.yaw > 0 ? 1.6 : -1.6), w.z - 1.4, w.yaw > 0 ? -0.4 : 0.4);
    await until(i + 1);
  }
  log("lit", JSON.stringify(await lit()));
  await settle(60);
  await stand(-1.5, 72, Math.PI - 0.12, 0.2, 6);
  await shot("3-way-home-night", 23);
  await stand(1.5, 50, Math.PI, 0.2, 6);
  await shot("4-creek-night", 23);
  await stand(1.2, 27, 0.2);
  await shot("5-gate-noon", 12);
  if (!before && !phone && !first) {
    const kept = await lit();
    await page.waitForTimeout(2500);
    await enter("Waylight");
      await stand(1.2, 27, 0.2);
    assert.deepEqual(await lit(), kept);
    await shot("6-after-reload-night", 23);
  }
  assert.deepEqual(errors, []);
  log("PASS");
} catch (e) {
  await page.screenshot({ path: join(out, `${tag}fail.png`), timeout: 60000 }).catch(() => {});
  log("FAIL", String(e.message).slice(0, 400), errors.slice(0, 4));
  process.exitCode = 1;
} finally { await browser.close(); }
