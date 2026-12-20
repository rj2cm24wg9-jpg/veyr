import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "veinmend-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const name = `${elite ? "veinmend" : "baseline"}-${mobile ? "mobile" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&veinmend=1" : ""),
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
async function foe(key = "mn1") {
  return (await V("zoneMobs", "mine")).find((m) => m.key === key);
}
async function until(state, steps = 90) {
  for (let i = 0; i < steps; i++) {
    if ((await foe()).st === state) return;
    await step(3);
  }
  assert.fail(JSON.stringify({ expected: state, foe: await foe(), player: await V("state") }));
}
async function place(x, z, face = 0) {
  await V("teleport", x, z, "mine");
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
  await h.enter("Veinmend Check");
  assert.ok(await V("loadZone", "mine"));
  const m = await foe();
  assert.equal(m.hp, elite ? 150 : 80);
  assert.equal((await foe("mn2")).hp, 80);
  console.log(`${name}: mn1 ${m.hp} HP; mn2 80 HP`);
  await place(m.x, m.z - 4.4);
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
    await V("heal");
    await V("camDistance", 4.2);
    await place(m.x, m.z - 3.8);
    assert.equal((await V("hitMob", "blackwolf", 55)).dealt, 55);
    await until("tell");
    await step(42);
    assert.equal((await foe()).st, "tell");
    const wounded = await foe();
    await place(wounded.x + 1, wounded.z - 2.8, -0.11);
    await V("camDistance", 3.8);
    await page.locator(".vm-toast").waitFor({ state: "hidden" });
    await page.locator(".vm-tip").evaluateAll((tips) => Promise.all(tips.flatMap((tip) => tip.getAnimations().map((a) => a.finished.catch(() => {})))));
    await step(15);
    await step(1, true);
    await shot("mending");
    const playerHp = (await V("state")).hp;
    await until("recover", 38);
    assert.equal((await foe()).hp, wounded.hp + 30, "an uninterrupted mend restores 30 HP");
    assert.equal((await V("state")).hp, playerHp, "mending does not hurt the player");
    const healed = await foe();
    await place(healed.x, healed.z - 2.9);
    assert.equal((await V("hitMob", "blackwolf", 40)).dealt, 40);
    await until("tell", 190);
    const casting = await foe();
    await place(casting.x, casting.z - 1.45);
    await attack();
    await attack(true);
    await until("stagger", 22);
    const interrupted = await foe();
    assert.ok(interrupted.hp < casting.hp, "the sword strike interrupts the mend");
    await V("face", -0.30, 0.65, 0);
    await step(1, true);
    await shot("interrupted");
    await step(110);
    assert.equal((await foe()).hp, interrupted.hp, "the canceled mend never restores health");
    const before = (await V("progress")).xp;
    for (let i = 0; i < 18 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x, t.z - 1.45);
      await attack();
      await attack(true);
      await step(42);
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Veinmend");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, before, { polling: 100 });
    console.log(`${name}: warning, heal without damage, interrupted heal, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
