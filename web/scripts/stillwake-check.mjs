import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "stillwake-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const name = `${elite ? "stillwake" : "baseline"}-${mobile ? "mobile" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&stillwake=1" : ""),
  storage: { "veyrmarch.view": '{"first":false,"bob":0}' }, serviceWorkers: "block",
});
const { page, V } = h;
page.setDefaultTimeout(30000);
const cdp = await h.ctx.newCDPSession(page);
const step = (n, draw = false) => page.evaluate(async ([frames, draw]) => {
  const v = window.__veyr;
  v.renderMin(draw ? 1 : 1000000);
  v.setHour(10);
  await v.step(frames);
}, [n, draw]);
const mobs = () => V("zoneMobs", "waste");
const foe = async () => (await mobs()).find((m) => m.key === "wz1");
async function until(state, steps = 140) {
  for (let i = 0; i < steps; i++) {
    if ((await foe()).st === state) return;
    await step(3);
  }
  assert.fail(JSON.stringify({ expected: state, foe: await foe(), player: await V("state") }));
}
async function place(x, z, face = 0) {
  await V("teleport", x, z, "waste");
  await V("face", face, 0.48, face);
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
async function shot(id) {
  await step(1, true);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: false });
  writeFileSync(`${out}/${name}-${id}.png`, Buffer.from(data, "base64"));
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
  await h.enter("Stillwake Check");
  assert.ok(await V("loadZone", "waste"));
  const m = await foe();
  assert.equal(m.hp, elite ? 270 : 210);
  assert.equal((await mobs()).find((n) => n.key === "wz2").hp, 210);
  console.log(`${name}: wz1 ${m.hp} HP; wz2 210 HP`);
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
  assert.ok(median(0) > 0 && median(1) > 0);
  console.log(`HEADLESS Low ${name}: ${median(0)} draws / ${median(1)} tris`);
  if (elite) {
    for (const n of await mobs()) {
      if (n.key !== "wz1" && n.alive && Math.hypot(n.x - m.x, n.z - m.z) < 25) {
        await place(n.x, n.z);
        await V("hitMob", n.k, 20000);
      }
    }
    await V("wield", "wpn_iron_sword");
    await V("heal");
    await page.locator(".vm-toast").waitFor({ state: "hidden" });
    await page.locator(".vm-tip").evaluateAll((tips) => Promise.all(tips.flatMap((tip) => tip.getAnimations().map((a) => a.finished.catch(() => {})))));
    const listener = await foe();
    await place(listener.x + 0.85, listener.z - 3.3, -0.25);
    await V("camDistance", 4.2);
    await until("tell");
    await step(38);
    assert.equal((await foe()).st, "tell");
    assert.equal(await page.getByText("Hold still", { exact: true }).count(), 1);
    await page.locator(".vm-banner, .vm-tip").evaluateAll((notices) => Promise.all(
      notices.flatMap((notice) => notice.getAnimations().map((a) => a.finished.catch(() => {}))),
    ));
    await shot("warning");
    const hp = (await V("state")).hp;
    await until("recover");
    assert.equal((await V("state")).hp, hp, "holding still avoids damage inside the warning");
    await until("tell");
    const start = await V("state");
    await place(start.x - 1.1, start.z);
    await step(9);
    await place(start.x, start.z);
    await until("recover");
    const hitHp = (await V("state")).hp;
    assert.ok(hitHp < hp, "returning to the start after moving still triggers damage");
    await step(20);
    assert.equal((await V("state")).hp, hitHp, "the hit does not repeat");
    await V("heal");
    const before = (await V("progress")).xp;
    for (let i = 0; i < 24 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x, t.z - 1.45);
      await attack();
      await step(42);
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Stillwake");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, before, { polling: 100 });
    console.log(`${name}: warning, safe stillness, movement hit once, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
