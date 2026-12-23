import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/bram");
const profile = arg("profile", "desktop");
const camera = arg("camera", "third");
assert.ok(["first", "third"].includes(camera));
const first = camera === "first";
const mobile = profile === "mobile";
assert.ok(mobile || profile === "desktop", "profile must be desktop or mobile");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: mobile ? 844 : 1280,
  height: mobile ? 390 : 720,
  touch: mobile,
  storage: { "veyrmarch.view": JSON.stringify({ first }) },
  serviceWorkers: "block",
  query: "?bench=1&tier=low&seed=11&fixed=1&hold=1&batchSteps=1",
});
const { page, V } = h;
const screenshot = async (name) => {
  assert.equal((await V("perspective")).atEye, first);
  await page.screenshot({ path: join(out, `${profile}-${camera}-${name}.png`), timeout: 120000 });
};
const boss = () => V("bossState", "bram");
// Only draw the last frame of each captured tell on software WebGL.
const step = async (n, draw = false) => {
  if (draw) await V("renderMin", 1);
  await V("step", n);
  if (draw) await V("renderMin", 1000000);
};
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
  await page.addInitScript(() => {
    // Reduce only the title/loading canvas on software GL. Restore before entering the arena.
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.id = "loading-buffer";
      style.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important}";
      document.head.append(style);
    });
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      clearInterval(timer);
    }, 30);
  });
  await h.enter("Warden Check");
  await page.evaluate(() => {
    document.getElementById("loading-buffer").remove();
    window.dispatchEvent(new Event("resize"));
  });
  await V("setHour", 13);
  await V("setWeather", "clear");
  await V("teleport", 40, 111, "over");
  await V("face", 0, 0.13);
  await step(5);
  const spawn = await boss();
  assert.ok(spawn?.hp > 0 && Math.hypot(spawn.x - 40, spawn.z - 114) < 10, "natural spawn before rematch");
  assert.ok(await V("rematch", "bram"), "Bram is loaded");
  await aimFrom(44, 117, await boss(), first ? 0.22 : 0.4);
  console.log(`${profile}: waiting for first swing telegraph`);
  await step(180);
  const firstTell = await until("first swing tell", (b) => b.phase === 1 && b.st === "tell", 312, 24);
  const player = await V("state");
  await V("face", Math.atan2(firstTell.x - player.x, firstTell.z - player.z), first ? 0.25 : 0.4);
  await step(10, true);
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
  const follow = await boss();
  const rolled = await V("state");
  // A forward keyboard roll can end inside Bram's model. Reframe the
  // follow-up from the edge of the cone after verifying the real roll.
  if (first && !mobile) await aimFrom(follow.x + 2.9, follow.z + 0.6, follow, 0.32);
  else await V("face", Math.atan2(follow.x - rolled.x, follow.z - rolled.z), first ? 0.25 : 0.4);
  await step(8, true);
  await screenshot("follow-up-tell");
  const ready = await until("damageable phase one", (b) => b.phase === 1 && b.st === "stalk", 300, 18);
  await V("teleport", ready.x, ready.z - 4.2, "over");
  await V("face", 0, 0.13);
  assert.ok(await V("strike", "bram", Math.ceil(ready.hp * 0.51)), "test strike crosses half health");
  const rage = await until("phase-two reinforcement window", (b) => b.phase === 2 && b.st === "enrage", 360, 6);
  const wide = first && mobile;
  await V("camDistance", wide ? 7 : 3.8);
  if (wide) await aimFrom(42, 121, rage, 0.18);
  else await aimFrom(44, 119, rage, first ? 0.18 : 0.34);
  await step(20, true);
  await screenshot("phase-two-wave");
  console.log(`${profile}: captured phase-two enrage at ${rage.hp}/${rage.max} HP`);

  const rangedTells = new Map([["chargetell", "charge-tell"], ["leaptell", "leap-tell"]]);
  for (let i = 0; i < 50 && rangedTells.size; i++) {
    const b = await boss();
    if (b.st === "stalk") {
      // Draw the fight along the clearing, away from the altar and its pillars.
      const side = b.x > 40 ? -1 : 1;
      await aimFrom(b.x + side * 6.5, wide ? 120 : 119.7, b, first ? 0.32 : 0.55);
    } else if (rangedTells.has(b.st)) {
      const pos = await V("state");
      await V("face", Math.atan2(b.x - pos.x, b.z - pos.z), first ? (b.st === "leaptell" ? 0.62 : 0.33) : 0.32);
      await step(8, true);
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
