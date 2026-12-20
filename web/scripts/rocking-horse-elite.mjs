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
  width: touch ? 390 : 800, height: touch ? 700 : 450,
  seed: 23, touch, serviceWorkers: "block",
  query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const { page, V } = h;
const step = (frames) => V("step", frames);
const horse = async () => (await V("zoneMobs", "castle")).find((m) => m.key === "dh");
const shot = (name) => page.screenshot({ path: join(out, `${device}-${name}.png`), timeout: 90000 });
const mark = async (id) => (await V("progress")).marks.find((m) => m.id === id).have;
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
const withInput = async (key, action) => {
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
};
const place = async (x, z, body) => {
  await V("teleport", x, z, "castle");
  await V("face", body, 0.48, body);
};
const until = async (predicate, label, limit = 180, batch = 3) => {
  for (let elapsed = 0; elapsed <= limit; elapsed += batch) {
    const m = await horse();
    if (predicate(m)) return m;
    if (elapsed + batch <= limit) await step(batch);
  }
  assert.fail(`${label}: ${JSON.stringify(await horse())}`);
};
const cue = () => until((m) => m.st === "tell", "expected a Rocking Horse tell");

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Rocking Horse Proposal");
  await V("loadZone", "castle");
  const spawn = await horse();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["horse", OX.castle, 72, 120]);
  await V("camDistance", 4.5);
  await place(spawn.x, spawn.z - 4.8, 0);
  await cue();
  await step(30);
  assert.equal((await horse()).st, "tell");
  await shot("phase-one-charge");
  console.log(`${device}: original Nursery charge visible`);
  await until((m) => m.st === "active", "original charge starts", 33, 1);
  await until((m) => m.st === "active" && m.z < spawn.z - 1.9, "original charge closes in", 30, 2);
  const parries = await mark("hand");
  const beforeParry = (await V("state")).hp;
  await withInput("KeyF", () => step(11));
  assert.equal((await horse()).st, "stagger", "timed guard parries the charge");
  assert.equal((await V("state")).hp, beforeParry);
  assert.equal(await mark("hand"), parries + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);

  const afterParry = await horse();
  await place(afterParry.x, afterParry.z - 1.8, 0);
  await cue();
  await V("heal");
  const beforeBlock = (await V("state")).hp;
  await withInput("KeyF", () => step(42));
  const blocked = beforeBlock - (await V("state")).hp;
  assert.ok(blocked > 0 && blocked < 12, `held guard reduces the buck's 12 damage (lost ${blocked})`);
  assert.equal(await mark("hand"), parries + 1, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);

  const center = await until((m) => m.st === "chase", "buck recovery ends", 108);
  assert.equal((await V("hitMob", "horse", 60)).dealt, 60);
  await V("heal");
  const wallZ = 81.1;
  await place(spawn.x, wallZ, Math.PI);
  const phaseTwo = await cue();
  assert.equal(phaseTwo.hp, 60);
  assert.ok(wallZ - center.z > 4 && wallZ - center.z < 14);
  await step(39);
  assert.equal((await horse()).st, "tell");
  await shot("phase-two-locked-charge");
  await step(24);
  assert.equal((await horse()).st, "tell", "the blue charge is still telegraphing after the old one-second tell");
  await step(7);
  assert.equal((await horse()).st, "active", "the blue charge commits into the lane");
  await until((m) => m.st === "active" && m.z >= wallZ - 2.25, "locked charge approaches the wall", 59, 1);
  await V("face", Math.PI, 0.48, Math.PI / 2);
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await step(12);
  });
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine charge dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  const impact = await until((m) => m.st === "recover", "wall interrupts the active charge", 12, 1);
  assert.ok(impact.z > 79 && impact.z < wallZ, `horse stopped at the painted door (z=${impact.z})`);
  await shot("wall-recovery");
  assert.equal((await V("hitMob", "horse", 20)).dealt, 27, "wall recovery applies the existing 35% punish bonus");
  console.log(`${device}: wall recovery confirmed; 20 damage became 27`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Rocking Horse PROPOSAL`);
} finally {
  await h.browser.close();
}
