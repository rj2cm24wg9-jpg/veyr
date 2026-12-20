import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "mireglare-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const pitch = mobile ? 0.19 : 0.47;
const name = `${elite ? "mireglare" : "baseline"}-${mobile ? "touch" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&mireglare=1" : ""),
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
const foe = async () => (await mobs()).find((m) => m.key === "md4");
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
  await h.enter("Mireglare Check");
  assert.ok(await V("loadZone", "mire"));
  const m = await foe();
  assert.equal(m.k, "drowned");
  assert.equal(m.hp, elite ? 175 : 120);
  assert.equal((await mobs()).find((n) => n.key === "md3").hp, 120);
  console.log(`${name}: md4 ${m.hp} HP; md3 120 HP`);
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
      if (n.key !== "md4" && n.alive && Math.hypot(n.x - m.x, n.z - m.z) < 25) {
        await place(n.x, n.z);
        await V("hitMob", n.k, 20000);
      }
    }
    await V("wield", "wpn_iron_sword");
    await V("heal");
    await page.locator(".vm-banner, .vm-tip, .vm-toast").evaluateAll((notices) => Promise.all(
      notices.flatMap((notice) => notice.getAnimations().map((a) => a.finished.catch(() => {}))),
    ));
    const target = await foe();
    const yaw = Math.atan2(-0.85, 3.5);
    await place(target.x + 0.85, target.z - 3.5, yaw);
    await V("camDistance", 4.2);
    await until("tell");
    await step(30);
    assert.equal((await foe()).st, "tell");
    assert.equal(await page.getByText("Turn away", { exact: true }).count(), 1);
    await screenshot("warning");
    const hp = (await V("state")).hp;
    await V("face", yaw, pitch, yaw + Math.PI);
    await until("recover");
    assert.equal((await V("state")).hp, hp, "turning only the body away avoids the gaze");
    await until("tell");
    assert.equal(await page.getByText("Turn away", { exact: true }).count(), 1);
    await V("face", yaw + Math.PI, pitch, yaw);
    await until("recover");
    const hitHp = (await V("state")).hp;
    assert.ok(hitHp < hp, "turning only the camera away does not avoid the gaze");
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
    assert.equal((await foe()).alive, false, "normal attacks defeat Mireglare");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, before, { polling: 100 });
    console.log(`${name}: warning, safe body turn, camera-only turn hit once, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
