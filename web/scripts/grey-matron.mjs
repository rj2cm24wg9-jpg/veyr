// node scripts/grey-matron.mjs [--url http://127.0.0.1:4173/] [--out dir]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url, width, height, touch, seed: 24, query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block" });
  const { V, page } = h;
  const mob = () => V("zoneMobs", "over").then((mobs) => mobs.find((m) => m.key === "w7"));
  const player = () => V("state");
  const step = (n) => V("step", n);
  const info = (msg) => console.log(`ok ${tag}: ${msg}`);
  const until = async (state, attack, left, limit = 540, batch = 12) => {
    const found = await page.evaluate(async ({ state, attack, left, limit, batch }) => {
      const v = window.__veyr;
      for (let i = 0; i <= limit; i += batch) {
        const m = v.zoneMobs("over").find((m) => m.key === "w7");
        if (m.st === state && (!attack || m.attack === attack) && (left == null || m.left <= left)) return m;
        if (i < limit) await v.step(batch);
      }
      return null;
    }, { state, attack, left, limit, batch });
    assert.ok(found, `${tag}: expected ${state}/${attack ?? "*"}: ${JSON.stringify(await mob())}`);
    return found;
  };
  const near = async (distance) => {
    const m = await mob();
    await V("teleport", m.x, m.z - distance, "over");
    await V("face", 0, 0.15);
  };
  const inLane = async (distance) => {
    const m = await mob();
    await V("teleport", m.x + Math.sin(m.yaw) * distance, m.z + Math.cos(m.yaw) * distance, "over");
    await V("face", m.yaw + Math.PI, 0.15);
  };
  const shot = async (name) => {
    if (!out) return;
    await V("renderMin", 1);
    await step(1);
    await page.screenshot({ path: join(out, `grey-matron-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 24);
  };
  try {
    await h.ctx.route((u) => u.origin !== new URL(url).origin, (r) => r.abort());
    await h.enter("Matron Witness");
    assert.equal((await V("fixed")).hold, true);
    await V("renderMin", 24);
    await V("setHour", 13);
    await V("setWeather", "clear");
    const wolves = (await V("zoneMobs", "over")).filter((m) => m.k === "wolf");
    assert.deepEqual(wolves.map(({ key, hp }) => [key, hp]), [["w1", 34], ["w2", 34], ["w3", 34], ["w4", 34], ["w5", 34], ["w6", 34], ["w7", 80]]);
    await near(3.4);
    await until("tell", "pounce", 0.52);
    await shot("phase-one-pounce");
    await inLane(1.12);
    const beforeBlock = (await player()).hp;
    await V("press", "blockDown");
    await until("active", "pounce", null, 70, 1);
    await step(3);
    await V("press", "blockUp");
    const blocked = beforeBlock - (await player()).hp;
    assert.ok(blocked > 0 && blocked < 11, `guard should reduce the 11 HP pounce, took ${blocked}`);
    info(`held guard took ${blocked} of 11 HP from the pounce`);

    await until("recover");
    await V("heal");
    await near(3.4);
    await until("tell", "pounce", 0.045, 540, 1);
    await inLane(1.12);
    const beforeParry = (await player()).hp;
    await V("press", "blockDown");
    await until("stagger", "pounce", null, 18, 1);
    await V("press", "blockUp");
    assert.equal((await player()).hp, beforeParry, "timed parry staggers without damage");
    info("timed parry staggered the Matron without damage");

    await near(3.4);
    assert.equal((await V("hitMob", "wolf", 40))?.dealt, 40);
    assert.equal((await mob()).hp, 40);
    const charge = await until("tell", "matron_charge", 0.56);
    const target = await player();
    assert.ok(Math.abs(charge.x - target.x) > 2.5 && Math.abs(charge.z - target.z) < 1, "charge winds up at a flank, not in front of the player");
    await V("aim", charge.x, charge.z);
    await shot("phase-two-side-charge");
    await inLane(1.12);
    const beforeChargeBlock = (await player()).hp;
    await V("press", "blockDown");
    await until("active", "matron_charge", null, 70, 1);
    await step(4);
    await V("press", "blockUp");
    const chargeBlocked = beforeChargeBlock - (await player()).hp;
    assert.ok(chargeBlocked > 0 && chargeBlocked < 18, `guard should reduce the 18 HP charge, took ${chargeBlocked}`);
    info(`held guard took ${chargeBlocked} of 18 HP from the side charge`);

    const nextCharge = async () => {
      await until("chase");
      await V("heal");
      await near(3.4);
      await until("tell", "matron_charge");
      await until("tell", "matron_charge", 0.045, 70, 1);
    };
    await nextCharge();
    await inLane(1.12);
    const beforeChargeParry = (await player()).hp;
    await V("press", "blockDown");
    await until("stagger", "matron_charge", null, 18, 1);
    await V("press", "blockUp");
    assert.equal((await player()).hp, beforeChargeParry, "timed charge parry staggers without damage");
    info("timed parry staggered the Matron out of the side charge");

    await nextCharge();
    await inLane(0.65);
    const beforeRoll = (await player()).hp;
    await V("press", "dodge");
    assert.equal((await player()).action, "dodge");
    await until("active", "matron_charge", null, 18, 1);
    await step(8);
    assert.equal((await player()).hp, beforeRoll, "dodge avoids the side charge");
    assert.equal(await page.getByText("Dodged", { exact: true }).count(), 1);
    info("phase two moved to a flank, marked the charge, and a timed dodge avoided it");
    assert.deepEqual(h.errors, []);
    info("all seven wolf spawns present; no browser errors");
  } finally {
    await h.browser.close();
  }
}
