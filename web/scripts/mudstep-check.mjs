import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "mudstep-evidence");
const elite = !process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const pitch = mobile ? 0.18 : 0.29;
const name = `${elite ? "mudstep" : "baseline"}-${mobile ? "touch" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (elite ? "&mudstep=1" : ""),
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
const foe = async () => (await mobs()).find((m) => m.key === "md5");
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
  await h.enter("Mudstep Check");
  assert.ok(await V("loadZone", "mire"));
  const m = await foe();
  assert.equal(m.k, "drowned");
  assert.equal(m.hp, elite ? 175 : 120);
  assert.equal((await mobs()).find((n) => n.key === "md6").hp, 120);
  console.log(`${name}: md5 ${m.hp} HP; md6 120 HP`);
  await place(m.x, m.z - 9);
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
    const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const initial = await foe();
    await place(initial.x, initial.z - 5.5);
    await until("tell");
    assert.equal(await page.getByText("Stand on the mark", { exact: true }).count(), 1);
    const origin = await foe();
    const firstPlayer = await V("state");
    const markFor = (from, player) => {
      const d = distance(from, player);
      return { x: player.x + (player.x - from.x) / d * 2.4, z: player.z + (player.z - from.z) / d * 2.4 };
    };
    const mark = markFor(origin, firstPlayer);
    await V("camDistance", mobile ? 9.2 : 9.5);
    await V("face", mobile ? 0.35 : 0.44, mobile ? 0.58 : 0.56, 0);
    await step(42, true);
    assert.equal((await foe()).st, "tell");
    await screenshot("warning");
    await place(mark.x, mark.z);
    const hp = (await V("state")).hp;
    await until("recover");
    assert.equal(await page.getByText("Mudstep stopped", { exact: true }).count(), 1);
    assert.ok(distance(origin, await foe()) < 0.2, "occupying the mark keeps Mudstep at its origin");
    assert.equal((await V("state")).hp, hp);
    await step(73);
    assert.equal((await foe()).st, "recover", "denial extends recovery past one second");
    await place(origin.x, origin.z - 5.5);
    await until("tell");
    assert.equal(await page.getByText("Stand on the mark", { exact: true }).count(), 1);
    const secondOrigin = await foe();
    const secondMark = markFor(secondOrigin, await V("state"));
    const hpBeforeMove = (await V("state")).hp;
    await until("recover");
    const arrived = await foe();
    assert.ok(distance(secondMark, arrived) < 0.2, "Mudstep moves to the vacant mark");
    assert.ok(distance(secondOrigin, arrived) > 5, "the move actually relocates the elite");
    assert.equal((await V("state")).hp, hpBeforeMove, "the relocation itself does no damage");
    await V("wield", "wpn_iron_sword");
    await V("heal");
    const xp = (await V("progress")).xp;
    for (let i = 0; i < 28 && (await foe()).alive; i++) {
      const t = await foe();
      await place(t.x, t.z - 1.45);
      await attack();
      await step(42);
    }
    assert.equal((await foe()).alive, false, "normal attacks defeat Mudstep");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, xp, { polling: 100 });
    console.log(`${name}: warning, occupied mark denies relocation and extends recovery, vacant mark relocates without damage, defeat and XP`);
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
