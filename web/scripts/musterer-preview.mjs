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
  url: arg("url", "http://127.0.0.1:4173/"), quality: "low", seed: 12, touch,
  width: touch ? 390 : 800, height: touch ? 700 : 450,
  query: "?bench=1&preview=musterer&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block",
});
const { page, V } = h;
const step = (frames) => V("step", frames);
const read = () => V("musterState");
const screenshot = async (name) => {
  await page.screenshot({ path: join(out, `${device}-${name}.png`), timeout: 90000 });
  console.log(`${device}: captured ${name}`);
};
const until = async (predicate, name) => {
  for (let i = 0; i < 95; i++) {
    const s = await read();
    if (predicate(s)) return s;
    await step(5);
  }
  assert.fail(`${name}: ${JSON.stringify(await read())}`);
};
const cdp = touch ? await h.ctx.newCDPSession(page) : null;
const down = async (button, key) => {
  if (!cdp) return page.keyboard.down(key);
  const box = await page.getByRole("button", { name: button, exact: true }).boundingBox();
  assert.ok(box, `${button} control is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
};
const up = (key) => cdp
  ? cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  : page.keyboard.up(key);
const resetPosition = async ({ origin }, offset = 2.1) => {
  await V("teleport", origin.x, origin.z - offset, "waste");
  await V("face", 0, 0.36, 0);
};
const verifyDefense = async (move, result, key, lead, shot) => {
  const begin = await until((s) => s.tell === move && s.marker, move);
  if (shot) await screenshot(shot);
  const frames = Math.ceil(begin.remaining * 60);
  if (frames > lead) await step(frames - lead);
  const hp = (await V("state")).hp;
  await down(key === "Space" ? "Dodge" : "Block", key);
  try {
    await step(Math.min(lead, frames) + 2);
    const resolved = await read();
    assert.equal(resolved.result, result, JSON.stringify(resolved));
    const after = (await V("state")).hp;
    if (result === "block") assert.ok(after < hp && after > hp - 32, "guard reduces, but does not erase, thrust damage");
    else assert.equal(after, hp, `${result} avoids damage`);
    console.log(`${device}: real ${touch ? "touch" : key} ${result} registered`);
  } finally {
    await up(key);
  }
};

try {
  console.log(`${device}: entering Single Player`);
  await h.enter("Musterer Preview");
  await V("setHour", 11);
  assert.equal(await V("musterStart", touch ? 3 : 1), true);
  const initial = await read();
  assert.equal(initial.max, touch ? 4255 : 1850);
  const { flags, items } = await V("state");
  await resetPosition(initial);
  await verifyDefense("cut", "parry", "KeyF", 5, "staff-cut");
  await verifyDefense("thrust", "block", "KeyF", 10, "staff-thrust");
  await verifyDefense("cut", "dodge", "Space", 4);
  await step(29);
  await resetPosition(initial);
  await V("camDistance", 7);
  assert.ok(await V("musterHit", Math.ceil(initial.max * 0.41)) > 0);
  await until((s) => s.tell === "wave" && s.marker, "reinforcement tell");
  const wave = await until((s) => s.adds > 0, "reinforcement release");
  assert.equal(wave.phase, 2);
  assert.equal(wave.adds, touch ? 2 : 1);
  await screenshot("reinforcements");
  await until((s) => s.tell === "lane" && s.marker, "grave lane");
  await screenshot("grave-lane");
  await V("teleport", initial.origin.x + 4, initial.origin.z - 3, "waste");
  assert.ok(await V("musterHit", Math.ceil(initial.max * 0.40)) > 0);
  const enraged = await until((s) => s.phase === 3, "enrage at a move boundary");
  assert.ok(enraged.hp <= enraged.max * 0.2);
  await screenshot("enrage");
  await V("musterHit", initial.max);
  const cleared = await read();
  assert.deepEqual([cleared.hp, cleared.adds, cleared.marker], [0, 0, false]);
  const after = await V("state");
  assert.deepEqual([after.flags, after.items], [flags, items], "preview pays no items and writes no world flags");
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${device} Musterer PROPOSAL preview`);
} finally {
  await h.browser.close();
}
