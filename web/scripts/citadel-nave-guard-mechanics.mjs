import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "");
assert.ok(out, "Pass --out with an evidence directory");
mkdirSync(out, { recursive: true });
const mobile = process.argv.includes("--mobile");
const baseline = process.argv.includes("--baseline");
const label = `${baseline ? "baseline" : "branch"}-${mobile ? "mobile" : "desktop"}`;
const { browser, ctx, page, V, enter, errors } = await open({
  url, width: mobile ? 844 : 1280, height: mobile ? 390 : 720, touch: mobile,
  dpr: 0.65, seed: 29, serviceWorkers: "block", query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const cdp = await ctx.newCDPSession(page);
const state = () => V("state");
const foe = async (key) => (await V("zoneMobs", "citadel")).find((m) => m.key === key);
const step = (n) => page.evaluate(async (n) => {
  const v = window.__veyr;
  let timeout;
  try {
    await Promise.race([
      v.step(n),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error(
        `step(${n}) timed out in ${v.state().mode} at HP ${v.state().hp}`,
      )), 30000); }),
    ]);
  } finally { clearTimeout(timeout); }
}, n);

async function shot(name) {
  let timeout;
  try {
    const { data } = await Promise.race([
      cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: false }),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error(`Screenshot timed out: ${name}`)), 30000); }),
    ]);
    writeFileSync(join(out, `${label}-${name}.png`), Buffer.from(data, "base64"));
  } finally { clearTimeout(timeout); }
}

async function at(x, z) {
  assert.equal((await V("ground", x, z)).blocked, false, "clear position in the nave");
  await V("teleport", x, z, "citadel");
  await V("face", 0, 0.48, 0);
}

async function near(key, distance) {
  const { x, z } = await foe(key);
  await at(x, z - distance);
}

async function waitTell(key) {
  for (let frame = 0; frame < 510; frame += 3) {
    if ((await foe(key)).st === "tell") return;
    await step(3);
  }
  assert.fail(`No tell: ${key}; ${JSON.stringify(await foe(key))}`);
}

async function tell(key, long) {
  for (let cast = 0; cast < 4; cast++) {
    if (["tell", "active"].includes((await foe(key)).st)) await step(110);
    await near(key, 3.55);
    await waitTell(key);
    await step(30);
    assert.equal((await foe(key)).st, "tell");
    if (!long) {
      await shot(`${key}-original-cleave`);
      await step(33);
      assert.notEqual((await foe(key)).st, "tell", `${key} uses the short original warning`);
      return;
    }
    await step(33);
    if ((await foe(key)).st === "tell") return;
    await step(85);
  }
  assert.fail(`No long Ward Pulse warning: ${key}`);
}

async function wound(key) {
  await near(key, 1.4);
  assert.ok((await V("hitMob", "undead_knight", 320)).dealt > 0);
  const m = await foe(key);
  assert.ok(m.alive && m.hp <= 190, `${key} is wounded but alive`);
}

