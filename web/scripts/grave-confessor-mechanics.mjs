import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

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
const state = () => V("state");
const confessor = async () => (await V("zoneMobs", "waste")).find((m) => m.key === "wgc");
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
const load = async (zone) => {
  await page.evaluate((z) => {
    window.__confessorZoneLoaded = null;
    window.__veyr.loadZone(z).then((ok) => { window.__confessorZoneLoaded = ok; });
  }, zone);
  await page.waitForFunction(() => window.__confessorZoneLoaded !== null);
  assert.equal(await page.evaluate(() => window.__confessorZoneLoaded), true);
};
const place = async (side = 0) => {
  const m = await confessor();
  const x = m.x + side;
  const z = m.z - 6;
  assert.equal((await V("ground", x, z)).blocked, false, "clear approach ground");
  await V("teleport", x, z, "waste");
  const yaw = Math.atan2(-side, 6);
  await V("face", yaw, 0.38, yaw);
};
const waitForTell = () => page.evaluate(async () => {
  const game = window.__veyr;
  for (let i = 0; i < 360; i += 2) {
    if (game.zoneMobs("waste").find((m) => m.key === "wgc").st === "tell") return;
    await game.step(2);
  }
  throw new Error("No Confessor tell");
});
const touchAt = async (name) => {
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert.ok(box, `touch ${name} is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
};
const release = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
const guard = async (frames) => {
  if (touch) await touchAt("Block");
  else await page.keyboard.down("KeyF");
  try { await step(frames); }
  finally {
    if (touch) await release();
    else await page.keyboard.up("KeyF");
  }
};
const verdict = async () => {
  await place();
  await waitForTell();
  await step(63);
  assert.equal((await confessor()).st, "tell", "verdict warns longer than absolution and has locked its direction");
};

try {
  console.log(`${label}: entering solo`);
  await h.enter("Grave Confessor");
  console.log(`${label}: loading the Wasteland`);
  await load("waste");
  await V("setHour", 11);
  assert.deepEqual(await confessor(), { key: "wgc", k: "grave_confessor", x: OX.waste, z: 124, hp: 1100, alive: true, st: "idle" });
  await place();
  await V("camDistance", 8);
  assert.match((await V("travel", "waste_citadel")).shut, /will not open while the Grave Confessor/);
  await V("press", "close");
  assert.equal((await state()).mode, "play");
  assert.equal(await V("soloPlace"), true);
  for (let i = 0; i < 2; i++) assert.equal((await V("hitMob", "undead_knight", 1000)).alive, false);
  await waitForTell();
  await step(34);
  assert.equal((await confessor()).st, "tell");
  await shot("opening-absolution");
  const openingHp = (await state()).hp;
  await place(4.5);
  await step(120);
  assert.equal((await state()).hp, openingHp, "moving outside the locked absolution circle avoids it");

  await place();
  assert.ok((await V("hitMob", "grave_confessor", 551)).dealt > 0);
  const phaseHp = (await confessor()).hp;
  assert.ok(phaseHp > 0 && phaseHp <= 550, `below half HP: ${phaseHp}`);
  if (baseline) {
    await waitForTell();
    await step(34);
    assert.equal((await confessor()).st, "tell");
    await shot("half-hp-warning");
    await place(4.5);
    await step(30);
    assert.notEqual((await confessor()).st, "tell", "main retains absolution below half HP");
  } else {
    await verdict();
    await shot("half-hp-warning");
    const edgeHp = (await state()).hp;
    await place(3.2);
    await step(135);
    assert.equal((await state()).hp, edgeHp, "sidestepping the locked line avoids it");

    await verdict();
    const blockHp = (await state()).hp;
    await guard(38);
    const blocked = blockHp - (await state()).hp;
    assert.ok(blocked > 0 && blocked < 46, `early block in the line reduces 46 raw damage, got ${blocked}`);
    await shot("guard");
    await step(108);

    await verdict();
    await step(17);
    assert.equal((await confessor()).st, "tell");
    const parryHp = (await state()).hp;
    await guard(16);
    assert.equal((await confessor()).st, "stagger", "timed guard parries verdict");
    assert.equal((await state()).hp, parryHp);
    await shot("parry");
    await step(28);

    await verdict();
    await step(19);
    assert.equal((await confessor()).st, "tell");
    const dodgeHp = (await state()).hp;
    if (touch) {
      await touchAt("Dodge");
      await release();
    } else await page.keyboard.press("Space");
    await step(16);
    assert.equal((await state()).action, "dodge");
    assert.equal((await state()).hp, dodgeHp, "timed dodge avoids verdict while rolling down the line");
    await shot("dodge");
    console.log(`${label}: sidestep took 0, block took ${blocked}, parry and dodge took 0`);
  }

  await place();
  assert.equal(await V("soloPlace"), true);
  const before = await state();
  assert.equal((await V("hitMob", "grave_confessor", 2000)).alive, false);
  for (let i = 0; i < 100 && count(await state(), "coin_crown") === count(before, "coin_crown"); i++) await step(3);
  const after = await state();
  for (const [id, n] of [["coin_crown", 220], ["mat_grave_iron", 3], ["mat_grave_dust", 5], ["cons_last_rites", 2]]) {
    assert.equal(count(after, id) - count(before, id), n, `authoritative payout: ${id}`);
  }
  await shot("existing-reward");
  await load("citadel");
  await V("teleport", OX.waste, 140, "waste");
  assert.deepEqual(await V("travel", "waste_citadel"), { open: true, shut: null });
  await step(42);
  assert.equal((await state()).zone, "citadel");
  await shot("citadel-entry");
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${label}: wgc defeated; +220 Crowns, +3 grave iron, +5 grave dust, +2 Last Rites; entered Citadel`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await h.browser.close();
}
