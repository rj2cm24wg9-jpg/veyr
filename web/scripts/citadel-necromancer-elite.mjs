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
const step = (frames) => V("step", frames);
const mob = async (key = "cn1") => (await V("zoneMobs", "citadel")).find((m) => m.key === key);
const mark = async (id) => (await V("progress")).marks.find((m) => m.id === id).have;
const shot = (name) => page.screenshot({
  path: join(out, `${device}-${name}.png`),
  timeout: 90000,
  ...(touch ? { style: ".vm-tip { visibility: hidden }" } : {}),
});
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
const facing = -Math.PI / 2;
const face = (body = facing) => V("face", facing - 0.28, 0.83, body);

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
async function place(m, distance) {
  await face();
  await V("teleport", m.x + distance, m.z, "citadel");
}
async function until(state, { distance, limit = 330 } = {}) {
  for (let frame = 0; frame <= limit; frame += 3) {
    const m = await mob();
    if (m.st === state) return m;
    if (frame < limit) {
      if (distance !== undefined) await place(m, distance);
      await step(3);
    }
  }
  assert.fail(`expected ${state}: ${JSON.stringify(await mob())}`);
}

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Citadel Caster");
  await V("loadZone", "citadel");
  const spawn = await mob();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["necromancer", OX.citadel, 78, 260]);
  for (const key of ["ck3", "ck4", "cz1", "cz2", "cg1", "cg2"]) {
    const neighbor = await mob(key);
    await place(neighbor, 0.8);
    assert.equal((await V("hitMob", neighbor.k, 1000)).alive, false);
    assert.equal((await mob(key)).alive, false, `isolate the Citadel caster from ${key}`);
  }
  await V("camDistance", touch ? 7.6 : 6.4);
  await place(spawn, 1.4);

  const claw = await until("tell", { distance: 1.4 });
  await step(19);
  assert.equal((await mob()).st, "tell", "the original 0.45 s claw is still winding up");
  const hp = (await V("state")).hp;
  const parries = await mark("hand");
  await withInput("KeyF", async () => {
    await place(claw, 1.25);
    await step(12);
  });
  assert.equal((await mob()).st, "stagger", "the close-range claw was parried");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), parries + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);

  await place(await mob(), 4.8);
  await until("tell", { distance: 4.8 });
  await step(28);
  assert.equal((await mob()).st, "tell");
  await shot("phase-one-soulfire");
  const beforeBlock = (await V("state")).hp;
  await withInput("KeyF", () => step(28));
  const blocked = beforeBlock - (await V("state")).hp;
  assert.equal((await mob()).st, "active", "the original 0.85 s soulfire has landed");
  assert.ok(blocked > 0 && blocked < 36, `held guard reduces soulfire's 36 damage (lost ${blocked})`);
  assert.equal(await mark("hand"), parries + 1, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);

  const recovered = await until("recover");
  await place(recovered, 4.8);
  await V("heal");
  assert.equal((await V("hitMob", "necromancer", 131)).dealt, 131);
  assert.equal((await mob()).hp, 129);

  const proposed = await until("tell", { distance: 4.8 });
  assert.equal(proposed.hp, 129);
  await step(61);
  assert.equal((await mob()).st, "tell", "the proposed soulfire winds up past the original impact");
  await shot("phase-two-soulfire");
  await step(10);
  assert.equal((await mob()).st, "tell", "the violet cast is still winding up before 1.25 s");
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await face(0);
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await step(10);
  });
  assert.equal((await mob()).st, "active", "the violet cast commits after its longer tell");
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine soulfire dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Citadel Necromancer PROPOSAL`);
} finally {
  await h.browser.close();
}
