import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "kingdom";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url, width, height, touch, seed: 24, query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block" });
  const { V, page } = h;
  const mob = (key = "kd1") => V("zoneMobs", zone).then((mobs) => mobs.find((m) => m.key === key));
  const hp = () => V("state").then((s) => s.hp);
  const step = (n) => V("step", n);
  const info = (msg) => console.log(`ok ${tag}: ${msg}`);
  const near = async (key = "kd1", distance = 2.1) => {
    const m = await mob(key);
    await V("teleport", m.x, m.z - distance, zone);
    await V("aim", m.x, m.z);
  };
  const nextTell = async () => {
    const found = await page.evaluate(async (zone) => {
      const v = window.__veyr;
      for (let i = 0; i < 120; i++) {
        if (v.zoneMobs(zone).some((m) => m.key === "kd1" && m.st === "tell")) return true;
        await v.step(3);
      }
      return false;
    }, zone);
    assert.ok(found, `${tag}: no tell from kd1 (${JSON.stringify(await mob())})`);
    await near();
  };
  const shot = async (name) => {
    assert.equal((await mob()).st, "tell");
    await V("renderMin", 1);
    await step(1);
    await page.screenshot({ path: join(out, `beacon-deserter-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 40);
  };
  try {
    await h.ctx.route((u) => u.origin !== new URL(url).origin, (r) => r.abort());
    await h.enter("Beacon Witness");
    assert.equal((await V("fixed")).hold, true);
    await V("renderMin", 40);
    await h.view(zone, 100, 89, 0, 12);
    const patrol = (await V("zoneMobs", zone)).filter((m) => m.k === "deserter");
    assert.deepEqual(patrol.map(({ key, hp }) => [key, hp]), [["kd1", 110], ["kd2", 110], ["kd3", 110]]);
    await near();
    assert.equal(await V("soloPlace"), true);
    for (const key of ["kd2", "kd3"]) {
      await near(key, 0);
      assert.equal((await V("hitMob", "deserter", 110))?.alive, false);
      assert.equal((await mob(key)).alive, false);
    }
    await near();
    await nextTell();
    await step(24);
    await shot("phase-one-thrust");
    const beforeBlock = await hp();
    await V("press", "blockDown");
    await step(40);
    await V("press", "blockUp");
    const blocked = beforeBlock - await hp();
    assert.equal(blocked, 8, "held guard reduces the 13 HP thrust");
    info("phase one: held guard took 8 of 13 HP");

    await step(60);
    await near();
    await V("heal");
    await nextTell();
    await step(51);
    assert.equal((await mob()).st, "tell");
    const beforeParry = await hp();
    await V("press", "blockDown");
    await step(12);
    await V("press", "blockUp");
    assert.equal(await hp(), beforeParry, "timed thrust parry prevents damage");
    assert.equal((await mob()).st, "stagger", "timed thrust parry staggers kd1");
    info("phase one: timed parry staggered kd1 with no damage");

    assert.equal((await V("hitMob", "deserter", 55))?.dealt, 55);
    assert.equal((await mob()).hp, 55);
    await near();
    await nextTell();
    await step(32);
    await shot("phase-two-sweep");
    const beforeSweep = await hp();
    await V("press", "blockDown");
    await step(50);
    await V("press", "blockUp");
    assert.equal(beforeSweep - await hp(), 18, "red sweep bypasses guard");
    info("phase two: held guard still took the full 18 HP");

    await step(60);
    await near();
    await V("heal");
    await nextTell();
    await step(69);
    assert.equal((await mob()).st, "tell");
    const beforeDodge = await hp();
    await V("press", "dodge");
    assert.equal((await V("state")).action, "dodge");
    await step(13);
    assert.equal((await mob()).st, "active");
    assert.equal(await hp(), beforeDodge, "dodge avoids the sweep");
    info("phase two: timed dodge avoided the active sweep");
    assert.deepEqual(h.errors, []);
    info("all three beacon spawns present; no browser errors");
  } finally {
    await h.browser.close();
  }
}
