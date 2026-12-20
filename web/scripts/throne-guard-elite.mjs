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
const knight = async (key = "kk4") => (await V("zoneMobs", "keep")).find((m) => m.key === key);
const mark = async (id) => (await V("progress")).marks.find((m) => m.id === id).have;
const shot = (name) => page.screenshot({ path: join(out, `${device}-${name}.png`), timeout: 90000 });
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
const facing = Math.PI / 2;
const face = (body = facing) => V("face", facing + 0.28, 0.77, body);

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
  await V("teleport", m.x - distance, m.z, "keep");
}
async function until(state, limit = 270) {
  for (let frame = 0; frame <= limit; frame += 3) {
    const m = await knight();
    if (m.st === state) return m;
    if (frame < limit) await step(3);
  }
  assert.fail(`expected ${state}: ${JSON.stringify(await knight())}`);
}

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Throne Guard");
  await V("loadZone", "keep");
  const spawn = await knight();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["keep_knight", OX.keep + 6, 96, 260]);
  const partner = await knight("kk3");
  await place(partner, 1.9);
  assert.equal((await V("hitMob", "keep_knight", 1000)).alive, false);
  assert.equal((await knight("kk3")).alive, false, "isolate the east guard from the west guard");
  await V("camDistance", 6.4);
  await place(spawn, 3.45);

  const cleave = await until("tell");
  await step(44);
  assert.equal((await knight()).st, "tell");
  await shot("phase-one-cleave");
  await step(5);
  assert.equal((await knight()).st, "tell", "the original 0.90 s cleave is still winding up");
  const hp = (await V("state")).hp;
  const parries = await mark("hand");
  await withInput("KeyF", async () => {
    // Held frames still test hits, so raise guard before moving into contact.
    await place(cleave, 1.9);
    await step(10);
  });
  assert.equal((await knight()).st, "stagger", "the original cleave was parried");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), parries + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);

  await place(await knight(), 2.4);
  await until("tell");
  await step(20);
  assert.equal((await knight()).st, "tell");
  const beforeBlock = (await V("state")).hp;
  await withInput("KeyF", () => step(29));
  const blocked = beforeBlock - (await V("state")).hp;
  assert.equal((await knight()).st, "active", "the unchanged 0.75 s sweep is active");
  assert.ok(blocked > 0 && blocked < 26, `held guard reduces the sweep's 26 damage (lost ${blocked})`);
  assert.equal(await mark("hand"), parries + 1, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);

  const recovered = await until("recover");
  await place(recovered, 1.9);
  await V("heal");
  assert.equal((await V("hitMob", "keep_knight", 130)).dealt, 130);
  assert.equal((await knight()).hp, 130);

  const proposed = await until("tell");
  assert.equal(proposed.hp, 130);
  await step(61);
  assert.equal((await knight()).st, "tell", "the proposed cleave winds up past the original impact");
  await shot("phase-two-cleave");
  await step(7);
  assert.equal((await knight()).st, "tell", "the amber cleave is still winding up before 1.20 s");
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await face(Math.PI);
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await step(9);
  });
  assert.equal((await knight()).st, "active", "the amber cleave commits after its longer tell");
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine cleave dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Throne Guard PROPOSAL`);
} finally {
  await h.browser.close();
}
