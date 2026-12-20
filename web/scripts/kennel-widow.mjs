// node scripts/kennel-widow.mjs --url http://127.0.0.1:4173/ --out shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "kennel";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url, width, height, touch, seed: 24, query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block" });
  const { V, page } = h;
  const mobs = () => V("zoneMobs", zone);
  const mob = (key = "kn3") => mobs().then((all) => all.find((m) => m.key === key));
  const hp = () => V("state").then((p) => p.hp);
  const step = (n) => V("step", n);
  const info = (message) => console.log(`ok ${tag}: ${message}`);
  const near = async (distance = 1.65, key = "kn3") => {
    const m = await mob(key);
    await V("teleport", m.x, m.z - distance, zone);
    await V("aim", m.x, m.z);
  };
  const until = async (state, attack, left = Infinity, batch = 12) => {
    const m = await page.evaluate(async ({ zone, state, attack, left, batch }) => {
      const v = window.__veyr;
      for (let i = 0; i < 420; i += batch) {
        const m = v.zoneMobs(zone).find((m) => m.key === "kn3");
        if (m.st === state && (!attack || m.attack === attack) && m.left <= left) return m;
        await v.step(batch);
      }
      return null;
    }, { zone, state, attack, left, batch });
    assert.ok(m, `expected ${state}/${attack ?? "*"}; got ${JSON.stringify(await mob())}`);
  };
  const shot = async (name, angle = 0) => {
    const { yaw } = await V("lock");
    if (angle) {
      await V("face", yaw + angle, 0.3, yaw);
      await V("camDistance", 4.2);
    }
    await V("renderMin", 1);
    await step(angle ? 8 : 1);
    await page.screenshot({ path: join(out, `kennel-widow-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 36);
    if (angle) {
      await V("camDistance", null);
      await V("face", yaw, 0.15);
    }
  };
  const nextTell = async (attack) => {
    await until("chase");
    await V("heal");
    await near();
    await until("tell", attack);
  };
  try {
    await h.ctx.route((u) => u.origin !== new URL(url).origin, (r) => r.abort());
    await h.enter("Widow Witness");
    assert.equal((await V("fixed")).hold, true);
    await V("renderMin", 36);
    assert.equal(await V("loadZone", zone), true);
    const all = await mobs();
    assert.deepEqual(all.filter((m) => m.k === "kennel_hound").map(({ key, hp }) => [key, hp]), [["kn1", 85], ["kn2", 85], ["kn3", 85], ["kn4", 85], ["kn5", 85], ["kn6", 85]]);
    assert.ok(all.some((m) => m.key === "knm" && m.alive));
    await near();
    assert.equal(await V("soloPlace"), true);
    for (const key of ["kn4", "kn5"]) {
      await near(0, key);
      assert.equal((await V("hitMob", "kennel_hound", 85))?.alive, false);
      assert.equal((await mob(key)).alive, false);
    }
    await near();
    await until("tell", "bite", 0.55);
    await shot("phase-one-bite", 0.85);
    const beforeBlock = await hp();
    await V("press", "blockDown");
    await until("active", "bite", Infinity, 1);
    await step(5);
    await V("press", "blockUp");
    const blocked = beforeBlock - await hp();
    assert.ok(blocked > 0 && blocked < 16, `guard must reduce the 16 HP bite, got ${blocked}`);
    info(`held guard took ${blocked} of 16 HP from the bite`);

    await nextTell("bite");
    await until("tell", "bite", 0.05, 1);
    const beforeParry = await hp();
    await V("press", "blockDown");
    await until("stagger", "bite", Infinity, 1);
    await V("press", "blockUp");
    assert.equal(await hp(), beforeParry);
    info("timed parry staggered the Widow without damage");

    assert.equal((await V("hitMob", "kennel_hound", 43))?.dealt, 43);
    assert.equal((await mob()).hp, 42);
    await nextTell("widow_sweep");
    await until("tell", "widow_sweep", 0.62);
    await shot("phase-two-sweep");
    const beforeSweep = await hp();
    await V("press", "blockDown");
    await until("active", "widow_sweep", Infinity, 1);
    await step(5);
    await V("press", "blockUp");
    assert.equal(beforeSweep - await hp(), 20);
    info("held guard took the full 20 HP from the circular sweep");

    await nextTell("widow_sweep");
    await until("tell", "widow_sweep", 0.05, 1);
    const beforeDodge = await hp();
    await V("press", "dodge");
    assert.equal((await V("state")).action, "dodge");
    await until("active", "widow_sweep", Infinity, 1);
    await step(5);
    assert.equal(await hp(), beforeDodge);
    assert.equal(await page.getByText("Dodged", { exact: true }).count(), 1);
    info("timed dodge avoided contact inside the sweep");
    assert.deepEqual(h.errors, []);
    info("all six hounds and the Kennelmaster present at load; no browser errors");
  } finally {
    await h.browser.close();
  }
}
