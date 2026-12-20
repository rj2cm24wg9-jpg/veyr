import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "cinderhush-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const pitch = mobile ? 0.18 : 0.29;
const name = `${elite ? "cinderhush" : "baseline"}-${mobile ? "touch" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&cinderhush=1" : ""),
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
const foe = async () => (await mobs()).find((m) => m.key === "wg2");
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
  const style = await page.addStyleTag({ content: ".vm-banner, .vm-tip, .vm-toast, .vm-float:not(.vm-float-info) { visibility: hidden !important; }" });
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
  await h.enter("Cinderhush Check");
  assert.ok(await V("loadZone", "waste"));
  const m = await foe();
  assert.equal(m.k, "ghost");
  assert.equal(m.hp, elite ? 185 : 130);
  assert.equal((await mobs()).find((n) => n.key === "wg1").hp, 130);
  console.log(`${name}: wg2 ${m.hp} HP; wg1 130 HP`);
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
      if (n.key !== "wg2" && n.alive && Math.hypot(n.x - m.x, n.z - m.z) < 25) {
        await place(n.x, n.z);
        await V("hitMob", n.k, 20000);
      }
    }
    await V("heal");
    assert.equal((await V("state")).flags.ember, true);
    assert.ok((await V("emberState")).mana >= 8);
    await page.locator(".vm-banner, .vm-tip, .vm-toast").evaluateAll((notices) => Promise.all(
      notices.flatMap((notice) => notice.getAnimations().map((a) => a.finished.catch(() => {}))),
    ));
    const sealTell = async () => {
      for (let i = 0; i < 5; i++) {
        const f = await foe();
        assert.equal(f.st === "active" || f.st === "tell", false);
        await place(f.x, f.z - 6.5);
        await until("tell");
        if (await page.getByText("Seal Ember", { exact: true }).count() === 1) return;
        await step(25);
        await place(f.x + 4, f.z - 6.5);
        await until("recover");
      }
      assert.fail("no Seal Ember tell");
    };
    const ember = async () => {
      if (mobile) {
        const button = page.getByRole("button", { name: "Ember", exact: true });
        await button.dispatchEvent("pointerdown", { pointerType: "touch" });
        await button.dispatchEvent("pointerup", { pointerType: "touch" });
      } else await V("press", "ember");
    };
    await sealTell();
    const f = await foe();
    const player = await V("state");
    await V("camDistance", mobile ? 8 : 7);
    await V("face", mobile ? 0.26 : 0.48, 0.48, 0);
    await step(35, true);
    assert.equal((await foe()).st, "tell");
    await screenshot("warning");
    await place(player.x + 3.5, player.z);
    await until("recover");
    assert.equal((await V("emberState")).sealed, false, "stepping outside avoids the seal");
    await sealTell();
    const before = { ...await V("emberState"), hp: (await V("state")).hp };
    await until("recover");
    const after = await V("emberState");
    assert.equal(after.sealed, true);
    assert.deepEqual({ ...after, sealed: false, hp: (await V("state")).hp }, before, "the seal spends no resources");
    await ember();
    assert.equal((await V("state")).action, "none");
    assert.equal((await V("emberState")).mana, before.mana);
    await attack();
    assert.match((await V("state")).action, /^light/, "melee remains available");
    await place(f.x, f.z - 27);
    await step(250);
    assert.equal((await V("emberState")).sealed, false);
    assert.equal((await V("state")).action, "none", "the player is clear of other attacks");
    await ember();
    assert.equal((await V("state")).action, "cast");
    await step(35);
    await V("wield", "wpn_iron_sword");
    await V("heal");
    const xp = (await V("progress")).xp;
    for (let i = 0; i < 24 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x, t.z - 1.45);
      await attack();
      await step(42);
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Cinderhush");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, xp, { polling: 100 });
    console.log(`${name}: warning, safe exit, seal blocks Ember without resource loss, melee available, Ember restored, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
