import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "siltbound-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const name = `${elite ? "siltbound" : "baseline"}-${mobile ? "mobile" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&siltbound=1" : ""),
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
async function foe(key = "md3") {
  return (await V("zoneMobs", "mire")).find((m) => m.key === key);
}
async function until(state, steps = 90) {
  for (let i = 0; i < steps; i++) {
    if ((await foe()).st === state) return;
    await step(3);
  }
  assert.fail(JSON.stringify({ expected: state, foe: await foe(), player: await V("state") }));
}
async function place(x, z, face = 0) {
  await V("teleport", x, z, "mire");
  await V("face", face, 0.43, face);
}
async function input(label, command, release = false) {
  if (mobile) await page.getByRole("button", { name: label, exact: true }).dispatchEvent(
    release ? "pointerup" : "pointerdown", { pointerType: "touch" },
  );
  else await V("press", command);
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
  await h.enter("Siltbound Survey");
  assert.ok(await V("loadZone", "mire"));
  const m = await foe();
  assert.equal(m.hp, elite ? 180 : 120);
  assert.equal((await foe("md4")).hp, 120);
  console.log(`${name}: md3 ${m.hp} HP; md4 120 HP`);
  await place(m.x, m.z - 18);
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
    await V("camDistance", 5.5);
    const hp = (await V("state")).hp;
    const start = await foe();
    await place(start.x, start.z - 3.35);
    assert.equal(await V("soloPlace"), true);
    await until("tell");
    const windup = await foe();
    await step(52);
    assert.equal((await foe()).st, "tell", "the long ring warning remains");
    await step(1, true);
    await shot("ring");
    await input("Dodge", "dodge");
    assert.equal((await V("state")).action, "dodge");
    await until("recover", 22);
    const recovered = await foe();
    assert.ok(Math.hypot(recovered.x - windup.x, recovered.z - windup.z) < 0.3, "ring does not lunge");
    assert.equal((await V("state")).hp, hp, "backdodge clears the ring");
    const before = (await V("progress")).xp;
    for (let i = 0; i < 18 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x, t.z - 1.55);
      await input("Attack", "attackDown");
      await input("Attack", "attackUp", true);
      await step(42);
      if (i === 0) assert.ok((await foe()).hp < t.hp, "the recovery strike connects");
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Siltbound");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, before);
    console.log(`${name}: ring tell, stationary burst, dodge, recovery punish, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
