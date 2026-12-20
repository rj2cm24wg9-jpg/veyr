import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";

const out = arg("out", "w05-evidence");
const base = process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const name = mobile ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5196/"),
  width: mobile ? 844 : 1440, height: mobile ? 390 : 900, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=zone" + (base ? "" : "&w05=1"),
  storage: { "veyrmarch.view": '{"first":true,"bob":0}' },
});
const { V, page } = h;
const step = (n) => V("step", n);
const state = () => V("state");
const depths = async () => (await V("cavePrep")).depths;
const blocked = async (x, z) => (await V("ground", OX.mine + x, z)).blocked;
const wait = async (test, message, max = 50) => {
  for (let i = 0; i < max; i++) {
    if (await test()) return;
    await step(8);
  }
  assert.fail(`${message}: ${JSON.stringify({ state: await state(), depths: await depths(), prompt: await V("prompt") })}`);
};
const shot = async (id) => {
  await V("renderMin", 1);
  await step(3);
  const { tier, passes } = await V("benchFrame");
  assert.equal(tier, "low");
  const totals = Object.values(passes).reduce(([calls, tris], p) => [calls + p.calls, tris + p.tris], [0, 0]);
  assert.ok(totals[0] > 0);
  await V("renderMin", 1000000);
  console.log(name, id, JSON.stringify({ totals, passes }));
  if (!base) await page.screenshot({ path: `${out}/${name}-${id}.png`, timeout: 90000 });
};
const visiblePrompt = (re) => wait(async () => re.test(await V("prompt") ?? ""), "prompt " + re);
const equip = async (id, label) => {
  await V("give", id, 1);
  await page.locator(`.vm-hotbar button[title="${label}"]`).evaluate((b) => b.click());
  await wait(async () => (await V("perspective")).weapon === id, "equipped " + label);
};
const mineGate = async (id) => {
  while ((await depths())[id]) {
    const hp = (await depths())[id];
    await visiblePrompt(/^Mine rockfall/);
    await V("press", "interact");
    await wait(async () => (await depths())[id] < hp && (await state()).action === "none", "gate strike " + id);
  }
};
const coalCount = async () => Number((await state()).items.find((s) => s.startsWith("mat_coal:"))?.split(":")[1] ?? 0);

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        void window.__veyr.step(30);
        clearInterval(timer);
      }
    }, 50);
  });
  await h.enter("Lanternvein");
  await V("god", true);
  assert.ok(await V("loadZone", "kingdom"));
  assert.ok(await V("loadZone", "mine"));
  await V("teleport", OX.kingdom + 111, 57.5, "kingdom");
  assert.equal(await V("soloPlace"), true);
  const entry = await state();
  await V("face", Math.atan2(OX.kingdom + 111 - entry.x, 60 - entry.z), 0.22);
  await shot("entrance");
  assert.equal((await V("travel", "kingdom_mine")).open, true);
  await wait(async () => (await state()).zone === "mine", "portal descent");
  const top = await state();
  await V("teleport", OX.mine + 2.25, 4.75, "mine");
  await V("face", 0, 0.06);
  await step(25);
  if (!base) {
    await visiblePrompt(/Stone Pick/);
    await V("press", "interact");
    assert.deepEqual(await depths(), { upper: 3, deep: 3 });
    assert.equal(await blocked(2, 6.5), true);
  }
  await shot("upper");
  if (!base) {
    await equip("wpn_stone_pick", "Stone Pick");
    await mineGate("upper");
    assert.equal(await blocked(2, 6.5), false);
    await V("face", 0.25, 0.03);
    await page.keyboard.down("KeyW");
    try { await wait(async () => (await state()).z > 9, "walk down first slope"); }
    finally { await page.keyboard.up("KeyW"); }
    assert.ok((await state()).y < top.y);
  }
  await V("teleport", OX.mine + 4.5, 18.15, "mine");
  await V("face", 0, 0.11);
  if (!base) {
    await visiblePrompt(/Copper Pick/);
    await V("press", "interact");
    assert.deepEqual(await depths(), { upper: 0, deep: 3 });
    assert.equal(await blocked(4.5, 20.5), true);
  }
  await shot("refusal");
  if (!base) {
    await equip("wpn_copper_pick", "Copper Pick");
    await mineGate("deep");
    assert.equal(await blocked(4.5, 20.5), false);
  }
  await V("teleport", OX.mine + 4.5, 22.2, "mine");
  await V("face", 0.2, 0.1);
  await shot("descent");
  const z = 28, x = 3 * Math.sin(z * 0.089) + 2 * Math.sin(z * 0.047) + 5.2 + 1 + Math.sin(z * 0.151) - 1.65;
  await V("teleport", OX.mine + x - 2.75, z, "mine");
  await V("face", Math.PI / 2, 0.12);
  await shot("vein");
  if (!base) {
    assert.equal(await V("soloPlace"), true);
    const initial = await coalCount();
    for (let i = 0; i < 4; i++) {
      if (i) await page.waitForFunction((until) => Date.now() >= until, (await page.evaluate(() => Date.now())) + 350);
      await visiblePrompt(new RegExp(`Mine Coal.*${i}/4`, "i"));
      await V("press", "interact");
      await wait(async () => (await state()).action === "none", "coal strike animation");
    }
    await wait(async () => (await coalCount()) === initial + 3, "existing mining reward");
    await shot("mined");
    await V("teleport", OX.mine + 0.25, 4, "mine");
    await page.evaluate(() => {
      window.w05Snapshot = false;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.transaction.db.name === "veyrmarch-solo-snapshot" && args[1] === "db")
          this.transaction.addEventListener("complete", () => { window.w05Snapshot = true; }, { once: true });
        return put.apply(this, args);
      };
    });
    assert.equal(await V("soloPlace"), true);
    await page.waitForFunction(() => window.w05Snapshot, undefined, { timeout: 45000 });
    await h.enter("Lanternvein");
    const reloaded = await state();
    assert.ok(reloaded.zone !== "mine" || reloaded.z < 5, "reload does not begin below a seal");
    assert.deepEqual(await depths(), { upper: 0, deep: 0 }, "reload restores both seals from above them");
    assert.ok(await V("loadZone", "mine"));
    assert.equal(await blocked(4.5, 20.5), false);
    assert.equal(await coalCount(), initial + 3);
  }
  assert.deepEqual(h.errors, []);
  console.log(`ok ${name}${base ? " baseline" : ": tier refusal, descent, coal in bag, reload"}; browser errors: []`);
} finally {
  if (h.errors.length) console.error(h.errors);
  await h.browser.close();
}
