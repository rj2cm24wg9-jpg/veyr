import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "bone-debt-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const pitch = mobile ? 0.18 : 0.29;
const name = `${elite ? "bone-debt" : "baseline"}-${mobile ? "touch" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&boneDebt=1" : ""),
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
const mobs = () => V("zoneMobs", "waste");
const foe = async () => (await mobs()).find((m) => m.key === "ws7");
async function until(state) {
  for (let i = 0; i < 140; i++) {
    if ((await foe()).st === state) return;
    await step(3);
  }
  assert.fail(JSON.stringify({ expected: state, foe: await foe(), player: await V("state") }));
}
async function place(x, z, yaw = 0) {
  await V("teleport", x, z, "waste");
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
  const style = await page.addStyleTag({ content: ".vm-banner, .vm-tip, .vm-toast, .vm-rotate, .vm-float:not(.vm-float-info) { visibility: hidden !important; }" });
  await step(1, true);
  const cdp = await h.ctx.newCDPSession(page);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: false });
  writeFileSync(`${out}/${name}-${id}.png`, Buffer.from(data, "base64"));
  await cdp.detach();
  await style.evaluate((element) => element.remove());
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
  await h.enter("Bone Debt Check");
  assert.ok(await V("loadZone", "waste"));
  const m = await foe();
  assert.equal(m.k, "skeleton");
  assert.equal(m.hp, elite ? 205 : 150);
  assert.equal((await mobs()).find((n) => n.key === "ws8").hp, 150);
  console.log(`${name}: ws7 ${m.hp} HP; ws8 150 HP`);
  await place(m.x, m.z - 8);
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
      if (n.key !== "ws7" && n.alive && Math.hypot(n.x - m.x, n.z - m.z) < 65) {
        await place(n.x, n.z);
        await V("hitMob", n.k, 20000);
      }
    }
    await V("heal");
    await V("wield", "wpn_iron_sword");
    await place(m.x, m.z - 24);
    await step(140);
    const tell = async () => {
      const warning = page.getByText("Bone Debt", { exact: true });
      for (let i = 0; i < 60; i++) {
        const t = await foe();
        if (t.st === "tell" && await warning.count() > 0) return;
        await place(t.x, t.z - 6.5);
        await step(10);
      }
      assert.fail(`Bone Debt did not warn: ${JSON.stringify(await foe())}`);
    };
    await tell();
    await step(42);
    await V("camDistance", mobile ? 9 : 8);
    await V("face", mobile ? 0.24 : 0.4, 0.48, 0);
    await screenshot("warning");
    const player = await V("state");
    await place(player.x + 4, player.z);
    await until("recover");
    assert.equal(await page.getByText("Marked — strike the skeleton", { exact: true }).count(), 0);
    await tell();
    const hp = (await V("state")).hp;
    await until("recover");
    assert.equal(await page.getByText("Marked — strike the skeleton", { exact: true }).count(), 1);
    assert.equal((await V("state")).hp, hp, "being marked does no immediate damage");
    const t = await foe();
    await place(t.x, t.z - 1.45);
    await attack();
    await step(28);
    assert.equal(await page.getByText("Debt cleared", { exact: true }).count(), 1);
    await place(t.x, t.z - 8.5);
    await step(180);
    assert.equal((await V("state")).hp, hp, "the counter hit cancels the delayed damage");
    await tell();
    await until("recover");
    assert.equal(await page.getByText("Marked — strike the skeleton", { exact: true }).count(), 1);
    const source = await foe();
    await place(source.x, source.z - 24);
    assert.equal((await V("state")).hp, hp);
    await step(200);
    const charged = (await V("state")).hp;
    assert.ok(charged < hp && charged > 0, "uncleared debt takes health once");
    await step(45);
    assert.equal((await V("state")).hp, charged);
    await V("heal");
    const xp = (await V("progress")).xp;
    for (let i = 0; i < 28 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x, t.z - 1.45);
      await attack();
      await step(42);
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Bone Debt");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, xp, { polling: 100 });
    console.log(`${name}: warning, safe exit, strike clears mark, uncleared debt damages once, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
