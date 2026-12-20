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
const mob = async (key = "mn2") => (await V("zoneMobs", "mine")).find((m) => m.key === key);
const mark = async (id) => (await V("progress")).marks.find((m) => m.id === id).have;
async function shot(name, wolf) {
  await V("captureOverhead", wolf.x, wolf.z + 2.6, touch ? -0.075 : 0, touch ? 0.115 : 0);
  await page.screenshot({
    path: join(out, `${device}-${name}.png`), timeout: 90000,
    style: ".vm-tip, .vm-toast, .vm-prompt, .vm-place { visibility: hidden }",
  });
  console.log(`${device}: ${name} at (${(wolf.x - OX.mine).toFixed(2)}, ${wolf.z.toFixed(2)})`);
}
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
const facing = Math.PI;
const face = (body = facing) => V("face", facing + 0.7, 0.65, body);
const hallAxis = { x: OX.mine + 7, z: 42.7 };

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

async function place(wolf, distance) {
  await face();
  await V("teleport", wolf.x, wolf.z + distance, "mine");
}

async function placeOnHallAxis(key) {
  await place(hallAxis, 3.6);
  assert.equal(await V("fixtureMobPosition", key, hallAxis.x, hallAxis.z), true);
}

async function untilTell(onAxis = false) {
  for (let frame = 0; frame <= 330; frame += 3) {
    const wolf = await mob();
    if (wolf.st === "tell") return wolf;
    if (frame < 330) {
      if (onAxis) await placeOnHallAxis(wolf.key);
      else await place(wolf, 3.6);
      await step(3);
    }
  }
  assert.fail(`expected pounce windup: ${JSON.stringify(await mob())}`);
}

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Cart Hall Wolf");
  await V("loadZone", "mine");
  const spawn = await mob();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["blackwolf", OX.mine + 7, 45, 80]);
  for (const key of ["mn1", "mn3"]) {
    await place(await mob(key), 0.5);
    assert.equal((await V("hitMob", "blackwolf", 1000)).alive, false);
    assert.equal((await mob(key)).alive, false, `isolate the Cart Hall wolf from ${key}`);
  }
  await V("camDistance", touch ? 6.2 : 5.8);
  const opening = await untilTell(true);
  await step(25);
  assert.equal((await mob()).st, "tell", "the original 0.55 s pounce is still winding up");
  await shot("phase-one-pounce", opening);
  const hp = (await V("state")).hp;
  const parries = await mark("hand");
  await withInput("KeyF", async () => {
    await place(opening, 1.05);
    await step(13);
  });
  assert.equal((await mob()).st, "stagger", "the original pounce was parried");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), parries + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);

  const blocking = await untilTell();
  const beforeBlock = (await V("state")).hp;
  await withInput("KeyF", async () => {
    await step(26);
    assert.equal((await mob()).st, "tell");
    await place(blocking, 1.05);
    await step(15);
  });
  const lost = beforeBlock - (await V("state")).hp;
  assert.equal((await mob()).st, "active", "the original pounce is active");
  assert.ok(lost > 0 && lost < 17, `held guard reduces the pounce's 17 damage (lost ${lost})`);
  assert.equal(await mark("hand"), parries + 1, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);
  await step(28);
  assert.equal((await mob()).st, "recover", "set the phase between attacks");
  await placeOnHallAxis(spawn.key);
  await V("heal");
  assert.equal((await V("hitMob", "blackwolf", 41)).dealt, 41);
  assert.equal((await mob()).hp, 39);

  const proposed = await untilTell(true);
  await step(44);
  assert.equal((await mob()).st, "tell", "the blue pounce winds up past the original impact");
  await shot("phase-two-pounce", proposed);
  await step(5);
  assert.equal((await mob()).st, "tell", "the blue pounce is still winding up before 0.90 s");
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await face(Math.PI / 2);
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await V("teleport", proposed.x, proposed.z + 0.8, "mine");
    await step(10);
  });
  assert.equal((await mob()).st, "active", "the blue pounce commits after its longer tell");
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine pounce dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Cart Hall Wolf PROPOSAL`);
} finally {
  await h.browser.close();
}
