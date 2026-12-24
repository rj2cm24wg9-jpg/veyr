// Two real players at the Keeper of Tolls' balance, one at a desk and one on a phone, in one world on the local realm.
//   npm run mp:build && node scripts/keeper-approach/two.mjs --out <dir> [--tier low|high] [--realm-port 8791] [--web-port 4191]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OX, arg } from "../lib/harness.mjs";
import { launch, newPlayer, sleep, startStack, until } from "../mp/driver.mjs";
import { PANS, TOLL, place } from "../../src/game/world/keeper-approach-run.ts";

const out = arg("out", "/tmp/keeper-approach"), tier = arg("tier", "low");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: Number(arg("realm-port", "8791")), webPort: Number(arg("web-port", "4191")) });
const browser = await launch();
/** The driver's browser with this player's screen and tier, and every line the game tells them: they are gone again in seconds. */
const seat = (size, ctxOpts) => ({
  stack, players: [], renderEvery: 8, size,
  browser: { newContext: async (o) => {
    const ctx = await browser.newContext({ ...o, ...ctxOpts });
    await ctx.addInitScript((t) => {
      try { localStorage.setItem("veyrmarch.quality", t); } catch {}
      window.__told = [];
      setInterval(() => { for (const l of (document.body?.innerText ?? "").split("\n")) if (/toll|stamp|Paid|turn back/i.test(l) && window.__told.at(-1) !== l) window.__told.push(l); }, 60);
    }, tier);
    return ctx;
  } },
});
const both = (f) => Promise.all([A, B].map(f));
const mark = (p) => p.page.evaluate(() => window.__told.push("--"));
const told = (p) => p.page.evaluate(() => window.__told.slice(window.__told.lastIndexOf("--") + 1).join(" | "));
const hears = async (p, re, timeout = 20000) => { const r = await until(async () => re.test(await told(p)), { timeout, every: 80 }); assert.ok(r.ok, `${p.name} is told ${re}: ${await told(p)}`); };
const go = async (p, q) => assert.ok((await p.teleport("kingdom", q.x, q.z)).ok, `${p.name} arrives at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
const shot = async (p, who, name) => {
  const s = await p.state(); await p.V("face", Math.atan2(OX.kingdom + TOLL.x - s.x, TOLL.z - s.z), 0.06);
  await p.page.evaluate(() => window.__veyr.renderMin(1)); await p.frames(3, 90000);
  await p.page.screenshot({ path: join(out, `two-${who}-${tier}-${name}.png`), timeout: 120000 });
  await p.page.evaluate(() => window.__veyr.renderMin(8));
};
const BY = [place(-0.8, 3.2), place(0.9, 3.4)], OFF = { x: -129, z: 0 };
let A, B;

try {
  A = await newPlayer(seat([1280, 720], {}), "Ada");
  B = await newPlayer(seat([390, 844], { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), "Bel", { code: A.code });
  await both((p) => p.V("god", true));
  await go(A, OFF); await hears(A, /A bell tolls ahead/);
  await go(B, OFF); await sleep(2500);

  // both are asked; Ada goes, and Bel's own offer stands
  await both(mark); await Promise.all([go(A, BY[0]), go(B, BY[1])]);
  await both((p) => hears(p, /Toll: two stamps/));
  await sleep(1500); await both(mark); await go(A, OFF); await hears(A, /You turn back\. Nothing owed/);
  await sleep(2000); assert.ok(!/turn back\. /.test(await told(B)), "Bel has not turned back: " + (await told(B)));
  console.log("both are told the price; one turns back, and only that one is let go");

  // one stamp each, in one place at one time: both games strike both, and both are paid
  await both(mark); await go(B, PANS[1]); await hears(B, /One stamp\. Now the other pan/);
  await go(A, BY[0]);
  // whichever comes first in her game, the stamp or herself, she is told where it stands
  await hears(A, /Your friend gave one stamp/);
  await both(mark); await go(A, PANS[0]);
  await both((p) => hears(p, /Paid\. Gold runs along the ruts/));
  await shot(A, "desktop", "paid"); await shot(B, "mobile", "paid");
  console.log("a stamp from each, and it is paid in both games");

  // paid for both: neither is asked again
  await both(mark); await both((p) => go(p, OFF)); await sleep(2500); await Promise.all([go(A, BY[0]), go(B, BY[1])]); await sleep(4000);
  for (const p of [A, B]) assert.ok(!/two stamps|turn back/.test(await told(p)), p.name + " is not asked twice: " + (await told(p)));
  await both((p) => p.page.evaluate(() => window.__veyr.state().zone)).then((z) => assert.deepEqual(z, ["kingdom", "kingdom"]));
  const errors = [A, B].flatMap((p) => p.errors ?? []);
  assert.deepEqual(errors, []);
  console.log("ok:", tier, "no page errors");
} catch (e) {
  for (const p of [A, B]) if (p) { const q = await p.state().catch(() => ({})); console.log(p.name, (q.x - OX.kingdom)?.toFixed(1), q.z?.toFixed(1), q.zone, q.mode, "|", await p.page.evaluate(() => window.__told.join(" | ")).catch(() => "")); await p.page.screenshot({ path: join(out, `two-failed-${p.name}.png`) }).catch(() => {}); }
  throw e;
} finally { await browser.close(); await stack.stop?.(); }
