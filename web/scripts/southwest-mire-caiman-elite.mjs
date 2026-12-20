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
const caiman = async () => (await V("zoneMobs", "mire")).find((m) => m.key === "mc4");
const attack = () => V("fixtureMobAttack", "mc4");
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

async function place(mob, distance) {
  await V("teleport", mob.x, mob.z + distance, "mire");
  await V("face", Math.PI, 0.65);
}

async function untilTell(name) {
  for (let frames = 0; frames < 900; frames += 5) {
    const mob = await caiman();
    const current = mob.st === "tell" ? await attack() : null;
    if (current?.name === name) return { mob, current };
    // Skip other attacks outside their hit area, then return to trigger the next windup.
    await place(mob, current || mob.st === "active" ? 5 : 1.75);
    await step(5);
  }
  assert.fail(`expected ${name} windup: ${JSON.stringify(await caiman())}`);
}

async function framesToImpact() {
  assert.equal((await caiman()).st, "tell");
  return Math.ceil((await attack()).remaining * 60);
}

async function shot(name, mob) {
  assert.equal((await caiman()).st, "tell");
  await place(mob, 4.8);
  assert.equal(await V("captureOverhead", mob.x, mob.z, 0, 0, Math.PI / 2, touch ? 7.4 : 7), true);
  await page.screenshot({
    path: join(out, `${device}-${name}.png`), timeout: 90000,
    style: ".vm-tip, .vm-toast, .vm-prompt, .vm-place { visibility: hidden }",
  });
}

async function stageTail(spawn) {
  const x = spawn.x + 1.9, z = spawn.z + 0.45;
  assert.equal(await V("fixtureMobPosition", spawn.key, x, z), true);
  await place({ x, z }, 1.75);
  return { x, z };
}

try {
  await h.enter("Southwest Mire Caiman");
  await V("loadZone", "mire");
  const spawn = await caiman();
  assert.deepEqual([spawn.k, spawn.x, spawn.z, spawn.hp], ["croc", OX.mire - 60, -90, 160]);
  await V("setHour", 12);
  console.log(`${device}: verified original mc4 spawn at (-60, -90), 160 HP`);

  const bite = await untilTell("bite");
  assert.equal(bite.current.tell, 0.95);
  await step((await framesToImpact()) - 5);
  const hp = (await V("state")).hp;
  const parries = await mark("hand");
  await place(bite.mob, 1.05);
  await withInput("KeyF", async () => step(10));
  assert.equal((await caiman()).st, "stagger", "the bite was parried");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), parries + 1);
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);

  const opening = await untilTell("tail");
  assert.equal(opening.current.tell, 0.7);
  const openingPosition = await stageTail(spawn);
  await step(20);
  await shot("phase-one-tail", openingPosition);
  const beforeBlock = (await V("state")).hp;
  await place(openingPosition, 1.05);
  await withInput("KeyF", async () => step((await framesToImpact()) + 4));
  const lost = beforeBlock - (await V("state")).hp;
  assert.equal((await caiman()).st, "active");
  assert.ok(lost > 0 && lost < 18, `held guard reduces the tail's 18 damage (lost ${lost})`);
  assert.equal(await mark("hand"), parries + 1, "held guard did not parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);

  await place(openingPosition, 5);
  await step(24);
  assert.equal((await caiman()).st, "recover");
  await place(await caiman(), 1.05);
  await V("heal");
  assert.equal((await V("hitMob", "croc", 81)).dealt, 81);
  assert.equal((await caiman()).hp, 79);

  const proposed = await untilTell("tail");
  assert.equal(proposed.current.tell, 1.1);
  const proposedPosition = await stageTail(spawn);
  await step(49);
  await shot("phase-two-tail", proposedPosition);
  await step((await framesToImpact()) - 5);
  const dodges = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await place(proposedPosition, 1.05);
  await withInput("Space", async () => {
    assert.equal((await V("state")).action, "dodge");
    await step(10);
  });
  assert.equal((await caiman()).st, "active");
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), dodges + 1, "Ghoststep credits a genuine tail dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Southwest Mire Caiman PROPOSAL`);
} finally {
  await h.browser.close();
}
