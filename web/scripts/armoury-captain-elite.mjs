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
  width: touch ? 700 : 800, height: touch ? 390 : 450,
  seed: 23, touch, serviceWorkers: "block",
  query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const { page, V } = h;
const step = (frames) => V("step", frames);
const captain = async () => (await V("zoneMobs", "keep")).find((m) => m.key === "kk1");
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
  await V("face", Math.PI, 0.55, body);
  await V("teleport", m.x, m.z + distance, "keep");
}
async function until(state, limit = 240) {
  for (let frame = 0; frame <= limit; frame += 3) {
    const m = await captain();
    if (m.st === state) return m;
    if (frame < limit) await step(3);
  }
  assert.fail(`expected ${state}: ${JSON.stringify(await captain())}`);
}
async function parryCleave() {
  const m = await until("tell");
  await step(49);
  assert.equal((await captain()).st, "tell", "the 0.90 s cleave is still winding up");
  const hp = (await V("state")).hp;
  const before = await mark("hand");
  await withInput("KeyF", async () => {
    // Raise guard before entering contact: held frames still test hits.
    await place(m, 1.9);
    await step(10);
  });
  assert.equal((await captain()).st, "stagger", "cleave parried");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), before + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);
}

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Armoury Captain Proposal");
  await V("loadZone", "keep");
  const spawn = await captain();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["keep_knight", OX.keep - 24, 40, 260]);
  await V("camDistance", 4);
  await place(spawn, 3.45);
  await parryCleave();

  await place(await captain(), 2.5);
  await until("tell");
  await step(20);
  assert.equal((await captain()).st, "tell");
  await shot("phase-one-sweep");
  const beforeBlock = (await V("state")).hp;
  const parries = await mark("hand");
  await withInput("KeyF", () => step(29));
  const blocked = beforeBlock - (await V("state")).hp;
  assert.equal((await captain()).st, "active", "the original 0.75 s sweep is active");
  assert.ok(blocked > 0 && blocked < 26, `held guard reduces the sweep's 26 damage (lost ${blocked})`);
  assert.equal(await mark("hand"), parries, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);

  const recovered = await until("recover");
  await place(recovered, 3.45);
  await V("heal");
  assert.equal((await V("hitMob", "keep_knight", 130)).dealt, 130);
  assert.equal((await captain()).hp, 130);
  await parryCleave();

  await place(await captain(), 2.5);
  const proposed = await until("tell");
  assert.equal(proposed.hp, 130, "the Captain is still at the phase threshold when he starts the next attack");
  const start = (await V("state")).time;
  await step(48);
  const late = await captain();
  const elapsed = (await V("state")).time - start;
  assert.equal(late.st, "tell", `the proposed sweep winds up past the original impact (hp=${late.hp}, elapsed=${elapsed})`);
  await shot("phase-two-sweep");
  await step(14);
  assert.equal((await captain()).st, "tell", "the blue sweep is still winding up before 1.10 s");
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await V("face", Math.PI, 0.55, Math.PI / 2);
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await step(8);
  });
  assert.equal((await captain()).st, "active", "the blue sweep commits after its longer tell");
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine sweep dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Armoury Captain PROPOSAL`);
} finally {
  await h.browser.close();
}
