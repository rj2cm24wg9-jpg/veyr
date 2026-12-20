import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/home/ubuntu/a2/bram");
const profile = arg("profile", "desktop");
const mobile = profile === "mobile";
assert.ok(mobile || profile === "desktop", "profile must be desktop or mobile");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: mobile ? 390 : 800,
  height: mobile ? 844 : 450,
  touch: mobile,
  query: "?bench=1&tier=low&seed=11&fixed=1&hold=1&batchSteps=1",
});
const { page, V } = h;
const screenshot = (name) => page.screenshot({ path: join(out, `${profile}-${name}.png`), timeout: 90000 });
const boss = () => V("bossState", "bram");
const step = (n) => V("step", n);
async function until(label, test, frames, stride) {
  for (let i = 0; i <= frames; i += stride) {
    const b = await boss();
    if (b && test(b)) return b;
    if (i < frames) await step(stride);
  }
  throw new Error(`${label} not reached: ${JSON.stringify(await boss())}`);
}

async function aimFrom(x, z, b, pitch) {
  await V("teleport", x, z, "over");
  await V("face", Math.atan2(b.x - x, b.z - z), pitch);
}

try {
  console.log(`${profile}: entering Single Player`);
  await h.enter("Bram fight check");
  await V("setHour", 13);
  await V("setWeather", "clear");
  await V("teleport", 40, 111, "over");
  await V("face", 0, 0.13);
  await step(5);
  assert.ok(await V("rematch", "bram"), "Bram is loaded");
  await V("teleport", 40, 114.3, "over");
  await V("face", 0, 0.13);
  console.log(`${profile}: waiting for first swing telegraph`);
  await step(180);
  const firstTell = await until("first swing tell", (b) => b.phase === 1 && b.st === "tell", 312, 24);
  await step(10);
  assert.equal((await boss()).st, "tell");
  await screenshot("swing-tell");
  console.log(`${profile}: captured swing tell (phase ${firstTell.phase})`);

  if (mobile) await page.getByRole("button", { name: "Dodge", exact: true }).tap({ timeout: 15000 });
  else await page.keyboard.press("Space");
  await step(1);
  const defense = await V("state");
  assert.equal(defense.action, "dodge", `${profile}: real dodge input starts a roll`);
  console.log(`${profile}: real dodge input registered`);

  await V("god", true);
  await until("opening swing", (b) => b.st === "swing", 72, 12);
  await until("follow-up swing tell", (b) => b.st === "tell", 72, 12);
  await step(8);
  await screenshot("follow-up-tell");
  const ready = await until("damageable phase one", (b) => b.phase === 1 && b.st === "stalk", 300, 18);
  await V("teleport", ready.x, ready.z - 4.2, "over");
  await V("face", 0, 0.13);
  assert.ok(await V("strike", "bram", Math.ceil(ready.hp * 0.51)), "test strike crosses half health");
  const rage = await until("phase-two reinforcement window", (b) => b.phase === 2 && b.st === "enrage", 360, 6);
  if (mobile) {
    await V("camDistance", 7);
    await aimFrom(48, 115, rage, 0.35);
    await step(20);
  } else await step(12);
  await screenshot("phase-two-wave");
  console.log(`${profile}: captured phase-two enrage at ${rage.hp}/${rage.max} HP`);

  const rangedTells = new Map([["chargetell", "charge-tell"], ["leaptell", "leap-tell"]]);
  for (let i = 0; i < 50 && rangedTells.size; i++) {
    const b = await boss();
    if (b.st === "stalk") {
      const dx = 40 - b.x, dz = 114 - b.z, d = Math.hypot(dx, dz);
      await aimFrom(b.x + (d > 0.5 ? 7 * dx / d : 7), b.z + (d > 0.5 ? 7 * dz / d : 0), b, 0.42);
    } else if (rangedTells.has(b.st)) {
      await step(8);
      await screenshot(rangedTells.get(b.st));
      console.log(`${profile}: captured ${rangedTells.get(b.st)}`);
      rangedTells.delete(b.st);
    }
    await step(24);
  }
  assert.equal(rangedTells.size, 0, `missing tells: ${[...rangedTells.values()].join(", ")}`);
  assert.deepEqual(h.errors, [], "no browser runtime errors");
} finally {
  await h.browser.close();
}
