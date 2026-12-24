// How Cookie is met, on the local realm with real clients: the curtains and lamps at his doorway, the first look at him,
// his first blow, and the lanterns that catch at the far gate once he falls.
//   npm run mp:build && node --experimental-strip-types scripts/cookie-sight.mjs --players 1|2 --size 844x390 --out shots
// The heroes walk in themselves and cannot be killed; everything they meet is the game's own.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { cookieFirst } from "../src/game/data/cookieFight.ts";

const count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "8900"));
const size = arg("size", "844x390").split("x").map(Number);
const t0 = Date.now(), log = (...a) => console.error("SIGHT", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 }), browser = await launch();
let failed = false;
const P = [];
const each = (f) => Promise.all(P.map(f));
const shot = (name) => (out ? each((p, i) => p.page.screenshot({ path: join(out, `sight-${size[0]}-${count}p${i + 1}-${name}.png`), timeout: 60000 })) : null);
try {
  const session = { browser, stack, players: [], renderEvery: 6, size, quality: "low" };
  P.push(await newPlayer(session, "Warden"));
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery"]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  for (const p of P) {
    await stack.dev("story", { char: p.char, done: ["q_bell"], at: { q_cookie: 3 }, xp: 900 });
    await p.closeTab();
    await p.reopen();
    await p.V("god", true);
  }
  for (const [i, p] of P.entries()) await p.teleport("castle", i ? 1.2 : 0, 79 - i);
  await each((p) => p.V("face", 0));
  assert.ok((await until(async () => (await Promise.all(P.map((p) => p.V("cookieSight")))).every((s) => s?.ready), { timeout: 40000 })).ok, "the doorway is there");
  for (const s of await Promise.all(P.map((p) => p.V("cookieSight")))) assert.ok(s.curtain > 1.8 && !s.lamps && !s.gate.some(Boolean), "from the gallery it is shut and dark");
  await each((p) => p.V("renderMin", 2));
  await each((p) => p.frames(4));
  await shot("1-gallery");
  // every drawn frame from here: what he does, what is said over him, and whether anything stands in front of him
  await each((p) => p.page.evaluate(() => {
    const rec = (window.__sight = []);
    const tick = () => {
      const v = window.__veyr, b = v.bossState("cookie"), title = document.querySelector(".vm-region"), t = title?.querySelector("div");
      const line = t ? parseFloat(getComputedStyle(t).lineHeight) || parseFloat(getComputedStyle(t).fontSize) * 1.3 : 0;
      rec.push({ st: b?.st, adds: b?.adds, sight: v.cookieSight(), intro: v.lights().intro, tip: !!document.querySelector(".vm-tip"), title: title?.textContent ?? "", lines: t ? Math.round(t.getBoundingClientRect().height / line) : 0, t: v.state().time, body: b?.st === "intro" ? v.bossOnScreen("cookie") : null });
      requestAnimationFrame(tick);
    };
    tick();
  }));
  await each((p, i) => p.walkTo(1200 + (i ? 0.7 : 0), 84.6 - i * 1.2, { near: 0.7, timeout: 40000 }));
  await each((p) => p.V("face", 0));
  assert.ok((await until(async () => (await Promise.all(P.map((p) => p.V("cookieSight")))).every((s) => s.curtain < 0.6 && s.lamps === 1), { timeout: 15000, every: 100 })).ok, "the curtains part and the lamps light");
  await shot("2-parted");
  log("the curtains are open");
  const st = async (p) => (await p.V("bossState", "cookie")).st;
  void each((p, i) => p.walkTo(1200 + (i ? 1 : 0), 92.5 - i, { near: 0.6, timeout: 30000 }).catch(() => {}));
  assert.ok((await until(async () => (await P[0].V("lights")).intro > 0 && (await P[0].V("lights")).intro < 2.2, { timeout: 40000, every: 60 })).ok, "he is shown");
  const looks = await each((p) => p.V("bossOnScreen", "cookie", true));
  await shot("3-reveal");
  looks.forEach((l, i) => { log(`P${i + 1} sees him:`, JSON.stringify(l)); assert.ok(l && !l.front, `P${i + 1}: nothing stands in front of him (${l?.front})`); });
  assert.ok((await until(async () => (await st(P[0])) === "pecktell", { timeout: 40000, every: 40 })).ok, "his first blow is the peck");
  await until(async () => P[0].page.evaluate((at) => { const r = window.__sight, k = r.findIndex((f) => f.st === "pecktell"); return r.at(-1).t - r[k].t > at; }, cookieFirst.tell * 0.4), { timeout: 8000, every: 30 });
  await shot("4-first-blow");
  assert.ok((await until(async () => (await P[0].V("bossState", "cookie")).adds > 0, { timeout: 60000, every: 200 })).ok, "then the toys stand up");
  for (const [i, p] of P.entries()) {
    const rec = await p.page.evaluate(() => window.__sight);
    const intro = rec.filter((r) => r.st === "intro" && r.intro > 0.7 && r.intro < 2.5), tells = rec.filter((r) => r.st === "pecktell");
    const states = rec.map((r) => r.st).filter((s, k, a) => s !== a[k - 1]);
    log(`P${i + 1}:`, states.join(" > "), `| ${intro.length} frames of the reveal, title "${intro[0]?.title}" on ${intro[0]?.lines} line | first blow shown for ${(tells.at(-1)?.t - tells[0]?.t).toFixed(2)}s`);
    assert.ok(intro.length > 2 && intro.every((r) => !r.tip), `P${i + 1}: no hint lies over the reveal`);
    const named = intro.filter((r) => r.title); // the words go by the clock on the wall, the reveal by the frames drawn
    assert.ok(named.length > 2 && named.every((r) => r.title.startsWith("Cookie") && r.lines === 1), `P${i + 1}: his name is one line (${[...new Set(named.map((r) => r.lines))]})`);
    assert.ok(intro.every((r) => r.body), `P${i + 1}: he is in the picture all through it`);
    const first = states.filter((s) => ["pecktell", "slidetell", "call", "beamtell", "bow"].includes(s));
    assert.equal(first[0], "pecktell", `P${i + 1}: the blow comes before the toys`);
    const run = rec.slice(rec.findIndex((r) => r.st === "pecktell")), n = run.findIndex((r) => r.st !== "pecktell");
    const shown = run[n].t - run[0].t;
    assert.ok(shown > cookieFirst.tell - 0.45, `P${i + 1}: it is shown for ${shown.toFixed(2)}s`);
    assert.ok(run.slice(0, n).every((r) => !r.tip), `P${i + 1}: and no hint lies over it`);
  }
  // across the courtyard: the gate the way goes on by, with a bear's paw on it and two cold lanterns
  const gate = async (name) => {
    for (const [i, p] of P.entries()) await p.teleport("castle", -0.8 - i * 1.4, 111.4 - i);
    await each((p) => p.V("face", 0.04));
    await each((p) => p.frames(6));
    await shot(name);
  };
  await gate("5-gate-cold");
  await until(async () => { for (const p of P) await p.V("strike", "cookie", 9999); return ["dying", "dead"].includes(await st(P[0])); }, { timeout: 60000, every: 250 });
  log("he falls");
  // the prize is taken, and the view is the players' own again
  const ok = await until(async () => {
    for (const p of P) if ((await p.state()).mode === "reward") await p.page.locator(".vm-reward button").first().click({ timeout: 3000 }).catch(() => {});
    return (await Promise.all(P.map((p) => p.V("cookieSight")))).every((s) => s.gate.every((g) => g === 1));
  }, { timeout: 120000, every: 400 });
  assert.ok(ok.ok, "the lanterns at the far gate catch");
  await until(async () => (await Promise.all(P.map((p) => p.page.locator(".vm-banner").count()))).every((n) => !n), { timeout: 15000 });
  await gate("6-way-on");
  for (const p of P) assert.deepEqual(p.errors ?? [], [], "no page errors");
  log("PASS");
} catch (e) {
  failed = true;
  log("FAIL", e.message);
  await shot("fail")?.catch(() => {});
} finally {
  await browser.close();
  stack.stop();
}
process.exit(failed ? 1 : 0);
