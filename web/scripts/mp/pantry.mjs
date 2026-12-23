// HOME-02: two real clients on Low share one pantry shelf on the local realm: built, filled, taken from, eaten, reloaded.
//   npm run mp:build && node scripts/mp/pantry.mjs [--out dir]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg } from "../lib/harness.mjs";
import { WEB, launch, newPlayer, startStack, until as poll } from "./driver.mjs";

const out = arg("out", join(WEB, "scripts", "mp", "out"));
mkdirSync(out, { recursive: true });
// the driver's until() answers { ok }, which is always truthy: unwrap it, so that an assertion on it can fail
const until = async (fn, o) => (await poll(fn, o)).ok;
const t0 = Date.now();
const say = (t) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s ${t}`);
const stack = await startStack({ realmPort: Number(arg("realm-port", 8791)), webPort: Number(arg("web-port", 4178)) });
const browser = await launch();
const session = { browser, stack, players: [], size: [960, 540], renderEvery: Number(arg("render-every", 6)) };
const AT = { x: Number(arg("x", 13)), z: Number(arg("z", -38)) };
const PRESERVE = "cons_home_preserve";
let failed = false;
try {
  const a = await newPlayer(session, "Ana");
  say("Ana made a world");
  const b = await newPlayer(session, "Bea", { code: a.code });
  say("Bea joined it");
  const both = [a, b];
  const shot = async (p, name) => { await p.frames(3); await p.page.screenshot({ path: join(out, name + ".png"), timeout: 120000 }); };
  const jars = (p) => p.V("pantry").then((s) => s.shelves.map((x) => x.jars).join());
  const agree = async (n, what) => {
    const ok = await until(async () => (await Promise.all(both.map(async (p) => (await jars(p)) === String(n) && (await p.V("pantry")).drawn === n))).every(Boolean), { timeout: 20000 });
    assert.ok(ok, `${what}: ${JSON.stringify(await Promise.all(both.map((p) => p.V("pantry"))))}`);
    say(`both screens: ${n} jar(s) — ${what}`);
  };
  const push = async (p, re) => assert.ok(await until(() => p.press(re), { timeout: 10000 }), `${p.name}: no live button ${re}`);
  const face = async (p) => { await p.V("aim", AT.x, AT.z); await p.V("camDistance", 4.5); };
  const open = async (p) => {
    assert.ok(await until(async () => {
      if (await p.page.locator(".vm-pantry").count()) return true;
      await p.V("aim", AT.x, AT.z);
      await p.V("press", "interact");
      return false;
    }, { timeout: 30000, every: 700 }), p.name + " could not open the shelf");
  };
  const idle = (p) => until(async () => !(await p.V("pantry")).busy, { timeout: 20000 });
  const count = async (p, def) => (await p.character()).items.filter((s) => s.def === def).reduce((n, s) => n + s.count, 0);

  assert.ok(await until(async () => (await a.V("pantry")).ready && (await b.V("pantry")).ready, { timeout: 20000 }), "the realm answered with its shelves");
  for (const [def, n] of [["mat_wood", 6], ["mat_fibre", 2], ["mat_stone", 2], ["mat_meat", 4], ["herb_marigold", 2]]) await stack.dev("give", { char: a.char, def, n });
  await a.V("refresh");
  await Promise.all([a.teleport("over", AT.x - 1, AT.z + 2.6), b.teleport("over", AT.x + 1.2, AT.z + 2.4)]);
  for (const p of both) { await p.V("setHour", 16.5); await face(p); }
  await shot(a, "1-before-ana");

  // built through the real build panel
  await a.V("press", "build").catch(() => {});
  if (!(await a.V("pantry")).building) await a.press(/^Pantry/);
  assert.ok(await until(async () => (await a.V("pantry")).building, { timeout: 8000 }), "build mode opens online");
  await a.frames(3);
  const valid = await until(async () => { const s = await a.V("pantry"); return s.building && !s.issue; }, { timeout: 15000 });
  assert.ok(valid, "a place for it: " + (await a.V("pantry")).issue);
  await shot(a, "2-build-ana");
  await push(a, /^Place/);
  await agree(0, "Ana built a shelf");
  Object.assign(AT, (await a.V("pantry")).shelves[0]);
  await a.V("press", "build").catch(() => {});
  if ((await a.V("pantry")).building) await a.page.evaluate(() => document.querySelector('[aria-label="Exit build mode"]')?.click());

  const step = () => Promise.all([a.teleport("over", AT.x - 0.6, AT.z + 1.9), b.teleport("over", AT.x + 0.9, AT.z + 1.8)]);
  await step();
  await open(a);
  for (const n of [2, 4]) { await push(a, /^Put up/); await agree(n, "Ana put up a batch"); await idle(a); }
  await shot(a, "3-panel-ana");
  await push(a, /^Take a jar/); await agree(3, "Ana took one"); await idle(a);
  await push(a, /^Leave a jar/); await agree(4, "Ana left it again"); await idle(a);
  await a.page.evaluate(() => document.querySelector('[aria-label="Close the pantry shelf"]').click());
  await Promise.all(both.map(face));
  await Promise.all([shot(a, "4-stocked-ana"), shot(b, "4-stocked-bea")]);

  await b.V("takeBlow", 40);
  await b.V("beat");
  const hurt = (await b.state()).hp;
  await open(b);
  await shot(b, "5-panel-bea");
  await push(b, /^Eat a jar/);
  await agree(3, "Bea ate one at the shelf"); await idle(b);
  assert.ok(await until(async () => (await b.state()).hp >= hurt + 30, { timeout: 8000 }), `Bea healed from ${hurt} to ${(await b.state()).hp}`);
  say(`Bea: ${hurt} → ${(await b.state()).hp} health`);
  assert.equal(await count(b, PRESERVE), 0);
  await push(b, /^Take a jar/); await agree(2, "Bea took one away"); await idle(b);
  assert.equal(await count(b, PRESERVE), 1);

  // both press for the last two jars at the same moment: no jar is made or lost
  await a.V("refresh"); await open(a);
  await Promise.all(both.map((p) => push(p, /^Take a jar/)));
  await agree(0, "both reached at once for the last two");
  assert.deepEqual([await count(a, PRESERVE), await count(b, PRESERVE)], [1, 2]);
  await idle(a); await push(a, /^Leave a jar/); await agree(1, "Ana put hers back");

  for (const p of both) { await p.closeTab(); }
  await Promise.all(both.map((p) => p.reopen()));
  await agree(1, "after both reloaded");
  for (const p of both) { await p.V("setHour", 16.5); }
  await step();
  await Promise.all(both.map(face));
  await Promise.all([shot(a, "6-reloaded-ana"), shot(b, "6-reloaded-bea")]);
  for (const p of both) { assert.deepEqual(p.rpcFails, []); assert.deepEqual(p.errors, []); }
  say("PASS");
} catch (e) {
  failed = true;
  say("FAIL " + (e?.stack ?? e));
  for (const p of session.players) {
    console.log(p.name, JSON.stringify(p.rpcFails), JSON.stringify(p.errors).slice(0, 600), (await p.page.locator("body").innerText().catch(() => "")).replace(/\n+/g, " | ").slice(0, 500));
    await p.page.screenshot({ path: join(out, "fail-" + p.name + ".png"), timeout: 60000 }).catch(() => {});
  }
} finally {
  await browser.close();
  await stack.stop?.();
  await stack.close?.();
}
process.exit(failed ? 1 : 0);
