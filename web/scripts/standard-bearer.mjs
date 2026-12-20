import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const kind = "standard_bearer";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url, width, height, touch, seed: 24, query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block" });
  const { V, page } = h;
  const elite = () => V("zoneMobs", "waste").then((mobs) => mobs.find((m) => m.key === "wsb"));
  const hp = () => V("state").then((s) => s.hp);
  const info = (msg) => console.log(`ok ${tag}: ${msg}`);
  const stepUntil = async (st, batch = 1, limit = 360) => {
    const found = await page.evaluate(async ({ st, batch, limit }) => {
      const h = window.__veyr;
      const elite = () => h.zoneMobs("waste").find((m) => m.key === "wsb");
      for (let i = 0; i <= limit; i += batch) {
        if (elite()?.st === st) return true;
        await h.step(batch);
      }
      return false;
    }, { st, batch, limit });
    assert.ok(found, `${tag}: expected ${st}, elite=${JSON.stringify(await elite())}`);
  };
  const near = async () => {
    const m = await elite();
    await V("aim", m.x, m.z);
    await V("teleport", m.x, m.z - 2.4, "waste");
    await V("aim", m.x, m.z);
  };
  const shot = async (name) => {
    await V("renderMin", 1);
    await V("step", 1);
    await page.screenshot({ path: join(out, `standard-bearer-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 12);
  };
  try {
    await h.ctx.route((u) => u.origin !== new URL(url).origin, (r) => r.abort());
    await h.enter("Banner witness");
    assert.equal((await V("fixed")).hold, true);
    await V("renderMin", 12);
    await V("god", true);
    await h.view("waste", 70, -8.4, 0, 12);
    assert.equal((await elite()).hp, 900);
    await near();
    await stepUntil("tell", 3);
    await V("step", 24);
    assert.equal((await elite()).st, "tell");
    await shot("phase-one-amber-pike");
    await V("god", false);
    const beforeBlock = await hp();
    await V("press", "blockDown");
    await stepUntil("active", 1, 70);
    await V("step", 2);
    await V("press", "blockUp");
    const blocked = beforeBlock - await hp();
    assert.ok(blocked > 0 && blocked < 40, `held guard should reduce pike damage; lost ${blocked} HP`);
    info(`phase one amber pike: held guard took ${blocked} of 40 HP`);

    await V("step", 60);
    await near();
    await V("heal");
    await stepUntil("tell", 3);
    await near();
    await V("step", 51);
    assert.equal((await elite()).st, "tell");
    const beforeParry = await hp();
    await V("press", "blockDown");
    await V("step", 12);
    await V("press", "blockUp");
    assert.equal(await hp(), beforeParry, "timed pike parry prevents damage");
    assert.equal((await elite()).st, "stagger", `timed pike parry staggers the elite (mob=${JSON.stringify(await elite())}; player=${JSON.stringify(await V("state"))})`);
    info("phase one amber pike: timed parry staggered the elite with no damage");

    await V("hitMob", kind, 460);
    assert.equal((await elite()).hp, 440);
    await near();
    await stepUntil("tell", 3);
    await V("step", 28);
    assert.equal((await elite()).st, "tell");
    await shot("phase-two-red-banner");
    const beforePulse = await hp();
    await V("press", "blockDown");
    await stepUntil("active", 1, 90);
    await V("step", 2);
    await V("press", "blockUp");
    const pulse = beforePulse - await hp();
    assert.equal(pulse, 48, "red banner pulse bypasses guard");
    info(`phase two red banner: held guard still took ${pulse} HP`);

    await V("step", 60);
    await near();
    await V("heal");
    await stepUntil("tell", 3);
    await near();
    await V("step", 51);
    assert.equal((await elite()).st, "tell");
    const beforeDodge = await hp();
    await V("press", "dodge");
    assert.equal((await V("state")).action, "dodge");
    await V("step", 22);
    assert.equal(await hp(), beforeDodge, "dodge avoids active strike");
    info("dodge avoided the active strike with no damage");

    assert.equal(await V("soloPlace"), true, "sync the debug teleport to the device's local world before claiming loot");
    const kill = await V("hitMob", kind, 500);
    assert.equal(kill?.alive, false);
    await page.waitForFunction(() => window.__veyr.state().items.includes("mat_ruined_banner:1"), null, { timeout: 60_000 });
    assert.deepEqual(h.errors, []);
    info("defeated the elite; received one Ruined Banner; no browser errors");
  } finally {
    await h.browser.close();
  }
}
