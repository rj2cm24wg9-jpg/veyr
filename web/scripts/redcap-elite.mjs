import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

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
const step = (n) => V("step", n);
const redcap = async (key = "bench-0") => (await V("zoneMobs", "over")).find((m) => m.key === key);
const shot = (name) => page.screenshot({ path: join(out, `${device}-${name}.png`), timeout: 90000 });
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
const down = async (key) => {
  if (!cdp) return page.keyboard.down(key);
  const name = key === "Space" ? "Dodge" : "Block";
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert.ok(box, `${name} control is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
};
const up = (key) => cdp
  ? cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  : page.keyboard.up(key);
const place = async (distance) => {
  const m = await redcap();
  await V("teleport", m.x, m.z - distance, "over");
  await V("face", 0, 0.35, 0);
};
const cue = async () => {
  for (let i = 0; i < 150; i++) {
    const mob = await redcap();
    if (mob.st === "tell") return mob;
    await step(3);
  }
  assert.fail(`Redcap never began a tell: ${JSON.stringify(await redcap())}`);
};
const mark = async (id) => (await V("progress")).marks.find((m) => m.id === id).have;
const withInput = async (key, action) => {
  await down(key);
  try { await action(); } finally { await up(key); }
};

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Redcap Proposal");
  await V("setHour", 11);
  assert.equal((await redcap("g4")).k, "redcap", "the camp Redcap still spawns on its existing key");
  await V("teleport", 0, 24, "over");
  await V("camDistance", 6.5);
  assert.equal(await V("spawnTest", "redcap", 1), 1);
  await place(1.7);
  console.log(`${device}: camp spawn present; isolated fixture ready`);

  assert.equal((await cue()).hp, 90);
  await step(26);
  assert.equal((await redcap()).st, "tell");
  await shot("phase-one-overhead");
  await step(18);
  const hand = await mark("hand");
  const hp = (await V("state")).hp;
  await withInput("KeyF", () => step(12));
  assert.equal((await redcap()).st, "stagger", "timed guard parries the overhead");
  assert.equal((await V("state")).hp, hp);
  assert.equal(await mark("hand"), hand + 1, "Still Hand credits the parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} parry registered`);

  assert.ok((await V("hitMob", "redcap", 45)).dealt > 0);
  const phaseTwo = await cue();
  assert.ok(phaseTwo.hp > 0 && phaseTwo.hp <= 45, "the fixture crossed half HP without killing Redcap");
  await step(29);
  assert.equal((await redcap()).st, "tell");
  await shot("phase-two-low-sweep");
  const beforeBlock = (await V("state")).hp;
  await withInput("KeyF", async () => {
    await step(24);
    assert.equal((await redcap()).st, "tell", "the new close-range sweep winds up longer than the 0.85 s overhead");
    await step(15);
  });
  const lost = beforeBlock - (await V("state")).hp;
  assert.ok(lost > 0 && lost < 12, `holding guard reduces the sweep's 12 damage (lost ${lost})`);
  assert.equal(await mark("hand"), hand + 1, "the long hold was a block, not another parry");
  console.log(`${device}: real ${touch ? "touch" : "KeyF"} block registered`);

  await V("heal");
  await place(1.7);
  await cue();
  await step(47);
  assert.equal((await redcap()).st, "tell");
  const ghost = await mark("step");
  const beforeDodge = (await V("state")).hp;
  await withInput("Space", () => step(10));
  assert.equal((await V("state")).hp, beforeDodge);
  assert.equal(await mark("step"), ghost + 1, "Ghoststep credits a genuine attack dodge");
  console.log(`${device}: real ${touch ? "touch" : "Space"} dodge registered`);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Redcap PROPOSAL`);
} finally {
  await h.browser.close();
}
