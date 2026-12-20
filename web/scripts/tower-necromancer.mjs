import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "waste";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url, width, height, touch, seed: 24, query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block" });
  const { V, page } = h;
  const mob = () => V("zoneMobs", zone).then((mobs) => mobs.find((m) => m.key === "wn1"));
  const player = () => V("state");
  const step = (n) => V("step", n);
  const info = (msg) => console.log(`ok ${tag}: ${msg}`);
  const near = async (distance) => {
    const m = await mob();
    await V("teleport", m.x, m.z - distance, zone);
    await V("aim", m.x, m.z);
  };
  const until = async (state, batch = 3, limit = 480) => {
    const found = await page.evaluate(async ({ zone, state, batch, limit }) => {
      const v = window.__veyr;
      for (let i = 0; i <= limit; i += batch) {
        if (v.zoneMobs(zone).some((m) => m.key === "wn1" && m.st === state)) return true;
        await v.step(batch);
      }
      return false;
    }, { zone, state, batch, limit });
    assert.ok(found, `${tag}: expected ${state}: ${JSON.stringify(await mob())}`);
  };
  const shot = async (name) => {
    await V("renderMin", 1);
    await step(1);
    await page.screenshot({ path: join(out, `tower-necromancer-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 24);
  };
  try {
    await h.ctx.route((u) => u.origin !== new URL(url).origin, (r) => r.abort());
    await h.enter("Tower Witness");
    assert.equal((await V("fixed")).hold, true);
    await V("renderMin", 24);
    await h.view(zone, 96, -75, 0, 12);
    const towers = (await V("zoneMobs", zone)).filter((m) => m.k === "necromancer");
    assert.deepEqual(towers.map(({ key, hp }) => [key, hp]), [["wn1", 260], ["wn2", 260], ["wn3", 260]]);
    await near(5);
    await until("tell");
    await step(22);
    assert.equal((await mob()).st, "tell");
    await shot("phase-one-soulfire");
    const beforeSoulfire = (await player()).hp;
    await until("active", 1, 70);
    await step(2);
    assert.equal(beforeSoulfire - (await player()).hp, 36, "phase one uses the original Soulfire damage");
    info("phase one: original Soulfire dealt 36 HP");

    await until("recover");
    await V("heal");
    await near(4);
    assert.equal((await V("hitMob", "necromancer", 130))?.dealt, 130);
    assert.equal((await mob()).hp, 130);
    await until("tell");
    await step(50);
    assert.equal((await mob()).st, "tell");
    await shot("phase-two-ritual");
    const beforeRitual = (await player()).hp;
    await until("active", 1, 105);
    await step(2);
    assert.equal(beforeRitual - (await player()).hp, 44, "uninterrupted ritual deals damage");
    info("phase two: uninterrupted ritual dealt 44 HP");

    await until("recover");
    await V("heal");
    await near(4);
    await until("tell");
    await near(1.35);
    await V("wield", "wpn_copper_sword");
    const beforeLight = (await mob()).hp;
    await V("press", "attackDown");
    await V("press", "attackUp");
    await step(30);
    assert.ok((await mob()).hp < beforeLight, "the light strike landed");
    assert.equal((await mob()).st, "tell", "a light strike does not interrupt the ritual");
    info("phase two: a landed light strike did not interrupt the ritual");

    await near(1.35);
    const beforeHeavy = (await mob()).hp;
    const beforeInterrupt = (await player()).hp;
    await V("press", "attackDown");
    await step(20);
    assert.equal((await player()).action, "charge");
    await V("press", "attackUp");
    assert.equal((await player()).action, "heavy");
    await until("stagger", 1, 50);
    assert.ok((await mob()).hp < beforeHeavy, "the heavy strike landed");
    assert.equal(await page.getByText("Ritual interrupted", { exact: true }).count(), 1);
    await shot("ritual-interrupted");
    await step(100);
    assert.equal((await player()).hp, beforeInterrupt, "no damage at the interrupted ritual's original release");
    info("phase two: a landed heavy strike interrupted the ritual; no pulse damage");
    assert.deepEqual(h.errors, []);
    info("all three tower spawns present; no browser errors");
  } finally {
    await h.browser.close();
  }
}