const touchDown = async (name) => {
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert.ok(box, `touch ${name} is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
};
const touchUp = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
async function guard(frames) {
  if (mobile) await touchDown("Block"); else await page.keyboard.down("KeyF");
  try { await step(frames); }
  finally { if (mobile) await touchUp(); else await page.keyboard.up("KeyF"); }
}

async function defenses(key) {
  await near(key, 3.85);
  await V("heal");
  await V("god", false);
  const hp = (await state()).hp;
  await step(38);
  assert.equal((await state()).hp, hp, "just beyond the 3.7 m ring takes no damage");
  await V("god", true);
  await step(115);

  await tell(key, true);
  await near(key, 3.3);
  await V("god", false);
  await guard(38);
  const blocked = hp - (await state()).hp;
  assert.ok(blocked > 0 && blocked < 42, `block reduces 42 raw damage, got ${blocked}`);
  await V("god", true);
  await step(115);

  await tell(key, true);
  await step(14);
  await near(key, 3.3);
  await V("god", false);
  const parryHp = (await state()).hp;
  await guard(20);
  assert.equal((await foe(key)).st, "stagger", "timed block parries Ward Pulse");
  assert.equal((await state()).hp, parryHp);
  await shot("parry");
  await V("god", true);
  await step(115);

  await tell(key, true);
  await step(16);
  await near(key, 3.3);
  await V("god", false);
  const dodgeHp = (await state()).hp;
  if (mobile) { await touchDown("Dodge"); await touchUp(); } else await page.keyboard.press("Space");
  await step(16);
  assert.equal((await state()).action, "dodge");
  assert.equal((await state()).hp, dodgeHp);
  assert.notEqual((await foe(key)).st, "tell", "the pulse resolved during the dodge");
  await shot("dodge");
  await V("god", true);
  console.log(`${label}: beyond the ring, parry and dodge took 0; block took ${blocked}`);
}

const count = (items, id) => items.reduce((n, stack) => {
  const [item, quantity] = stack.split(":");
  return n + (item === id ? Number(quantity) : 0);
}, 0);

async function claim(key) {
  await near(key, 1.4);
  const before = (await state()).items;
  assert.equal(await V("soloPlace"), true);
  assert.equal((await V("hitMob", "undead_knight", 2000)).alive, false);
  assert.equal((await foe(key)).alive, false);
  await page.waitForFunction((minimum) => window.__veyr.state().items.reduce((n, stack) =>
    n + (stack.startsWith("coin_crown:") ? Number(stack.split(":")[1]) : 0), 0) >= minimum,
  count(before, "coin_crown") + 50, { timeout: 45000 });
  const after = (await state()).items;
  const delta = (id) => count(after, id) - count(before, id);
  assert.equal(delta("coin_crown"), 50);
  const grave = delta("mat_grave_iron");
  const black = delta("mat_black_iron");
  assert.ok([0, 1].includes(grave) && [0, 1].includes(black));
  await step(3);
  await shot(`${key}-loot`);
  return `${key} +50 Crowns, Grave Iron +${grave}, Black Iron +${black}`;
}

try {
  console.log(`${label}: entering solo`);
  await enter("Nave Witness");
  await page.evaluate(() => {
    window.__veyr.loadZone("citadel").then((ok) => { window.__naveZoneLoaded = ok; });
  });
  await page.waitForFunction(() => window.__naveZoneLoaded === true);
  for (const [key, x, z] of [["ck1", -6, 40], ["ck2", 6, 42], ["ck3", -6, 88], ["ck4", 6, 90]]) {
    assert.deepEqual(await foe(key), { key, k: "undead_knight", x: OX.citadel + x, z, hp: 380, alive: true, st: "idle" });
  }
  await V("camDistance", 8);
  await V("god", true);
  await tell("ck3", false);
  await step(120);
  await wound("ck3");
  assert.equal((await foe("ck4")).hp, 380);
  await tell("ck4", false);
  await step(120);
  await tell("ck3", !baseline);
  if (!baseline) {
    await shot("ck3-ward-pulse");
    await defenses("ck3");
  }
  await step(120);
  await wound("ck4");
  await tell("ck4", !baseline);
  if (!baseline) await shot("ck4-ward-pulse");
  await step(120);
  console.log(`${label}: both real knights exercised`);

  await at(OX.citadel, 94);
  assert.equal((await V("bossState", "grave_king")).st, "dormant");
  await page.keyboard.down("KeyW");
  try { await step(80); }
  finally { await page.keyboard.up("KeyW"); }
  const arena = await state();
  assert.ok(arena.z > 97.5 && arena.zone === "citadel", "walked into the arena");
  const king = await V("bossState", "grave_king");
  assert.ok(king.hp > 0 && king.st !== "dormant", "the real Grave King wakes on arena entry");
  assert.ok((await foe("ck3")).alive && (await foe("ck4")).alive, "arena is accessible with both knights alive");
  await shot("grave-king-arena");

  const first = await claim("ck3");
  const second = await claim("ck4");
  assert.deepEqual(errors, []);
  console.log(`PASS ${label}: ${first}; ${second}; Grave King woke with both knights alive`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser.close();
}
