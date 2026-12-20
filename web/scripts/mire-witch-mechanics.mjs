import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
assert.ok(out, "Pass --out with an evidence directory");
mkdirSync(out, { recursive: true });
const touch = process.argv.includes("--mobile");
const baseline = process.argv.includes("--baseline");
const label = `${baseline ? "baseline" : "branch"}-${touch ? "mobile" : "desktop"}`;
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width: touch ? 844 : 1280, height: touch ? 390 : 720,
  dpr: Number(arg("dpr", "1")), seed: 23, touch, serviceWorkers: "block", query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const { ctx, page, V } = h;
const cdp = await ctx.newCDPSession(page);
const step = (n) => V("step", n);
const witch = async () => (await V("zoneMobs", "mire")).find((m) => m.key === "mw1");
const state = () => V("state");
const count = (s, id) => s.items.reduce((n, s) => {
  const [item, quantity] = s.split(":");
  return n + (item === id ? Number(quantity) : 0);
}, 0);
const shot = async (name) => {
  let timer;
  try {
    const { data } = await Promise.race([
      cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: false }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Screenshot timed out: ${name}`)), 30000); }),
    ]);
    writeFileSync(join(out, `${label}-${name}.png`), Buffer.from(data, "base64"));
  } finally {
    clearTimeout(timer);
  }
};
const faceWitch = async () => {
  const [m, p] = await Promise.all([witch(), state()]);
  const yaw = Math.atan2(m.x - p.x, m.z - p.z);
  await V("face", yaw, 0.34, yaw);
};
const tell = async () => {
  for (let i = 0; i < 200; i++) {
    if ((await witch()).st === "tell") return;
    await step(2);
  }
  assert.fail(`No Mire Witch tell: ${JSON.stringify(await witch())}`);
};
const place = async (m, distance) => {
  const spots = [[m.x, m.z - distance], [m.x - distance, m.z], [m.x, m.z + distance], [m.x + distance, m.z]];
  for (const [x, z] of spots) {
    if ((await V("ground", x, z)).blocked) continue;
    await V("teleport", x, z, "mire");
    await faceWitch();
    return;
  }
  assert.fail("No clear ground near the real Mire Witch spawn");
};
const guard = async (frames) => {
  if (!touch) await page.keyboard.down("KeyF");
  else {
    const box = await page.getByRole("button", { name: "Block", exact: true }).boundingBox();
    assert.ok(box, "touch guard is visible");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
  }
  try { await step(frames); }
  finally {
    if (!touch) await page.keyboard.up("KeyF");
    else await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
};

try {
  console.log(`${label}: entering solo`);
  await h.enter("Mire Witch");
  console.log(`${label}: solo entered, loading Mire`);
  await page.evaluate(() => {
    window.__mireWitchLoad = null;
    void window.__veyr.loadZone("mire").then((ok) => { window.__mireWitchLoad = ok; });
  });
  await page.waitForFunction(() => window.__mireWitchLoad !== null);
  assert.equal(await page.evaluate(() => window.__mireWitchLoad), true);
  await V("setHour", 11);
  const m = await witch();
  assert.equal(m.k, "witch");
  assert.equal(m.hp, 140);
  await place(m, 6);
  await V("camDistance", 7.5);
  assert.equal(await V("soloPlace"), true);
  await tell();
  await step(34);
  assert.equal((await witch()).st, "tell");
  await shot("opening-hex");
  const hp = (await state()).hp;
  await place(await witch(), 10);
  await step(50);
  assert.equal((await state()).hp, hp, "moving beyond the locked circle avoids the opening hex");
  console.log(`${label}: 140 HP real spawn; locked opening hex avoided`);

  await place(await witch(), 6);
  assert.ok((await V("hitMob", "witch", 75)).dealt > 0);
  assert.ok((await witch()).hp <= 70 && (await witch()).hp > 0);
  await tell();
  await step(48);
  assert.equal((await witch()).st, "tell");
  await shot("half-hp-warning");
  await step(24);
  if (baseline) assert.notEqual((await witch()).st, "tell", "main still uses its short hex below half HP");
  else {
    assert.equal((await witch()).st, "tell", "the new pool still warns after the opening hex would have landed");
    await step(8);
    assert.equal((await witch()).st, "tell", "guard must begin before the strike frame");
    await faceWitch();
    const before = (await state()).hp;
    await guard(12);
    assert.equal((await witch()).st, "stagger", "timed guard parries the pool");
    assert.equal((await state()).hp, before, "parry prevents pool damage");
    console.log(`${label}: half-HP pool announced and parried`);
  }

  await place(await witch(), 3);
  await V("soloPlace");
  const before = await state();
  assert.equal((await V("hitMob", "witch", 300)).alive, false);
  for (let i = 0; i < 100 && count(await state(), "coin_crown") === count(before, "coin_crown"); i++) await step(3);
  const after = await state();
  assert.equal(count(after, "coin_crown") - count(before, "coin_crown"), 30, "existing Witch payout through solo RPC");
  await shot("existing-reward");
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${label}: mw1 defeated; +30 Crowns, Widow's Veil delta ${count(after, "herb_widowsveil") - count(before, "herb_widowsveil")}`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await h.browser.close();
}
