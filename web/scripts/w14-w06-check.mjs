import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, OX, tap } from "./lib/harness.mjs";

const out = arg("out", "w14-w06-evidence");
const base = process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const name = base ? "main" : mobile ? "mobile" : "desktop";
const url = arg("url", "http://127.0.0.1:5296/");
mkdirSync(out, { recursive: true });
const h = await open({
  url, width: mobile ? 844 : 1280, height: mobile ? 390 : 720,
  touch: mobile, seed: 41, query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (base ? "" : "&w14w06=1"),
  storage: { "veyrmarch.view": '{"first":true,"bob":0}' },
});
const { V, page } = h;
const state = () => V("state");
const depths = async () => (await V("cavePrep")).depths;
const step = (n) => V("step", n);
const place = async (x, z) => { await V("teleport", OX.mine + x, z, "mine"); };
const wait = async (predicate, label) => {
  for (let i = 0; i < 60; i++) {
    if (await predicate()) return;
    await step(8);
  }
  assert.fail(label + ": " + JSON.stringify({ state: await state(), prompt: await V("prompt"), depths: base ? undefined : await depths() }));
};
const prompt = (re) => wait(async () => re.test(await V("prompt") ?? ""), String(re));
const totals = async (view) => {
  await V("setHour", 10);
  await page.waitForFunction(() => window.__veyr.bench().loading <= 0);
  await V("renderMin", 1);
  await step(30);
  const frames = [];
  for (let i = 0; i < 10; i++) {
    await step(1);
    const f = await V("benchFrame");
    assert.equal(f.tier, "low");
    frames.push(Object.values(f.passes).reduce(([c, t], p) => [c + p.calls, t + p.tris], [0, 0]));
  }
  const mid = (j) => frames.map((f) => f[j]).sort((a, b) => a - b)[4];
  assert.ok(mid(0) > 0);
  console.log(`HEADLESS Low ${name} ${view}: ${mid(0)} draws / ${mid(1)} tris`);
};
const face = (yaw, pitch = 0.05) => V("face", yaw, pitch);
const at = async (x, z) => {
  const s = await state();
  return s.zone === "mine" && Math.hypot(s.x - OX.mine - x, s.z - z) < 0.08;
};
const shot = (id) => page.screenshot({ path: `${out}/${name}-${id}.png`, timeout: 90000 });
const use = async () => {
  if (mobile) await page.locator(".vm-cluster .vm-prompt").dispatchEvent("pointerdown", { pointerType: "touch" });
  else await V("press", "interact");
};

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        window.__veyr.god(true);
        void window.__veyr.step(30);
        clearInterval(timer);
      }
    }, 50);
  });
  {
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
  }
  await h.enter("Hollow Survey");
  console.log(`loaded ${name} solo world`);
  await V("god", true);
  assert.ok(await V("loadZone", "mine"));
  if (!base) {
    assert.ok(await V("loadZone", "kingdom"));
    await V("teleport", OX.kingdom + 111, 57.5, "kingdom");
    assert.equal(await V("soloPlace"), true);
    assert.equal((await V("travel", "kingdom_mine")).open, true);
    await wait(async () => (await state()).zone === "mine", "quarry portal");
    assert.deepEqual(await depths(), { upper: 3, deep: 3 });
    assert.deepEqual(await V("movePlayer", { zone: "mine", x: OX.mine - 7.8, z: 29.4 }), { ok: false, reason: "blocked" });
    await place(2.25, 4.75);
    await face(0);
    await prompt(/Stone Pick/);
    await use();
    assert.deepEqual(await depths(), { upper: 3, deep: 3 });
    await V("give", "wpn_copper_pick", 1);
    await page.locator('.vm-hotbar button[title="Copper Pick"]').evaluate((b) => b.click());
    await wait(async () => (await V("perspective")).weapon === "wpn_copper_pick", "equip copper pick");
    for (const [id, x, z] of [["upper", 2.25, 4.75], ["deep", 4.5, 18.15]]) {
      await place(x, z);
      await face(0, 0.11);
      while ((await depths())[id]) {
        const hp = (await depths())[id];
        await prompt(/^Mine rockfall/);
        await use();
        await wait(async () => (await depths())[id] < hp && (await state()).action === "none", id + " strike");
      }
    }
  }
  await V("wield", "wpn_stone_pick");
  await place(-7.8, 28.2);
  await face(0);
  await totals("approach");
  if (!base) {
    await prompt(/To Amethyst Hollow/);
    await shot("approach");
    await page.evaluate(() => {
      window.hollowSaved = false;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.transaction.db.name === "veyrmarch-solo-snapshot" && args[1] === "db")
          this.transaction.addEventListener("complete", () => { window.hollowSaved = true; }, { once: true });
        return put.apply(this, args);
      };
    });
    await use();
    await wait(() => at(-12.6, 37.6), "move to Hollow using the prompt");
    await page.waitForFunction(() => window.hollowSaved, null, { timeout: 45000 });
  } else await place(-12.6, 37.6);
  await face(0.4, 0.03);
  await totals("hollow");
  if (!base) {
    await shot("hollow");
    await h.enter("Hollow Survey");
    await wait(() => at(-12.6, 37.6), "Hollow position restored");
    assert.deepEqual(await depths(), { upper: 0, deep: 0 });
    await face(0);
    await prompt(/To Abandoned Cut/);
    await use();
    await wait(() => at(-7.8, 29.4), "return to the Cut");
    console.log(`ok ${name}: quarry portal, sealed-route refusal, both rockfalls, Hollow, reload, return`);
  }
  assert.deepEqual(h.errors, []);
  console.log(`ok ${name}: browser errors: []`);
} finally {
  if (h.errors.length) console.error(h.errors);
  await h.browser.close();
}
