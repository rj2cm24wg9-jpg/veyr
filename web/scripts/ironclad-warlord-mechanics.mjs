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
const warlord = async () => (await V("zoneMobs", "over")).find((m) => m.key === "wl1");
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
const faceWarlord = async () => {
  const m = await warlord();
  const p = await state();
  const yaw = Math.atan2(m.x - p.x, m.z - p.z);
  await V("face", yaw, 0.43, yaw);
};
const place = async (distance) => {
  const m = await warlord();
  for (const [dx, dz] of [[-1, 0], [0, 1], [0, -1], [1, 0]]) {
    const x = m.x + dx * distance;
    const z = m.z + dz * distance;
    if ((await V("ground", x, z)).blocked) continue;
    await V("teleport", x, z, "over");
    await faceWarlord();
    return;
  }
  assert.fail("No clear ground near the real Warlord spawn");
};
const waitForTell = () => page.evaluate(async () => {
  const game = window.__veyr;
  for (let i = 0; i < 360; i += 2) {
    if (game.zoneMobs("over").find((m) => m.key === "wl1").st === "tell") return;
    await game.step(2);
  }
  throw new Error("No Warlord tell");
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
const sweep = async () => {
  await place(3.3);
  for (let i = 0; i < 3; i++) {
    await waitForTell();
    await step(62);
    if ((await warlord()).st === "tell") return;
  }
  assert.fail("No 1.4 s Warlord sweep tell below half HP");
};

try {
  console.log(`${label}: entering solo`);
  await h.enter("Ironclad Warlord");
  await V("setHour", 11);
  assert.deepEqual(await warlord(), { key: "wl1", k: "warlord", x: -52, z: 102, hp: 300, alive: true, st: "idle" });
  await place(2.7);
  await V("camDistance", 8);
  // Isolate the real elite from camp interference without changing the spawn table.
  for (let i = 0; i < 3; i++) assert.equal((await V("hitMob", "goblin", 500)).alive, false);
  assert.equal((await V("hitMob", "redcap", 500)).alive, false);
  await waitForTell();
  await step(23);
  assert.equal((await warlord()).st, "tell");
  await shot("opening-warning");
  const openingHp = (await state()).hp;
  await place(7);
  await step(60);
  assert.equal((await state()).hp, openingHp, "backing away avoids the opening attack");

  await place(2.7);
  assert.ok((await V("hitMob", "warlord", 151)).dealt > 0);
  const phaseHp = (await warlord()).hp;
  assert.ok(phaseHp > 0 && phaseHp <= 150, `below half HP: ${phaseHp}`);
  if (baseline) {
    await waitForTell();
    await step(23);
    await shot("half-hp-warning");
    await step(40);
    assert.notEqual((await warlord()).st, "tell", "main retains its short opening tells below half HP");
  } else {
    await sweep();
    await shot("half-hp-warning");
    const edgeHp = (await state()).hp;
    await place(3.85);
    await step(45);
    assert.equal((await state()).hp, edgeHp, "outside the visible sweep but within the generic circle padding: no hit");

    await sweep();
    await place(3.55);
    const blockHp = (await state()).hp;
    await guard(35);
    const blocked = blockHp - (await state()).hp;
    assert.ok(blocked > 0 && blocked < 30, `inside the marked edge: early guard reduces 30 raw damage, got ${blocked}`);
    await shot("guard");

    await sweep();
    await place(2.7);
    await step(16);
    assert.equal((await warlord()).st, "tell");
    const parryHp = (await state()).hp;
    await guard(15);
    assert.equal((await warlord()).st, "stagger", "late guard parries the sweep");
    assert.equal((await state()).hp, parryHp);
    await shot("parry");

    await sweep();
    await place(2.7);
    await step(18);
    assert.equal((await warlord()).st, "tell");
    const dodgeHp = (await state()).hp;
    if (touch) {
      await touchAt("Dodge");
      await release();
    } else await page.keyboard.press("Space");
    await step(14);
    assert.equal((await state()).action, "dodge");
    assert.equal((await state()).hp, dodgeHp, "timed dodge avoids sweep damage");
    await shot("dodge");
    console.log(`${label}: sweep edge respected; block took ${blocked}, parry and dodge took 0`);
  }

  await place(2.7);
  assert.equal(await V("soloPlace"), true);
  const before = await state();
  assert.equal((await V("hitMob", "warlord", 500)).alive, false);
  for (let i = 0; i < 100 && count(await state(), "coin_crown") === count(before, "coin_crown"); i++) await step(3);
  const after = await state();
  const gained = (id) => count(after, id) - count(before, id);
  assert.equal(gained("coin_crown"), 60);
  assert.equal(gained("mat_iron"), 2);
  for (const id of ["mat_steel", "cons_draught"]) assert.ok([0, 1].includes(gained(id)), `unexpected ${id} delta`);
  await shot("existing-reward");
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${label}: wl1 defeated; +60 Crowns, +2 iron, steel +${gained("mat_steel")}, draught +${gained("cons_draught")}`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await h.browser.close();
}
