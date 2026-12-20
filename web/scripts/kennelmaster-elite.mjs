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
const yard = () => V("zoneMobs", "kennel");
const keeper = async () => (await yard()).find((m) => m.key === "knm");
const mark = async (id) => (await V("progress")).marks.find((m) => m.id === id).have;
const shot = (name) => page.screenshot({ path: join(out, `${device}-${name}.png`), timeout: 90000 });
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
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
async function place(m, distance, body = Math.PI) {
  await V("face", Math.PI + 0.18, 0.8, body);
  await V("teleport", m.x, m.z + distance, "kennel");
}
async function until(state, limit = 270) {
  for (let frame = 0; frame <= limit; frame += 3) {
    const m = await keeper();
    if (m.st === state) return m;
    if (frame < limit) await step(3);
  }
  assert.fail(`expected ${state}: ${JSON.stringify(await keeper())}`);
}
async function parryWhip() {
  const m = await until("tell");
  await step(39);
  assert.equal((await keeper()).st, "tell");
  const hp = (await V("state")).hp;
  const before = await mark("hand");
  await withInput("KeyF", async () => {
    // Held frames still test hits, so raise guard before moving into contact.
    await place(m, 1.9);
    await step(10);
  });
  assert.equal((await keeper()).st, "stagger", "whip parried after its 0.75 s tell");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), before + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);
}

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Kennelmaster");
  await V("loadZone", "kennel");
  const spawn = await keeper();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["kennelmaster", OX.kennel, 88, 420]);
  await V("camDistance", 6.4);
  await place(spawn, 3.65);
  assert.equal((await V("hitMob", "kennel_hound", 1000)).alive, false);
  assert.equal((await yard()).find((m) => m.key === "kn6").alive, false, "isolate the Kennelmaster's yard from the nearby hound");
  await parryWhip();

  await place(await keeper(), 2.1);
  await until("tell");
  await step(28);
  assert.equal((await keeper()).st, "tell");
  await shot("phase-one-slam");
  const beforeBlock = (await V("state")).hp;
  const parries = await mark("hand");
  await withInput("KeyF", () => step(36));
  const blocked = beforeBlock - (await V("state")).hp;
  assert.equal((await keeper()).st, "active", "the original 1.00 s slam is active");
  assert.ok(blocked > 0 && blocked < 22, `held guard reduces the slam's 22 damage (lost ${blocked})`);
  assert.equal(await mark("hand"), parries, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);

  const recovered = await until("recover");
  await place(recovered, 3.65);
  await V("heal");
  assert.equal((await V("hitMob", "kennelmaster", 210)).dealt, 210);
  assert.equal((await keeper()).hp, 210);
  await parryWhip();

  await place(await keeper(), 1.8);
  const proposed = await until("tell");
  assert.equal(proposed.hp, 210);
  await step(64);
  assert.equal((await keeper()).st, "tell", "the proposed slam winds up past the original impact");
  await shot("phase-two-slam");
  await step(13);
  assert.equal((await keeper()).st, "tell", "the violet slam is still winding up before 1.35 s");
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await V("face", Math.PI + 0.18, 0.8, Math.PI / 2);
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await step(9);
  });
  assert.equal((await keeper()).st, "active", "the violet slam commits after its longer tell");
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine slam dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Kennelmaster PROPOSAL`);
} finally {
  await h.browser.close();
}
