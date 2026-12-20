// node scripts/brassrail-gnawer.mjs --url http://127.0.0.1:4173/ --out shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "castle";
const key = "dm3";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const { browser, ctx, V, page, enter, errors } = await open({
    url: url.href, width, height, touch, seed: 24,
    query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block",
  });
  const info = (message) => console.log(`ok ${tag}: ${message}`);
  const mobs = () => V("zoneMobs", zone);
  const mob = async (id = key) => (await mobs()).find((m) => m.key === id);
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
  const nextTell = async (attack, distance) => {
    const { m } = await wait({ states: ["idle", "chase", "recover", "stagger"], ready: true });
    await V("teleport", m.x, m.z - distance, zone);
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
    await V("face", yaw + 0.28, 0.62, yaw);
    await V("camDistance", 3.2);
    await V("renderMin", 1);
    await step(4);
    assert.equal((await mob()).attack, attack);
    assert.equal((await mob()).st, "tell");
    await page.screenshot({ path: join(out, `brassrail-gnawer-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 40);
    await V("camDistance", null);
    await V("face", yaw, 0.15);
  };

  try {
    await ctx.route((u) => u.origin !== url.origin, (r) => r.abort());
    const entering = enter("Brassrail Witness");
    entering.catch(() => {});
    await page.locator(".vm-title").waitFor({ timeout: 120_000 });
    await V("renderMin", 40);
    await entering;
    assert.equal((await V("fixed")).hold, true);
    assert.equal(await V("loadZone", zone), true);
    assert.deepEqual((await mobs()).filter((m) => m.k === "mouse").map(({ key, hp, alive }) => [key, hp, alive]),
      [["dm1", 12, true], ["dm2", 12, true], ["dm3", 12, true]]);
    const slab = (await player()).flags.slab;
    for (const id of ["ds1", "ds2"]) {
      const soldier = await mob(id);
      await V("teleport", soldier.x, soldier.z, zone);
      assert.equal((await V("hitMob", "soldier", 100))?.alive, false);
      assert.equal((await mob(id)).alive, false);
    }

    const { p: beforeBlock } = await nextTell("nip", 1);
    await V("press", "blockDown");
    await wait({ states: ["tell"], attack: "nip", left: 0.12 });
    await shot("phase-one-nip", "nip");
    await resolve("nip");
    await V("press", "blockUp");
    const blocked = beforeBlock.hp - (await player()).hp;
    assert.ok(blocked > 0 && blocked < 5, `guard must reduce the 5 HP nip, got ${blocked}`);
    info(`held guard took ${blocked} of 5 HP from the nip`);

    await nextTell("nip", 1);
    const { p: beforeParry } = await wait({ states: ["tell"], attack: "nip", left: 0.065 });
    assert.equal(beforeParry.action, "none");
    await V("press", "blockDown");
    await wait({ states: ["stagger"], attack: "nip" });
    await V("press", "blockUp");
    assert.equal((await player()).hp, beforeParry.hp);
    info("timed parry staggered dm3 without damage");

    assert.equal((await V("hitMob", "mouse", 6))?.dealt, 6);
    assert.equal((await mob()).hp, 6);
    const { p: beforeDash } = await nextTell("rail dash", 2.3);
    await wait({ states: ["tell"], attack: "rail dash", left: 0.5 });
    await shot("phase-two-dash", "rail dash");
    await V("press", "blockDown");
    await resolve("rail dash");
    await V("press", "blockUp");
    const hit = await player();
    assert.equal(beforeDash.hp - hit.hp, 11);
    assert.equal(hit.action, "hurt");
    info("at half HP, the rail dash dealt the full 11 HP through guard");

    await nextTell("rail dash", 2.3);
    info("player recovered from hurt before the next dash tell");
    const { m: incoming, p: ready } = await wait({ states: ["tell"], attack: "rail dash", left: 0.065 });
    assert.equal(ready.action, "none");
    await V("teleport", incoming.x + Math.sin(incoming.yaw) * 1.8, incoming.z + Math.cos(incoming.yaw) * 1.8, zone);
    await V("face", incoming.yaw + Math.PI, 0.15, incoming.yaw + Math.PI);
    const dodged = page.getByText("Dodged", { exact: true }).and(page.locator(".vm-float"));
    assert.equal(await dodged.count(), 0);
    await V("press", "dodge");
    assert.equal((await player()).action, "dodge", `dodge input rejected: ${JSON.stringify(incoming)}`);
    await resolve("rail dash");
    assert.deepEqual((await mobs()).filter((m) => m.st === "active").map((m) => m.key), [key]);
    const contact = await player();
    assert.equal(await dodged.count(), 1, `dash must contact the rolling player: ${JSON.stringify({ incoming, contact })}`);
    assert.equal(contact.hp, ready.hp);
    await wait({ states: ["recover"], attack: "rail dash" });
    assert.equal((await player()).hp, ready.hp);
    info(`rail dash made contact during dodge (Dodged); HP stayed at ${ready.hp}`);
    assert.equal((await player()).flags.slab, slab, "the fight must not change the Weight Hall puzzle flag");
    assert.deepEqual((await mobs()).filter((m) => m.k === "mouse" && m.key !== key).map(({ key, hp, alive }) => [key, hp, alive]),
      [["dm1", 12, true], ["dm2", 12, true]]);
    assert.deepEqual(errors, []);
    info("both other mice untouched; slab flag unchanged; no browser errors");
  } finally {
    await browser.close();
  }
}
