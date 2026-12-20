import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "dirge-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const name = `${elite ? "dirge" : "baseline"}-${mobile ? "mobile" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&dirge=1" : ""),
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
async function shot(id) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: false });
  writeFileSync(`${out}/${name}-${id}.png`, Buffer.from(data, "base64"));
}
async function foe(key = "cg1") {
  return (await V("zoneMobs", "citadel")).find((m) => m.key === key);
}
async function until(state, steps = 90) {
  for (let i = 0; i < steps; i++) {
    if ((await foe()).st === state) return;
    await step(3);
  }
  assert.fail(JSON.stringify({ expected: state, foe: await foe(), player: await V("state") }));
}
async function place(x, z, face = 0) {
  await V("teleport", x, z, "citadel");
  await V("face", face, 0.43, face);
}
async function attack(release = false) {
  if (mobile) await page.getByRole("button", { name: "Attack", exact: true }).dispatchEvent(
    release ? "pointerup" : "pointerdown", { pointerType: "touch" },
  );
  else await V("press", release ? "attackUp" : "attackDown");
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
  await tap(page, /^Single Player/);
  await tap(page, "Load from file");
  await page.locator('input[accept=".veyrsave"]').setInputFiles(fileURLToPath(
    new URL("../server/fixtures/e2e/solo/04-after-q_gate.veyrsave", import.meta.url),
  ));
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (f) => f === page.mainFrame(), timeout: 120000 }),
    tap(page, "Replace my save"),
  ]);
  await h.enter("Dirge Check");
  assert.ok(await V("loadZone", "citadel"));
  const m = await foe();
  assert.equal(m.hp, elite ? 185 : 130);
  assert.equal((await foe("cg2")).hp, 130);
  console.log(`${name}: cg1 ${m.hp} HP; cg2 130 HP`);
  await place(m.x + 8, m.z - 14, -0.5);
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
    await V("wield", "wpn_iron_sword");
    const mStart = await foe();
    const nearby = (await V("zoneMobs", "citadel")).filter((m) =>
      m.alive && m.key !== "cg1" && Math.hypot(m.x - mStart.x, m.z - mStart.z) < 22);
    for (const m of nearby) {
      await place(m.x, m.z);
      assert.equal((await V("hitMob", m.k, 10000)).alive, false, `clear ${m.key} for the isolated curse check`);
      assert.equal((await foe(m.key)).alive, false);
    }
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, 333, { polling: 100 });
    await V("heal");
    await V("camDistance", 5.5);
    const start = await foe();
    await place(start.x + 2.8, start.z - 3.2, Math.atan2(-2.8, 3.2));
    assert.equal(await V("soloPlace"), true);
    await until("tell");
    await step(52);
    assert.equal((await foe()).st, "tell", "the curse warning is still visible");
    await step(1, true);
    await shot("warning");
    const marked = await V("state");
    const hp = marked.hp;
    await place(marked.x + 4, marked.z, -0.75);
    await until("active", 22);
    await step(80);
    assert.equal((await foe()).st, "active", "the curse persists after its midpoint");
    assert.equal((await V("state")).hp, hp, "leaving the marker before activation avoids damage");
    await step(1, true);
    await shot("active");
    await place(marked.x, marked.z);
    await step(3);
    const hitHp = (await V("state")).hp;
    assert.ok(hitHp < hp, "late re-entry into the locked marker still deals damage");
    await until("recover", 24);
    assert.equal((await V("state")).hp, hitHp, "one curse hits the player only once");
    console.log(`${name}: curse hit once after re-entry`);
    const before = (await V("progress")).xp;
    for (let i = 0; i < 18 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x + 1.55, t.z, -Math.PI / 2);
      await attack();
      await attack(true);
      await step(42);
      if (i === 0) assert.ok((await foe()).hp < t.hp, "the recovery strike connects");
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Dirge");
    console.log(`${name}: Dirge defeated; waiting for its XP grant (was ${before})`);
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, before, { polling: 100 });
    console.log(`${name}: curse warning, safe exit, late re-entry damage, recovery punish, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
