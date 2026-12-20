// node scripts/west-rise-cutpurse.mjs --url http://127.0.0.1:4173/ --out shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "kingdom";
const key = "kb6";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const { browser, ctx, V, page, enter, errors } = await open({
    url: url.href, width, height, touch, seed: 24,
    query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block",
  });
  const info = (message) => console.log(`ok ${tag}: ${message}`);
  const mobs = () => V("zoneMobs", zone);
  const mob = async () => (await mobs()).find((m) => m.key === key);
  const otherBandits = async () => (await mobs()).filter((m) => m.k === "bandit" && m.key !== key)
    .map(({ key, hp, alive }) => [key, hp, alive]);
  const player = () => V("state");
  const step = (n) => V("step", n);
  const wait = async ({ states, attack, left, ready, maxX }) => {
    const result = await page.evaluate(async ({ zone, key, states, attack, left, ready, maxX }) => {
      const v = window.__veyr;
      const getMob = () => v.zoneMobs(zone).find((m) => m.key === key);
      let backstep = 0;
      for (let frame = 0; frame < 540; frame++) {
        const m = getMob();
        const p = v.state();
        if (states.includes(m.st) && (!attack || m.attack === attack) &&
            (left === undefined || m.left <= left) && (!ready || p.action === "none") &&
            (maxX === undefined || m.x <= maxX)) return { m, p, backstep };
        await v.step(1);
        const next = getMob();
        const distance = Math.hypot(m.x - p.x, m.z - p.z);
        const away = ((next.x - m.x) * (m.x - p.x) + (next.z - m.z) * (m.z - p.z)) / distance;
        const facing = Math.sin(m.yaw) * (p.x - m.x) + Math.cos(m.yaw) * (p.z - m.z);
        if (m.st === "chase" && next.st === "chase" && facing > distance * 0.9 && away > 0.04) backstep += away;
      }
      return { m: getMob(), p: v.state(), backstep, timeout: true };
    }, { zone, key, states, attack, left, ready, maxX });
    assert.ok(!result.timeout, `waiting for ${states.join("/")}/${attack ?? "*"}: ${JSON.stringify(result)}`);
    return result;
  };
  const stageWest = async (distance) => {
    const m = await mob();
    await V("teleport", m.x - distance, m.z, zone);
    await V("aim", m.x, m.z);
    return m;
  };
  const nextTell = async (attack, distance) => {
    await wait({ states: ["idle", "chase", "recover", "stagger"], ready: true });
    await stageWest(distance);
    const tell = await wait({ states: ["tell"], attack });
    assert.equal(tell.p.action, "none", `player must be recovered at the next ${attack} tell`);
    if (attack === "crosscut") assert.ok(tell.backstep >= 0.8, `expected a retreat before the crosscut: ${JSON.stringify(tell)}`);
    await V("aim", tell.m.x, tell.m.z);
    return tell;
  };
  const resolve = async (attack) => {
    await wait({ states: ["active"], attack });
    await step(3);
  };
  const shot = async (name, attack) => {
    const { yaw } = await V("lock");
    await V("face", yaw + 0.38, 0.58, yaw);
    await V("camDistance", 3.8);
    await V("renderMin", 1);
    await step(4);
    const m = await mob();
    const p = await player();
    assert.equal(m.attack, attack);
    assert.equal(m.st, "tell");
    assert.ok(Math.cos(m.yaw - Math.atan2(p.x - m.x, p.z - m.z)) > 0.85, `${attack} must face the player`);
    await page.screenshot({ path: join(out, `west-rise-cutpurse-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 40);
    await V("camDistance", null);
    await V("face", yaw, 0.15);
  };

  try {
    await ctx.route((u) => u.origin !== url.origin, (r) => r.abort());
    const entering = enter("Cutpurse Witness");
    entering.catch(() => {});
    await page.locator(".vm-title").waitFor({ timeout: 120_000 });
    await V("renderMin", 40);
    await entering;
    assert.equal((await V("fixed")).hold, true);
    assert.equal(await V("loadZone", zone), true);
    assert.equal((await mob()).hp, 55);
    const neighbours = await otherBandits();
    assert.deepEqual(neighbours, ["kb1", "kb2", "kb3", "kb4", "kb5", "kb7"].map((id) => [id, 55, true]));
    const home = await stageWest(10);
    await wait({ states: ["chase"], maxX: home.x - 5 });

    const { p: beforeBlock } = await nextTell("slash", 1.8);
    await V("press", "blockDown");
    await wait({ states: ["tell"], attack: "slash", left: 0.14 });
    await shot("phase-one-slash", "slash");
    await resolve("slash");
    await V("press", "blockUp");
    const blocked = beforeBlock.hp - (await player()).hp;
    assert.ok(blocked > 0 && blocked < 11, `guard must reduce the 11 HP slash, got ${blocked}`);
    info(`held guard took ${blocked} of 11 HP from the slash`);

    await nextTell("slash", 1.8);
    const { p: beforeParry } = await wait({ states: ["tell"], attack: "slash", left: 0.065, ready: true });
    await V("press", "blockDown");
    await wait({ states: ["stagger"], attack: "slash" });
    await V("press", "blockUp");
    assert.equal((await player()).hp, beforeParry.hp);
    info("timed parry staggered kb6 without damage");

    assert.equal((await V("hitMob", "bandit", 28))?.dealt, 28);
    assert.equal((await mob()).hp, 27);
    const { p: beforeCut, backstep } = await nextTell("crosscut", 1.8);
    info(`at half HP, kb6 moved ${backstep.toFixed(2)} units away before the crosscut tell`);
    await wait({ states: ["tell"], attack: "crosscut", left: 0.5 });
    await shot("phase-two-crosscut", "crosscut");
    await V("press", "blockDown");
    await resolve("crosscut");
    await V("press", "blockUp");
    const hit = await player();
    assert.equal(beforeCut.hp - hit.hp, 17);
    assert.equal(hit.action, "hurt");
    info("the crosscut dealt the full 17 HP through guard");

    await nextTell("crosscut", 1.8);
    info("player recovered from hurt before the next crosscut tell");
    const { m: incoming, p: ready } = await wait({ states: ["tell"], attack: "crosscut", left: 0.065, ready: true });
    await V("teleport", incoming.x + Math.sin(incoming.yaw) * 2, incoming.z + Math.cos(incoming.yaw) * 2, zone);
    await V("face", incoming.yaw + Math.PI, 0.15, incoming.yaw + Math.PI);
    const dodged = page.getByText("Dodged", { exact: true }).and(page.locator(".vm-float"));
    assert.equal(await dodged.count(), 0);
    await V("press", "dodge");
    assert.equal((await player()).action, "dodge");
    await resolve("crosscut");
    assert.deepEqual((await mobs()).filter((m) => m.st === "active").map((m) => m.key), [key]);
    const contact = await player();
    assert.equal(await dodged.count(), 1, `crosscut must contact the rolling player: ${JSON.stringify({ incoming, contact })}`);
    assert.equal(contact.hp, ready.hp);
    await wait({ states: ["recover"], attack: "crosscut" });
    assert.equal((await player()).hp, ready.hp);
    info(`crosscut made contact during dodge (Dodged); HP stayed at ${ready.hp}`);
    assert.deepEqual(await otherBandits(), neighbours);
    assert.deepEqual(errors, []);
    info("all six other bandits untouched; no browser errors");
  } finally {
    await browser.close();
  }
}
