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
const wolf = async () => (await V("zoneMobs", "mine")).find((m) => m.key === "mn3");
const step = (n) => page.evaluate(async (n) => {
  let timeout;
  try {
    await Promise.race([
      window.__veyr.step(n),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error(`step(${n}) timed out`)), 30000); }),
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

async function at(x, z, yaw) {
  assert.equal((await V("ground", x, z)).blocked, false, "clear cave position");
  await V("face", yaw, 0.57, yaw);
  await V("teleport", x, z, "mine");
}

async function near(distance, first = 0) {
  const { x, z } = await wolf();
  const angles = [Math.PI / 2, -Math.PI / 2, 0, Math.PI];
  for (let i = 0; i < angles.length; i++) {
    const angle = angles[(first + i) % angles.length];
    const px = x + Math.sin(angle) * distance;
    const pz = z + Math.cos(angle) * distance;
    if ((await V("ground", px, pz)).blocked) continue;
    await at(px, pz, angle + Math.PI);
    return angle;
  }
  assert.fail("No clear position around mn3");
}

async function tell() {
  if (["tell", "active"].includes((await wolf()).st)) await step(95);
  await near(2.08);
  for (let frames = 0; frames < 450; frames += 2) {
    const m = await wolf();
    if (m.st === "tell") return;
    if (m.st === "chase") await near(2.08, Math.floor(frames / 120));
    await step(2);
  }
  assert.fail(`No warning from mn3: ${JSON.stringify(await wolf())}`);
}

async function originalWarning(name) {
  await tell();
  await step(24);
  assert.equal((await wolf()).st, "tell", "original short warning is visible");
  await shot(name);
  await step(18);
  assert.notEqual((await wolf()).st, "tell", "original warning has ended after 42 frames");
}

async function touchDown(name) {
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert.ok(box, `touch ${name} is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
}
const touchUp = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

async function guard(frames) {
  if (mobile) await touchDown("Block"); else await page.keyboard.down("KeyF");
  try { await step(frames); }
  finally { if (mobile) await touchUp(); else await page.keyboard.up("KeyF"); }
}

async function caveSnap() {
  for (let cast = 0; cast < 3; cast++) {
    await tell();
    const start = (await state()).time;
    while ((await wolf()).st === "tell") {
      const elapsed = (await state()).time - start;
      if (elapsed >= 0.87) return;
      await step(Math.max(1, Math.ceil((0.87 - elapsed) * 60)));
    }
  }
  assert.fail("mn3 never showed the long Cave Snap warning");
}

async function waitForRoofFall() {
  await at(OX.mine + 5, 79, 0);
  await V("heal");
  const hp = (await state()).hp;
  for (let i = 0; i < 10 && (await state()).hp === hp; i++) await step(55);
  const collapse = hp - (await state()).hp;
  assert.equal(collapse, 10, "the deep roof still deals 10 damage");
  return collapse;
}

async function defenses() {
  await caveSnap();
  const { x, z } = await wolf();
  const before = await state();
  const forward = Math.atan2(before.x - x, before.z - z);
  let moved = false;
  for (const offset of [1.35, -1.35, 1.9, -1.9, Math.PI]) {
    const angle = forward + offset;
    const px = x + Math.sin(angle) * 1.7;
    const pz = z + Math.cos(angle) * 1.7;
    if ((await V("ground", px, pz)).blocked) continue;
    await at(px, pz, angle + Math.PI);
    moved = true;
    break;
  }
  assert.ok(moved, "one side of the locked cone has clear ground");
  const side = await state();
  const cameraYaw = Math.atan2(x + Math.sin(forward) - side.x, z + Math.cos(forward) - side.z);
  const view = page.getByRole("button", { name: "First-person view", exact: true });
  await view.evaluate((button) => button.click());
  await V("face", cameraYaw, 0.62, cameraYaw);
  await step(4);
  assert.equal((await V("perspective")).atEye, true);
  assert.equal((await wolf()).st, "tell", "the warning persists as the player sidesteps");
  await shot("cave-snap-warning");
  const anchor = (await V("ground", before.x, before.z)).blocked ? side : before;
  const overheadYaw = forward + Math.PI + (mobile ? -0.65 : 0.55);
  await at(anchor.x, anchor.z, overheadYaw);
  await V("camDistance", mobile ? 5.1 : 4.7);
  await view.evaluate((button) => button.click());
  await V("face", overheadYaw, mobile ? 1.45 : 1.28, forward + Math.PI);
  await step(8);
  await shot("cave-snap-warning-pulled-back");
  await V("camDistance", 2.1);
  await at(side.x, side.z, cameraYaw);
  await V("god", false);
  await step(21);
  assert.notEqual((await wolf()).st, "tell", "the attack resolved");
  assert.equal((await state()).hp, before.hp, "inside the radius but outside the locked cone takes no damage");
  await V("god", true);

  await waitForRoofFall();
  await caveSnap();
  await V("heal");
  const hp = (await state()).hp;
  await V("god", false);
  await guard(28);
  const blocked = hp - (await state()).hp;
  assert.equal(blocked, Math.round(22 * 0.6), "bare block takes the reduced Cave Snap hit only");
  await V("god", true);

  await waitForRoofFall();
  await caveSnap();
  await step(11);
  await V("heal");
  const parryHp = (await state()).hp;
  await V("god", false);
  await guard(15);
  assert.equal((await wolf()).st, "stagger", "timed guard parries Cave Snap");
  assert.equal((await state()).hp, parryHp);
  await shot("parry");
  await V("god", true);

  await waitForRoofFall();
  await caveSnap();
  await step(11);
  await V("heal");
  const dodgeHp = (await state()).hp;
  await V("god", false);
  if (mobile) { await touchDown("Dodge"); await touchUp(); } else await page.keyboard.press("Space");
  await step(15);
  assert.equal((await state()).action, "dodge");
  assert.equal((await state()).hp, dodgeHp);
  assert.notEqual((await wolf()).st, "tell", "Cave Snap resolved during the dodge");
  await shot("dodge");
  await V("god", true);
  console.log(`${label}: outside the cone, parry and dodge took 0; block took ${blocked}`);
}

const count = (items, id) => items.reduce((n, stack) => {
  const [item, quantity] = stack.split(":");
  return n + (item === id ? Number(quantity) : 0);
}, 0);

try {
  console.log(`${label}: entering solo`);
  await enter("Lantern Witness");
  console.log(`${label}: loading Lanternvein Mine`);
  await page.evaluate(() => {
    window.__veyr.loadZone("mine").then((ok) => { window.__lanternveinLoaded = ok; });
  });
  await page.waitForFunction(() => window.__lanternveinLoaded === true, null, { timeout: 60000 });
  assert.deepEqual(await wolf(), { key: "mn3", k: "blackwolf", x: OX.mine + 5, z: 80, hp: 80, alive: true, st: "idle" });
  const veins = await V("veins");
  await V("camDistance", 2.1);
  await V("god", true);
  await originalWarning("full-hp-original");
  await near(1.4);
  assert.equal((await V("hitMob", "blackwolf", 40)).dealt, 40);
  assert.equal((await wolf()).hp, 40);
  console.log(`${label}: real mn3 at 40/80 HP`);
  if (baseline) await originalWarning("half-hp-original");
  else await defenses();

  await near(1.4);
  const before = await state();
  const { xp } = await V("progress");
  assert.equal(await V("soloPlace"), true);
  assert.equal((await V("hitMob", "blackwolf", 200)).alive, false);
  assert.equal((await wolf()).alive, false);
  for (let i = 0; i < 90 && (await V("progress")).xp === xp; i++) await step(2);
  assert.equal((await V("progress")).xp - xp, 34, "normal Black Wolf claim awards 34 XP");
  const after = await state();
  const drops = Object.fromEntries(["mat_meat", "mat_hound_hide", "mat_bone"].map((id) => [id, count(after.items, id) - count(before.items, id)]));
  assert.ok(Object.values(drops).every((n) => n === 0 || n === 1));
  assert.deepEqual(await V("veins"), veins, "mining veins remain unchanged");
  assert.deepEqual(after.flags, before.flags, "the wolf does not set a gate flag");
  await shot("claim");

  await V("god", false);
  const collapse = await waitForRoofFall();
  assert.deepEqual(errors, []);
  console.log(`PASS ${label}: mn3 +34 XP; ${JSON.stringify(drops)}; collapse dealt ${collapse}`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser.close();
}
