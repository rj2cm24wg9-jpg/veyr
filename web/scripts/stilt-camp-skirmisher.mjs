// node scripts/stilt-camp-skirmisher.mjs --url http://127.0.0.1:4173/ --out shots
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const zone = "over";
const key = "g1";

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url: url.href, width, height, touch, seed: 24, query: "?bench=1&seed=24&fixed=1&hold=1&batchSteps=1", serviceWorkers: "block" });
  const { V, page } = h;
  const mobs = () => V("zoneMobs", zone);
  const mob = (id = key) => mobs().then((all) => all.find((m) => m.key === id));
  const hp = () => V("state").then((p) => p.hp);
  const step = (n) => V("step", n);
  const info = (message) => console.log(`ok ${tag}: ${message}`);
  const near = async (distance = 1.6, id = key) => {
    const m = await mob(id);
    await V("teleport", m.x + distance, m.z, zone);
    await V("aim", m.x, m.z);
  };
  const until = async (state, attack, left = Infinity, batch = 6) => {
    const found = await page.evaluate(async ({ zone, key, state, attack, left, batch }) => {
      const v = window.__veyr;
      for (let i = 0; i < 540; i += batch) {
        const m = v.zoneMobs(zone).find((m) => m.key === key);
        if (m.st === state && (!attack || m.attack === attack) && m.left <= left) return true;
        await v.step(batch);
      }
      return false;
    }, { zone, key, state, attack, left, batch });
    assert.ok(found, `expected ${state}/${attack ?? "*"}; got ${JSON.stringify(await mob())}`);
  };
  const shot = async (name) => {
    const { yaw } = await V("lock");
    await V("face", yaw - 0.72, 0.62, yaw);
    await V("camDistance", 3.2);
    await V("renderMin", 1);
    await step(5);
    await page.screenshot({ path: join(out, `stilt-camp-skirmisher-${tag}-${name}.png`), timeout: 120_000 });
    await V("renderMin", 36);
    await V("camDistance", null);
    await V("face", yaw, 0.15);
  };
  const nextTell = async (attack) => {
    await until("chase");
    await V("heal");
    await near();
    await until("tell", attack, Infinity, 1);
  };
  const resolve = async (attack) => {
    await until("active", attack, Infinity, 1);
    await step(5);
  };
  const waitForRecovery = async () => {
    const player = await page.evaluate(async () => {
      const v = window.__veyr;
      for (let i = 0; i < 90 && v.state().action === "hurt"; i++) await v.step(1);
      return v.state();
    });
    assert.equal(player.action, "none", `player not ready after the guarded flurry: ${JSON.stringify(player)}`);
  };
  const waitForDodgeTell = async () => {
    const result = await page.evaluate(async ({ zone, key }) => {
      const v = window.__veyr;
      let interrupted;
      for (let i = 0; i < 360; i++) {
        const player = v.state();
        const mobs = v.zoneMobs(zone);
        const incoming = mobs.find((m) => m.key === key);
        if (incoming.st === "tell" && incoming.attack === "flurry" && incoming.left <= 0.065) {
          if (player.action === "none") return { player, incoming, interrupted };
          interrupted ??= { hp: player.hp, action: player.action, attackers: mobs.filter((m) => m.st === "active").map((m) => m.key) };
        }
        await v.step(1);
      }
      return { interrupted };
    }, { zone, key });
    assert.ok(result.incoming, `no late flurry tell with a recovered player: ${JSON.stringify(result)}`);
    if (result.interrupted) console.log(`${tag}: waited for a clean dodge opportunity after ${JSON.stringify(result.interrupted)}`);
    return result;
  };

  try {
    await h.ctx.route((u) => u.origin !== url.origin, (r) => r.abort());
    const entering = h.enter("Stilt Witness");
    entering.catch(() => {});
    await page.locator(".vm-title").waitFor({ timeout: 120_000 });
    await V("renderMin", 36);
    await entering;
    assert.equal((await V("fixed")).hold, true);
    assert.deepEqual((await mobs()).filter(({ key }) => ["g1", "g2", "g3", "g4", "wl1"].includes(key)).map(({ key, k, alive }) => [key, k, alive]),
      [["g1", "goblin", true], ["g2", "goblin", true], ["g3", "goblin", true], ["g4", "redcap", true], ["wl1", "warlord", true]]);
    for (const id of ["g2", "g3"]) {
      await near(0, id);
      assert.equal((await V("hitMob", "goblin", 30))?.alive, false);
      assert.equal((await mob(id)).alive, false);
    }
    await near();
    await until("chase", undefined, Infinity, 1);
    const start = await mob();
    await V("teleport", start.x + 27, start.z, zone);
    await V("aim", start.x, start.z);
    await until("tell", "stab", Infinity, 1);
    const beforeBlock = await hp();
    await V("press", "blockDown");
    await until("tell", "stab", 0.29, 1);
    await shot("phase-one-stab");
    await resolve("stab");
    await V("press", "blockUp");
    const blocked = beforeBlock - await hp();
    assert.ok(blocked > 0 && blocked < 9, `guard must reduce the 9 HP stab, got ${blocked}`);
    info(`held guard took ${blocked} of 9 HP from the stab`);

    await nextTell("stab");
    await until("tell", "stab", 0.05, 1);
    const beforeParry = await hp();
    await V("press", "blockDown");
    await until("stagger", "stab", Infinity, 1);
    await V("press", "blockUp");
    assert.equal(await hp(), beforeParry);
    info("timed parry staggered g1 without damage");

    assert.equal((await V("hitMob", "goblin", 15))?.dealt, 15);
    assert.equal((await mob()).hp, 15);
    await nextTell("flurry");
    await until("tell", "flurry", 0.55, 1);
    await shot("phase-two-flurry");
    const beforeFlurry = await hp();
    await V("press", "blockDown");
    await resolve("flurry");
    await V("press", "blockUp");
    assert.equal(beforeFlurry - await hp(), 7);
    info("at half HP, the flurry dealt the full 7 HP through guard");

    assert.equal((await V("state")).action, "hurt");
    await waitForRecovery();
    info("player recovered from hurt before the next flurry");
    await until("chase");
    await V("heal");
    await near();
    const { incoming, player: ready } = await waitForDodgeTell();
    const away = Math.atan2(ready.x - incoming.x, ready.z - incoming.z);
    await V("teleport", incoming.x + Math.sin(away) * 1.55, incoming.z + Math.cos(away) * 1.55, zone);
    await V("face", away + Math.PI, 0.15, away);
    const dodged = page.getByText("Dodged", { exact: true });
    assert.equal(await dodged.count(), 0);
    const beforeDodge = await hp();
    await V("press", "dodge");
    assert.equal((await V("state")).action, "dodge", `dodge input was rejected before the flurry: ${JSON.stringify(incoming)}`);
    await resolve("flurry");
    const contact = await V("state");
    assert.equal(await dodged.count(), 1, `flurry must contact the rolling player during invulnerability: ${JSON.stringify({
      incoming, start: [ready.x, ready.z], contact: [contact.x, contact.z, contact.action, contact.hp], flurry: await mob(),
    })}`);
    await until("recover", "flurry", Infinity, 1);
    assert.equal(await hp(), beforeDodge);
    info(`flurry made contact during the dodge (Dodged); HP stayed at ${beforeDodge}`);
    assert.deepEqual(h.errors, []);
    info("g1–g4 and wl1 were present at load; no browser errors");
  } finally {
    await h.browser.close();
  }
}
