// node scripts/twice-oathed.mjs --url http://127.0.0.1:4173/ --out shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "keep";
const key = "bg5";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url: url.href, width, height, touch, seed: 24, query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block" });
  const { V, page } = h;
  const mobs = () => V("zoneMobs", zone);
  const mob = (id = key) => mobs().then((all) => all.find((m) => m.key === id));
  const hp = () => V("state").then((p) => p.hp);
  const step = (n) => V("step", n);
  const info = (message) => console.log(`ok ${tag}: ${message}`);
  const near = async (distance = 1.9, id = key) => {
    const m = await mob(id);
    await V("teleport", m.x, m.z + distance, zone);
    await V("aim", m.x, m.z);
  };
  const until = async (state, attack, left = Infinity, batch = 12) => {
    const m = await page.evaluate(async ({ zone, key, state, attack, left, batch }) => {
      const v = window.__veyr;
      for (let i = 0; i < 540; i += batch) {
        const m = v.zoneMobs(zone).find((m) => m.key === key);
        if (m.st === state && (!attack || m.attack === attack) && m.left <= left) return m;
        await v.step(batch);
      }
      return null;
    }, { zone, key, state, attack, left, batch });
    assert.ok(m, `expected ${state}/${attack ?? "*"}; got ${JSON.stringify(await mob())}`);
  };
  const shot = async (name) => {
    const { yaw } = await V("lock");
    await V("face", yaw - 0.9, 0.34, yaw);
    await V("camDistance", 4.2);
    await V("renderMin", 1);
    await step(8);
    await page.screenshot({ path: join(out, `twice-oathed-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 36);
    await V("camDistance", null);
    await V("face", yaw, 0.15);
  };
  const nextTell = async (attack) => {
    await until("chase");
    await V("heal");
    await near();
    await until("tell", attack);
  };
  const resolve = async (attack) => {
    await until("active", attack, Infinity, 1);
    await step(5);
  };

  try {
    await h.ctx.route((u) => u.origin !== url.origin, (r) => r.abort());
    const entering = h.enter("Oath Witness");
    entering.catch(() => {});
    await page.locator(".vm-title").waitFor({ timeout: 120_000 });
    await V("renderMin", 36);
    await entering;
    assert.equal((await V("fixed")).hold, true);
    assert.equal(await V("loadZone", zone), true);
    assert.deepEqual((await mobs()).filter((m) => m.k === "black_guard").map(({ key, hp, alive }) => [key, hp, alive]),
      ["bg1", "bg2", "bg3", "bg4", "bg5"].map((id) => [id, 170, true]));
    await near();
    assert.equal(await V("soloPlace"), true);
    for (const id of ["bg3", "bg4"]) {
      await near(0, id);
      assert.equal((await V("hitMob", "black_guard", 170))?.alive, false);
      assert.equal((await mob(id)).alive, false);
    }
    await near();
    await until("tell", "oath_thrust", 0.63);
    await shot("phase-one-thrust");
    const beforeBlock = await hp();
    await V("press", "blockDown");
    await resolve("oath_thrust");
    await V("press", "blockUp");
    const blocked = beforeBlock - await hp();
    assert.ok(blocked > 0 && blocked < 24, `guard must reduce the 24 HP thrust, got ${blocked}`);
    info(`held guard took ${blocked} of 24 HP from the thrust`);

    await nextTell("oath_thrust");
    await until("tell", "oath_thrust", 0.05, 1);
    const beforeParry = await hp();
    await V("press", "blockDown");
    await until("stagger", "oath_thrust", Infinity, 1);
    await V("press", "blockUp");
    assert.equal(await hp(), beforeParry);
    info("timed parry staggered bg5 without damage");

    assert.equal((await V("hitMob", "black_guard", 85))?.dealt, 85);
    assert.equal((await mob()).hp, 85);
    await nextTell("oath_overhead");
    await until("tell", "oath_overhead", 0.8);
    await shot("phase-two-overhead");
    const beforeOverhead = await hp();
    await V("press", "blockDown");
    await resolve("oath_overhead");
    await V("press", "blockUp");
    assert.equal(beforeOverhead - await hp(), 28);
    info("held guard took the full 28 HP from the overhead");

    await nextTell("oath_overhead");
    await until("tell", "oath_overhead", 0.05, 1);
    const beforeDodge = await hp();
    await V("press", "dodge");
    assert.equal((await V("state")).action, "dodge");
    await resolve("oath_overhead");
    assert.equal(await hp(), beforeDodge);
    assert.equal(await page.getByText("Dodged", { exact: true }).count(), 1);
    info("timed dodge avoided the delayed overhead");
    assert.deepEqual(h.errors, []);
    info("all five Black Guard spawns present at load; no browser errors");
  } finally {
    await h.browser.close();
  }
}
