import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "siltbiter-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const pitch = mobile ? 0.18 : 0.29;
const name = `${elite ? "siltbiter" : "baseline"}-${mobile ? "touch" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&siltbiter=1" : ""),
  storage: { "veyrmarch.view": '{"first":false,"bob":0}' }, serviceWorkers: "block",
});
const { page, V } = h;
page.setDefaultTimeout(120000);
const step = (n, draw = false) => page.evaluate(async ([frames, draw]) => {
  const v = window.__veyr;
  v.renderMin(draw ? 1 : 1000000);
  v.setHour(10);
  await v.step(frames);
}, [n, draw]);
const mobs = () => V("zoneMobs", "mire");
const foe = async () => (await mobs()).find((m) => m.key === "mc2");
async function until(state) {
  for (let i = 0; i < 140; i++) {
    if ((await foe()).st === state) return;
    await step(3);
  }
  assert.fail(JSON.stringify({ expected: state, foe: await foe(), player: await V("state") }));
}
async function place(x, z, yaw = 0) {
  await V("teleport", x, z, "mire");
  await V("face", yaw, pitch, yaw);
}
async function attack() {
  if (mobile) {
    const button = page.getByRole("button", { name: "Attack", exact: true });
    for (const action of ["pointerdown", "pointerup"]) await button.dispatchEvent(action, { pointerType: "touch" });
  } else {
    await V("press", "attackDown");
    await V("press", "attackUp");
  }
}
async function screenshot(id) {
  await step(1, true);
  const cdp = await h.ctx.newCDPSession(page);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: false });
  writeFileSync(`${out}/${name}-${id}.png`, Buffer.from(data, "base64"));
  await cdp.detach();
}

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        void window.__veyr.step(15);
        clearInterval(timer);
      }
    }, 50);
  });
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/);
  await tap(page, "Load from file");
  await page.locator('input[accept=".veyrsave"]').setInputFiles(fileURLToPath(
    new URL("../server/fixtures/e2e/solo/04-after-q_gate.veyrsave", import.meta.url),
  ));
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (f) => f === page.mainFrame(), timeout: 120000 }),
    tap(page, "Replace my save"),
  ]);
  await h.enter("Siltbiter Check");
  assert.ok(await V("loadZone", "mire"));
  const m = await foe();
  assert.equal(m.k, "croc");
  assert.equal(m.hp, elite ? 215 : 160);
  assert.equal((await mobs()).find((n) => n.key === "mc1").hp, 160);
  console.log(`${name}: mc2 ${m.hp} HP; mc1 160 HP`);
  await place(m.x, m.z - 5.8);
  assert.equal(await V("soloPlace"), true);
  await page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { timeout: 120000 });
  await step(18);
  const counts = [];
  for (let i = 0; i < 5; i++) {
    await step(1, true);
    const frame = await V("benchFrame");
    assert.equal(frame.tier, "low");
    counts.push(Object.values(frame.passes).reduce(([d, t], pass) => [d + pass.calls, t + pass.tris], [0, 0]));
  }
  const median = (k) => counts.map((c) => c[k]).sort((a, b) => a - b)[2];
  assert.ok(median(0) > 0 && median(0) <= 120 && median(1) > 0 && median(1) <= 250000);
  console.log(`HEADLESS Low ${name}: ${median(0)} draws / ${median(1)} tris`);
  if (elite) {
    for (const n of await mobs()) {
      if (n.key !== "mc2" && n.alive && Math.hypot(n.x - m.x, n.z - m.z) < 25) {
        await place(n.x, n.z);
        await V("hitMob", n.k, 20000);
      }
    }
    await V("heal");
    await page.locator(".vm-banner, .vm-tip, .vm-toast").evaluateAll((notices) => Promise.all(
      notices.flatMap((notice) => notice.getAnimations().map((a) => a.finished.catch(() => {}))),
    ));
    const positionForBite = async () => {
      const t = await foe();
      await place(t.x + 0.9, t.z - 3.65, Math.atan2(-0.9, 3.65));
      await until("tell");
      assert.equal(await page.getByText("Sapping bite", { exact: true }).count(), 1);
    };
    await V("camDistance", 4.2);
    await positionForBite();
    const t = await foe();
    const player = await V("state");
    const yaw = Math.atan2(t.x - player.x, t.z - player.z);
    if (mobile) await V("camDistance", 5.7);
    await V("face", yaw + (mobile ? 0.38 : 0.65), 0.67, yaw);
    await step(30, true);
    assert.equal((await foe()).st, "tell");
    await screenshot("warning");
    await V("face", yaw, pitch, yaw);
    const hp = (await V("state")).hp;
    const stamina = await V("stamina");
    await until("recover");
    assert.equal(await V("stamina"), stamina - 35, "one landed bite spends exactly 35 stamina");
    assert.equal((await V("state")).hp, hp, "the sapping bite does not harm health");
    await step(20);
    assert.equal(await V("stamina"), stamina - 35, "no repeat drain and regen is briefly delayed");
    await positionForBite();
    await step(86);
    assert.equal((await foe()).st, "tell");
    if (mobile) {
      const button = page.getByRole("button", { name: "Dodge", exact: true });
      await button.dispatchEvent("pointerdown", { pointerType: "touch" });
      await button.dispatchEvent("pointerup", { pointerType: "touch" });
    } else await V("press", "dodge");
    assert.equal((await V("state")).action, "dodge");
    const afterRollCost = await V("stamina");
    await until("recover");
    assert.ok(await V("stamina") >= afterRollCost, "the dodge costs stamina but avoids the bite's extra drain");
    assert.equal((await V("state")).hp, hp);
    const xp = (await V("progress")).xp;
    await V("wield", "wpn_iron_sword");
    await V("heal");
    for (let i = 0; i < 24 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x, t.z - 1.45);
      await attack();
      await step(42);
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Siltbiter");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, xp, { polling: 100 });
    console.log(`${name}: warning, one 35 stamina drain with no HP loss, dodge avoids extra drain, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
