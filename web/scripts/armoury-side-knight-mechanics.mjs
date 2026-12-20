import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname));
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
const foe = async (key) => (await V("zoneMobs", "keep")).find((m) => m.key === key);
const step = (n) => V("step", n);
const blocked = async (x, z) => (await V("ground", x, z)).blocked;
async function crossesArmouryDoor() {
  await V("teleport", OX.keep + 18.8, 40, "keep");
  await V("face", Math.PI / 2, 0.5);
  await page.keyboard.down("KeyW");
  try { await step(65); }
  finally { await page.keyboard.up("KeyW"); }
  const p = await state();
  assert.ok(Math.abs(p.z - 40) < 0.4, "walked straight at the armoury door");
  return p.x > OX.keep + 21;
}
const shot = async (name) => {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: false });
  writeFileSync(join(out, `${label}-${name}.png`), Buffer.from(data, "base64"));
};

async function near(key, distance, yaw = 0) {
  const { x, z } = await foe(key);
  const px = x - Math.sin(yaw) * distance;
  const pz = z - Math.cos(yaw) * distance;
  assert.equal(await blocked(px, pz), false, `clear position by ${key} at ${px},${pz}`);
  await V("teleport", px, pz, "keep");
  await V("face", yaw, 0.65, yaw);
}

async function tell(long, yaw = 0) {
  for (let cast = 0; cast < 4; cast++) {
    if (["tell", "active"].includes((await foe("kk2")).st)) await step(115);
    await near("kk2", 3.42, yaw);
    for (let i = 0; i < 160 && (await foe("kk2")).st !== "tell"; i++) await step(3);
    assert.equal((await foe("kk2")).st, "tell");
    await step(28);
    assert.equal((await foe("kk2")).st, "tell");
    if (!long) await shot("original-warning");
    await step(32);
    if (!long) {
      assert.notEqual((await foe("kk2")).st, "tell", "original warning resolves before one second");
      return;
    }
    if ((await foe("kk2")).st === "tell") return;
    await step(90);
  }
  assert.fail("No long Anvil Drop warning");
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

async function defenses() {
  await V("heal");
  const hp = (await state()).hp;
  await near("kk2", 1.2);
  await V("god", false);
  await step(35);
  assert.equal((await state()).hp, hp, "the near-side gap stays safe");
  await V("god", true);
  await step(115);

  await tell(true);
  await V("god", false);
  await guard(36);
  const damage = hp - (await state()).hp;
  assert.ok(damage > 0 && damage < 34, `block reduced 34 damage to ${damage}`);
  await V("god", true);
  await step(115);

  await tell(true);
  await step(16);
  await V("god", false);
  const parryHp = (await state()).hp;
  await guard(20);
  assert.equal((await foe("kk2")).st, "stagger", "timed guard parries Anvil Drop");
  assert.equal((await state()).hp, parryHp);
  await V("god", true);
  await step(115);

  await tell(true);
  await step(17);
  await V("god", false);
  const dodgeHp = (await state()).hp;
  if (mobile) { await touchDown("Dodge"); await touchUp(); } else await page.keyboard.press("Space");
  await step(16);
  assert.equal((await state()).action, "dodge");
  assert.equal((await state()).hp, dodgeHp);
  assert.notEqual((await foe("kk2")).st, "tell", "the strike resolved during the dodge");
  await V("god", true);
  for (let i = 0; i < 24 && (await state()).action === "dodge"; i++) await step(3);
  assert.equal((await state()).action, "none", "dodge finished before leaving the combat setup");
  console.log(`${label}: gap, parry and dodge took 0; block took ${damage}`);
}

async function captureWarning() {
  await tell(true, -Math.PI / 2);
  const { x, z } = await foe("kk2");
  assert.equal(await blocked(x + 2.1, z + 2.4), false, "clear camera position inside the armoury");
  await V("camDistance", 5.3);
  await V("face", Math.atan2(-0.55, -2.4), 0.8);
  await V("teleport", x + 2.1, z + 2.4, "keep");
  await step(10);
  assert.equal((await foe("kk2")).st, "tell", "captured the locked Anvil Drop warning");
  await shot("anvil-drop-pulled-back");
}

const count = (items, id) => items.reduce((sum, stack) => {
  const [name, qty] = stack.split(":");
  return sum + (name === id ? Number(qty) : 0);
}, 0);

async function claim(key) {
  await near(key, 1.2);
  const before = (await state()).items;
  assert.equal(await V("soloPlace"), true);
  assert.equal((await V("hitMob", "keep_knight", 2000)).alive, false);
  assert.equal((await foe(key)).alive, false);
  await page.waitForFunction((minimum) => window.__veyr.state().items.reduce((sum, stack) =>
    sum + (stack.startsWith("coin_crown:") ? Number(stack.split(":")[1]) : 0), 0) >= minimum,
  count(before, "coin_crown") + 40, { timeout: 45000 });
  const after = (await state()).items;
  const delta = (id) => count(after, id) - count(before, id);
  assert.equal(delta("coin_crown"), 40);
  const black = delta("mat_black_iron");
  const steel = delta("mat_steel");
  assert.ok([0, 2].includes(black) && [0, 1].includes(steel));
  return `${key} +40 Crowns, Black Iron +${black}, Steel +${steel}`;
}

try {
  console.log(`${label}: entering solo`);
  await enter("Armoury Witness");
  assert.equal(await V("loadZone", "keep"), true);
  console.log(`${label}: Keep loaded`);
  for (const [key, x, z] of [["kk1", -24, 40], ["kk2", 24, 40], ["kk3", -6, 92], ["kk4", 6, 96]]) {
    assert.deepEqual(await foe(key), { key, k: "keep_knight", x: OX.keep + x, z, hp: 260, alive: true, st: "idle" });
  }
  await V("god", true);
  await V("camDistance", 6.5);
  assert.equal(await crossesArmouryDoor(), false, "initial armoury door blocks movement");
  await tell(false);
  await step(100);
  await near("kk2", 1.2);
  assert.ok((await V("hitMob", "keep_knight", 130)).dealt > 0);
  const wounded = await foe("kk2");
  assert.ok(wounded.alive && wounded.hp <= 130, `kk2 reached phase threshold: ${wounded.hp}`);
  await tell(!baseline);
  if (!baseline) {
    await defenses();
    await captureWarning();
  }
  const sideLoot = await claim("kk2");
  assert.equal((await foe("kk1")).alive, true);
  assert.match(String(await V("setWorldFlag", "armoury")), /^refused:/, "kk2 does not satisfy the server gate");
  assert.equal(await crossesArmouryDoor(), false, "armoury remains blocked after kk2");
  const captainLoot = await claim("kk1");
  await V("teleport", OX.keep + 18.8, 40, "keep");
  await V("face", Math.PI / 2, 0.5);
  await step(3);
  await page.keyboard.press("KeyE");
  await step(3);
  assert.equal(await V("setWorldFlag", "armoury"), true, "kk1 satisfies the server gate");
  assert.equal(await crossesArmouryDoor(), true, "armoury is passable after kk1 and the flag request");
  assert.deepEqual(errors, []);
  console.log(`PASS ${label}: ${sideLoot}; ${captainLoot}; armoury requires kk1`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser.close();
}
