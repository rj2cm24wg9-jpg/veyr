// node scripts/chapel-reedjaw.mjs --url http://127.0.0.1:4173/ --out shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "mire";
const key = "mc1";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const { browser, ctx, V, page, enter, errors } = await open({
    url: url.href, width, height, touch, seed: 24,
    query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block",
  });
  const info = (message) => console.log(`ok ${tag}: ${message}`);
  const mobs = () => V("zoneMobs", zone);
  const crocs = async () => (await mobs()).filter((m) => m.k === "croc").map(({ key, hp, alive }) => [key, hp, alive]);
  const mob = async () => (await mobs()).find((m) => m.key === key);
  const player = () => V("state");
  const step = (n) => V("step", n);
  const wait = async ({ states, attack, left, ready }) => {
    const result = await page.evaluate(async ({ zone, key, states, attack, left, ready }) => {
      const v = window.__veyr;
      for (let frame = 0; frame < 540; frame++) {
        const m = v.zoneMobs(zone).find((m) => m.key === key);
        const p = v.state();
        if (states.includes(m.st) && (!attack || m.attack === attack) &&
            (left === undefined || m.left <= left) && (!ready || p.action === "none")) return { m, p };
        await v.step(1);
      }
      return { m: v.zoneMobs(zone).find((m) => m.key === key), p: v.state(), timeout: true };
    }, { zone, key, states, attack, left, ready });
    assert.ok(!result.timeout, `waiting for ${states.join("/")}/${attack ?? "*"}: ${JSON.stringify(result)}`);
    return result;
  };
  const nextTell = async (attack) => {
    const { m } = await wait({ states: ["idle", "chase", "recover", "stagger"], ready: true });
    await V("teleport", m.x, m.z - 1.6, zone);
    await V("aim", m.x, m.z);
    const tell = await wait({ states: ["tell"], attack });
    assert.equal(tell.p.action, "none", `player must be recovered at the next ${attack} tell`);
    return tell;
  };
  const resolve = async (attack) => {
    await wait({ states: ["active"], attack });
    await step(3);
  };
  const shot = async (name, attack) => {
    const { yaw } = await V("lock");
    await V("face", yaw + 0.5, 0.75, yaw);
    await V("camDistance", 4.2);
    await V("renderMin", 1);
    await step(4);
    const m = await mob();
    const p = await player();
    assert.equal(m.attack, attack);
    assert.equal(m.st, "tell");
    if (attack === "bite") assert.ok(Math.cos(m.yaw - Math.atan2(p.x - m.x, p.z - m.z)) > 0.85, "bite must face the player");
    await page.screenshot({ path: join(out, `chapel-reedjaw-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 40);
    await V("camDistance", null);
    await V("face", yaw, 0.15);
  };

  try {
    await ctx.route((u) => u.origin !== url.origin, (r) => r.abort());
    const entering = enter("Reedjaw Witness");
    entering.catch(() => {});
    await page.locator(".vm-title").waitFor({ timeout: 120_000 });
    await V("renderMin", 40);
    await entering;
    assert.equal((await V("fixed")).hold, true);
    assert.equal(await V("loadZone", zone), true);
    assert.deepEqual(await crocs(), ["mc1", "mc2", "mc3", "mc4"].map((id) => [id, 160, true]));

    const { p: beforeBlock } = await nextTell("bite");
    await V("press", "blockDown");
    await wait({ states: ["tell"], attack: "bite", left: 0.14 });
    await shot("phase-one-bite", "bite");
    await resolve("bite");
    await V("press", "blockUp");
    const blocked = beforeBlock.hp - (await player()).hp;
    assert.ok(blocked > 0 && blocked < 24, `guard must reduce the 24 HP bite, got ${blocked}`);
    info(`held guard took ${blocked} of 24 HP from the bite`);

    await nextTell("bite");
    const { p: beforeParry } = await wait({ states: ["tell"], attack: "bite", left: 0.065, ready: true });
    await V("press", "blockDown");
    await wait({ states: ["stagger"], attack: "bite" });
    await V("press", "blockUp");
    assert.equal((await player()).hp, beforeParry.hp);
    info("timed parry staggered mc1 without damage");

    assert.equal((await V("hitMob", "croc", 80))?.dealt, 80);
    assert.equal((await mob()).hp, 80);
    const { p: beforeSweep, m: sweep } = await nextTell("tail sweep");
    assert.ok(sweep.left > 0.95, "the circular sweep must have a longer tell than the bite");
    await wait({ states: ["tell"], attack: "tail sweep", left: 0.55 });
    await shot("phase-two-tail-sweep", "tail sweep");
    await V("press", "blockDown");
    await resolve("tail sweep");
    await V("press", "blockUp");
    const hit = await player();
    assert.equal(beforeSweep.hp - hit.hp, 26);
    assert.equal(hit.action, "hurt");
    info("at half HP, the delayed tail sweep dealt the full 26 HP through guard");

    await nextTell("tail sweep");
    info("player recovered from hurt before the next tail sweep tell");
    const { m: incoming, p: ready } = await wait({ states: ["tell"], attack: "tail sweep", left: 0.065, ready: true });
    await V("teleport", incoming.x + Math.sin(incoming.yaw) * 1.8, incoming.z + Math.cos(incoming.yaw) * 1.8, zone);
    await V("face", incoming.yaw + Math.PI, 0.15, incoming.yaw + Math.PI);
    const dodged = page.getByText("Dodged", { exact: true }).and(page.locator(".vm-float"));
    assert.equal(await dodged.count(), 0);
    await V("press", "dodge");
    assert.equal((await player()).action, "dodge");
    await resolve("tail sweep");
    assert.deepEqual((await mobs()).filter((m) => m.st === "active").map((m) => m.key), [key]);
    const contact = await player();
    assert.equal(await dodged.count(), 1, `sweep must contact the rolling player: ${JSON.stringify({ incoming, contact })}`);
    assert.equal(contact.hp, ready.hp);
    await wait({ states: ["recover"], attack: "tail sweep" });
    assert.equal((await player()).hp, ready.hp);
    info(`tail sweep made contact during dodge (Dodged); HP stayed at ${ready.hp}`);
    assert.deepEqual((await crocs()).filter(([id]) => id !== key), ["mc2", "mc3", "mc4"].map((id) => [id, 160, true]));
    assert.deepEqual(errors, []);
    info("all three other crocodiles untouched; no browser errors");
  } finally {
    await browser.close();
  }
}
