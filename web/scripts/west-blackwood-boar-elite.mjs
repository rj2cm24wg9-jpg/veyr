import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const out = arg("out", "");
assert.ok(out, "Pass --out with a directory outside the worktree");
mkdirSync(out, { recursive: true });
const touch = process.argv.includes("--mobile");
const device = touch ? "mobile" : "desktop";
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: touch ? 700 : 960, height: touch ? 390 : 540,
  seed: 23, touch, serviceWorkers: "block",
  query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const { page, V } = h;
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
const step = (frames) => V("step", frames);
const boar = async () => (await V("zoneMobs", "hunt")).find((m) => m.key === "hb3");
const mark = async (id) => (await V("progress")).marks.find((m) => m.id === id).have;

async function withInput(key, action) {
  if (cdp) {
    const name = key === "Space" ? "Dodge" : "Block";
    const box = await page.getByRole("button", { name, exact: true }).boundingBox();
    assert.ok(box, `${name} control is visible`);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
  } else await page.keyboard.down(key);
  try { await action(); }
  finally {
    if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    else await page.keyboard.up(key);
  }
}

async function clearAxis({ x, z }) {
  return page.evaluate(({ x, z }) => {
    const { ground } = window.__veyr;
    const floor = ground(x, z).y;
    const candidates = [];
    for (const sign of [1, -1]) {
      for (const tilt of [0, -0.15, 0.15, -0.3, 0.3, -0.45, 0.45]) {
        const dx = Math.sin(tilt), dz = sign * Math.cos(tilt);
        let rise = -Infinity;
        let blocked = false;
        for (let along = 0.5; along <= 8; along += 0.5) {
          for (const across of [-0.9, 0, 0.9]) {
            const point = ground(x + dx * along + dz * across, z + dz * along - dx * across);
            rise = Math.max(rise, point.y - floor);
            blocked ||= point.blocked;
          }
        }
        if (!blocked) candidates.push({ dx, dz, rise });
      }
    }
    return candidates.sort((a, b) => a.rise - b.rise)[0];
  }, { x, z });
}

async function place(mob, axis, along, across = 0) {
  await V("teleport", mob.x + axis.dx * along + axis.dz * across, mob.z + axis.dz * along - axis.dx * across, "hunt");
  const facing = Math.atan2(-axis.dx, -axis.dz);
  await V("face", facing, 0.65);
}

async function untilTell(axis, anchor) {
  for (let frame = 0; frame <= 360; frame += 3) {
    const mob = await boar();
    if (mob.st === "tell") return mob;
    if (frame < 360) {
      await place(anchor ?? mob, axis, 5.5);
      if (anchor) assert.equal(await V("fixtureMobPosition", anchor.key, anchor.x, anchor.z), true);
      await step(3);
    }
  }
  assert.fail(`expected charge windup: ${JSON.stringify(await boar())}`);
}

async function shot(name, mob, axis) {
  await place(mob, axis, 5.5, 2.1);
  await step(1);
  assert.equal((await boar()).st, "tell");
  const upYaw = Math.atan2(axis.dz, -axis.dx);
  assert.equal(await V(
    "captureOverhead", mob.x + 4 * axis.dx, mob.z + 4 * axis.dz,
    touch ? -0.093 : 0, touch ? 0.087 : 0, upYaw, touch ? 6.4 : 6,
  ), true);
  await page.screenshot({
    path: join(out, `${device}-${name}.png`), timeout: 90000,
    style: ".vm-tip, .vm-toast, .vm-prompt, .vm-place { visibility: hidden }",
  });
}

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("West Blackwood Boar");
  console.log(`${device}: loading Blackwood`);
  await V("loadZone", "hunt");
  const spawn = await boar();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["boar", OX.hunt - 70, 60, 70]);
  await V("setHour", 12);
  const openingAxis = await clearAxis(spawn);
  assert.ok(openingAxis, "open ground for the opening charge");
  console.log(`${device}: verified hb3 spawn; awaiting the opening charge`);
  const opening = await untilTell(openingAxis);
  await step(39);
  assert.equal((await boar()).st, "tell", "the orange 0.80 s charge is still winding up");
  await shot("phase-one-charge", opening, openingAxis);
  const hp = (await V("state")).hp;
  const parries = await mark("hand");
  await withInput("KeyF", async () => {
    await place(opening, openingAxis, 1.05);
    await step(12);
  });
  assert.equal((await boar()).st, "stagger", "the original charge was parried");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), parries + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);

  const blocking = await untilTell(openingAxis);
  const beforeBlock = (await V("state")).hp;
  await withInput("KeyF", async () => {
    await step(40);
    assert.equal((await boar()).st, "tell");
    await place(blocking, openingAxis, 1.05);
    await step(15);
  });
  const lost = beforeBlock - (await V("state")).hp;
  assert.equal((await boar()).st, "active", "the original charge is active");
  assert.ok(lost > 0 && lost < 14, `held guard reduces the charge's 14 damage (lost ${lost})`);
  assert.equal(await mark("hand"), parries + 1, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);
  await step(42);
  const recovering = await boar();
  assert.equal(recovering.st, "recover", "set the phase between attacks");
  await place(spawn, openingAxis, 0.5);
  assert.equal(await V("fixtureMobPosition", spawn.key, spawn.x, spawn.z), true);
  await V("heal");
  assert.equal((await V("hitMob", "boar", 36)).dealt, 36);
  assert.equal((await boar()).hp, 34);

  const proposed = await untilTell(openingAxis, spawn);
  await step(61);
  assert.equal((await boar()).st, "tell", "the violet charge winds up past the original impact");
  await shot("phase-two-charge", proposed, openingAxis);
  await step(2);
  assert.equal((await boar()).st, "tell", "the violet charge is still winding up before 1.15 s");
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await V("face", Math.atan2(openingAxis.dz, -openingAxis.dx), 0.65);
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await V("teleport", proposed.x + openingAxis.dx * 0.8, proposed.z + openingAxis.dz * 0.8, "hunt");
    await step(10);
  });
  assert.equal((await boar()).st, "active", "the violet charge commits after its longer tell");
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine charge dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} West Blackwood Boar PROPOSAL`);
} finally {
  await h.browser.close();
}
