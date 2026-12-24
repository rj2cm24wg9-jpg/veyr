// Two real players on the way down to the Shift Below, one at a desk and one on a phone, in one world on the local realm.
//   npm run mp:build && node scripts/shift-approach/two.mjs --out <dir> [--tier low|high] [--realm-port 8791] [--web-port 4191]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OX, arg } from "../lib/harness.mjs";
import { launch, newPlayer, sleep, startStack, until } from "../mp/driver.mjs";
import { mineCenter } from "../../src/game/data/mining.ts";
import { GROVE } from "../../src/game/world/warden-line.ts";
import { CRANKS, DIAL, LANDING, TREADLE } from "../../src/game/world/shift-approach-run.ts";

const out = arg("out", "/tmp/shift-approach"), tier = arg("tier", "low");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: Number(arg("realm-port", "8791")), webPort: Number(arg("web-port", "4191")) });
const browser = await launch();
/** The driver's browser with this player's screen and tier, and a note of the line's state as the graphics card is given it. */
const seat = (size, ctxOpts) => ({
  stack, players: [], renderEvery: 8, size,
  browser: { newContext: async (o) => {
    const ctx = await browser.newContext({ ...o, ...ctxOpts });
    await ctx.addInitScript((t) => {
      try { localStorage.setItem("veyrmarch.quality", t); } catch {}
      const gl = WebGL2RenderingContext.prototype, where = gl.getUniformLocation, set = gl.uniform1f, ours = new WeakMap();
      window.__line = { uLit: 0, uRed: 0, uSeal: 0, uTurn: 0, uBack: 0, uGold: 0, uWave: 1, uPress: 0, uCall: 0 }; window.__reds = 0;
      gl.getUniformLocation = function (p, n) { const l = where.call(this, p, n); if (l && n in window.__line) ours.set(l, n); return l; };
      gl.uniform1f = function (l, v) { const n = l && ours.get(l); if (n) { if (n === "uRed" && v > 0 && window.__line.uRed === 0) window.__reds++; window.__line[n] = v; } return set.call(this, l, v); };
    }, tier);
    return ctx;
  } },
});
const both = (f) => Promise.all([A, B].map(f));
const line = (p) => p.page.evaluate(() => ({ ...window.__line, reds: window.__reds }));
const says = (p, re, timeout = 15000) => until(async () => re.test(await p.page.evaluate(() => document.body.innerText)), { timeout, every: 60 });
const go = (p, x, z) => p.teleport("mine", x, z);
const face = (p, pitch = 0.12) => p.state().then((s) => p.V("face", Math.atan2(OX.mine + LANDING.x - s.x, LANDING.z - s.z), pitch));
const shot = async (p, who, name) => {
  await p.page.evaluate(() => window.__veyr.renderMin(1)); await p.frames(3, 90000);
  await p.page.screenshot({ path: join(out, `two-${who}-${tier}-${name}.png`), timeout: 120000 });
  await p.page.evaluate(() => window.__veyr.renderMin(8));
};
const HALL = [mineCenter(38), 38], MOUTH = [1, 2.6], BACK = [mineCenter(50) - 0.4, 50], NEAR = [0.6, LANDING.z - 4], BESIDE = [-2.2, LANDING.z - 5.2];
let A, B;

try {
  A = await newPlayer(seat([1280, 720], {}), "Ada");
  B = await newPlayer(seat([390, 844], { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), "Bel", { code: A.code });
  await both((p) => p.V("god", true));
  await go(A, ...NEAR); await go(B, ...BESIDE); await both((p) => p.frames(4, 60000));
  assert.ok((await both(line)).every((l) => l.uSeal === 1 && l.uLit === 0 && l.reds === 0), "held down and dark for both while Bram stands");

  // Ada goes and beats Bram with her own blade; Bel is still down here, and sees the roots let go
  await go(B, ...BACK);
  await stack.dev("give", { char: A.char, def: "wpn_grave_blade", n: 1, equip: true });
  await A.teleport("over", GROVE.x - 3, GROVE.z - 2);
  const bram = () => A.V("bossState", "bram");
  assert.ok((await until(async () => !["dormant", "intro"].includes((await bram()).st), { timeout: 40000 })).ok, "he wakes");
  assert.ok((await until(async () => { await A.V("strike", "bram", 50); return ["dying", "dead"].includes((await bram()).st); }, { timeout: 90000, every: 280 })).ok, "beaten: " + JSON.stringify(await bram()));
  assert.ok((await until(async () => { await A.clearModals(); return (await line(B)).uSeal === 0; }, { timeout: 30000 })).ok, "the roots let go for Bel: " + JSON.stringify(await line(B)));
  await until(async () => { await both((p) => p.clearModals()); return (await both((p) => p.state())).every((q) => q.mode === "play"); });
  await go(B, ...MOUTH); await go(A, ...BACK);
  assert.ok((await until(async () => (await both(line)).every((l) => l.uLit > 0.95), { timeout: 20000 })).ok, "Ada's walk lights the lamps for Bel, back at the mouth");
  console.log("the roots let go for both, and one player's lamps are lit for the other");
  await sleep(5000);

  // Ada goes in, Bel watches from the line; Ada turns back, and it is called off for both
  const before = await both(line);
  await go(B, ...BACK); await go(A, ...BESIDE);
  assert.ok((await until(async () => (await both(line)).every((l, i) => l.reds > before[i].reds), { timeout: 6000, every: 50 })).ok, "the bells light the line red for both");
  assert.ok((await until(async () => (await both(line)).every((l) => l.uBack === 1), { timeout: 3000, every: 50 })).ok, "and the way back green");
  const back = go(A, ...BACK);
  assert.ok((await says(A, /The bells stop/)).ok, "called off"); await back;
  await sleep(1500); assert.ok((await both(line)).every((l) => l.uRed === 0 && l.uBack === 0), "and the line is dull again for both");
  console.log("bells for both; called off when she turned back");

  // Bel reads the dial at the mouth while Ada brings the cage down, sixty metres below
  await go(B, DIAL.x - 2, DIAL.z - 3.6); await B.V("face", 0.3, 0.08); await B.frames(3, 60000);
  assert.ok((await line(B)).uTurn > 1.5, "the needle stands at the top");
  await go(A, ...BESIDE);
  assert.ok((await until(async () => (await line(B)).uTurn < -1.5, { timeout: 30000 })).ok, "and drops as the cage does: " + JSON.stringify(await line(B)));
  await shot(B, "mobile", "dial");
  await go(A, ...HALL); assert.ok((await until(async () => (await line(B)).uTurn > 1.8, { timeout: 40000 })).ok, "and climbs as it is hauled up");
  await sleep(1500); console.log("the dial at the mouth follows the cage for a friend who is not there");

  // both go in; the picture is of the bells, and then of the cage
  await both((p) => p.frames(2, 60000));
  // listened for from before they set out: the words are gone again in a few seconds
  const heard = Promise.all([A, B].map((p) => says(p, /Look in the cage|clear of the red/, 45000)));
  await Promise.all([go(A, ...BESIDE), go(B, ...NEAR)]); await both((p) => face(p));
  for (const [i, q] of (await heard).entries()) assert.ok(q.ok, [A, B][i].name + " is told");
  await sleep(4500);
  await both(async (p) => { await p.clearModals(); await face(p); });
  await shot(A, "desktop", "landed"); await shot(B, "mobile", "landed");
  // it keeps time for both until one of them has crossed: Bel, at the line, is told of Ada's crossing and it comes to rest for her too
  const crossed = Promise.all([says(A, /Across, between the bells/, 60000), says(B, /Your friend is across/, 60000)]);
  for (let n = 0; n < 6; n++) {
    await until(async () => (await line(A)).uCall === 1, { timeout: 30000, every: 50 });
    await go(A, LANDING.x - 2.1, LANDING.z); await sleep(700); await go(A, LANDING.x + 3.2, LANDING.z); await sleep(1200);
    if (await A.page.evaluate(() => /Across, between the bells/.test(document.body.innerText))) break;
  }
  for (const [i, q] of (await crossed).entries()) assert.ok(q.ok, [A, B][i].name + " is told of the crossing");
  await until(async () => (await both(line)).every((l) => l.uCall === 1), { timeout: 30000 }); await sleep(1500);
  console.log("crossed by one, at rest for both");
  const reds = (await both(line)).map((l) => l.reds);
  await sleep(12000);
  assert.deepEqual((await both(line)).map((l) => l.reds), reds, "it stays down while they are there");
  for (const p of [A, B]) {
    await p.V("teleport", OX.mine + LANDING.x + (p === A ? -1 : 1), LANDING.z - 1.3, "mine"); await p.frames(3, 60000);
    await p.V("interact"); assert.ok((await says(p, /Empty\. The bar/)).ok, p.name + " looks in");
  }
  console.log("down for both, and each can look into it");

  assert.ok((await both(line)).every((l) => l.uBack > 0.5), "the way back shows for both while it waits");

  // Ada stands on the treadle; it goes up for Bel too, and the gold runs past both of them
  assert.ok((await both(line)).every((l) => l.uCall === 1 && l.uGold === 0), "the treadle's lamp is lit for both");
  const clean = Promise.all([A, B].map((p) => says(p, /clean lift/, 60000)));
  await go(B, ...BACK); await go(A, TREADLE.x, TREADLE.z);
  assert.ok((await until(async () => (await line(B)).uPress === 1, { timeout: 15000 })).ok, "Bel sees it go down under Ada");
  assert.ok((await until(async () => (await both(line)).every((l) => l.uGold === 1), { timeout: 30000 })).ok, "and gold for both: " + JSON.stringify(await both(line)));
  for (const [i, q] of (await clean).entries()) assert.ok(q.ok, [A, B][i].name + " is told");
  await both((p) => face(p)); await shot(A, "desktop", "gold"); await shot(B, "mobile", "gold");
  // Bel comes in late: the game closed and opened again, while Ada is still on the treadle
  await B.closeTab(); await B.reopen(); await B.V("god", true);
  assert.equal((await line(B)).uGold, 0, "she has missed it");
  const told = says(B, /made a clean lift before you came/, 30000);
  await go(B, ...BACK);
  assert.ok((await told).ok, "Bel is told, late");
  const now = await both(line);
  assert.deepEqual(now.map((l) => [l.uGold, l.uTurn > 1.8, l.uCall, l.uRed]), [[1, true, 0, 0], [1, true, 0, 0]], "one line for both: " + JSON.stringify(now));
  await face(B); await shot(B, "mobile", "late");
  console.log("a friend who joins after it finds the gold burning, and is told");
  if (process.argv.includes("--note")) {
    // the same with nobody on the treadle to go by: only her friend's note can tell her (ZoneBuild.share, PlayerState.zs)
    const again = async (x, z) => { await B.teleport("over", GROVE.x - 30, GROVE.z - 30); await go(A, x, z); await sleep(8000); await go(B, ...MOUTH); await sleep(2500); return both(line); };
    let l = await again(...HALL);
    assert.deepEqual(l.map((q) => [q.uGold, q.uTurn > 1.8]), [[1, true], [1, true]], "gold with Ada back in the hall: " + JSON.stringify(l));
    await B.V("face", 0, 0.05); await shot(B, "mobile", "late-mouth");
    await go(A, ...BESIDE); await until(async () => (await line(A)).uCall === 1, { timeout: 20000 });
    l = await again(LANDING.x, LANDING.z - 7.9);
    assert.deepEqual(l.map((q) => [q.uGold, q.uCall, q.uTurn < -1.5]), [[0, 1, true], [0, 1, true]], "down, with Ada waiting at the line: " + JSON.stringify(l));
    console.log("and by Ada's note alone: gold with nobody on the treadle, and a cage that is down");
    await go(A, TREADLE.x, TREADLE.z); assert.ok((await until(async () => (await both(line)).every((q) => q.uGold === 1), { timeout: 30000 })).ok, "wound up again, gold for both");
  }
  await go(B, ...BESIDE); assert.ok((await until(async () => (await both(line)).every((l) => l.uGold === 0), { timeout: 15000 })).ok, "Bel brings it down again, and the gold goes out for both");
  assert.ok((await until(async () => (await both(line)).every((l) => l.uCall === 1), { timeout: 20000 })).ok, "down once more");
  await go(A, ...NEAR);
  console.log("one stands on the treadle, both see it wind and the gold run; the other brings it down again");

  // Bel closes the game beside it and comes back: it is down, and falls on nobody
  await B.V("god", false); await B.V("beat"); await sleep(1500);
  await B.closeTab(); await B.reopen(); 
  // a shared realm wakes you in Hearthfen after a reload in the mine (Game.ts asks whether it can be mined only later), so she comes back down
  await go(B, ...NEAR); await B.V("god", false); await sleep(4000);
  const l = await line(B); assert.deepEqual([l.uSeal, l.reds], [0, 0], "still free of the roots, and no bells over a cage that is down");
  console.log("reloaded, and back beside Ada: still down, no blow, health", (await B.state()).hp);

  // both leave: hauled up; back in: it rings again for both
  await B.V("god", true); await both((p) => go(p, ...HALL)); 
  assert.ok((await until(async () => (await both(line)).every((q) => q.uTurn > 1.8), { timeout: 40000 })).ok, "hauled up behind them");
  await sleep(8000); // software frames run slower than the clock: time for the haul to end
  const r0 = await both(line);
  await both((p, i) => go(p, ...(i ? NEAR : BESIDE)));
  assert.ok((await until(async () => (await both(line)).every((q, i) => q.reds > r0[i].reds), { timeout: 8000, every: 50 })).ok, "and rings again for both");
  console.log("hauled up when both had gone, and rang again when they came back");

  // one at the crank, one under the cage: the bells stop for both, and it hangs until she has let it go
  const pins = both((p) => says(p, /Pinned\. It hangs there/, 60000));
  await go(A, CRANKS[1].x, CRANKS[1].z + 0.8); await go(B, LANDING.x, LANDING.z - 3.4);
  for (const [i, q] of (await pins).entries()) assert.ok(q.ok, [A, B][i].name + " is told it is pinned");
  const r1 = await both(line), told2 = both((p, i) => says(p, i ? /Across, between the bells/ : /Your friend is across/, 20000));
  await go(B, LANDING.x, LANDING.z - 1); await sleep(700); await go(B, LANDING.x + 0.3, LANDING.z + 3.2);
  for (const [i, q] of (await told2).entries()) assert.ok(q.ok, [A, B][i].name + " is told who went under");
  assert.deepEqual((await both(line)).map((q) => q.reds), r1.map((q) => q.reds), "and not a bell for either meanwhile");
  console.log("pinned by one for the other, who walks under it");

  // Ada strikes the axle as it lands: it rings for her, and the cage does the same for both
  // (she waits outside the red with her breath, goes in as it lands, and if she is too slow Bel winds it up for another go)
  let rang = false, hers = false, whole = false, broke = false;
  const has = (p, t) => p.page.evaluate((q) => document.body.innerText.includes(q), t);
  const look = async () => { rang ||= await has(A, "Struck true"); hers ||= await has(B, "Struck true"); whole ||= await has(A, "You have the measure of it"); broke ||= (await has(A, "breaks loose")) || (await has(B, "breaks loose")); };
  await go(A, LANDING.x, LANDING.z - 3.4); await go(B, ...BACK);
  for (let n = 0; n < 5 && !whole; n++) {
    if ((await line(A)).uCall === 1) {
      await go(B, TREADLE.x, TREADLE.z); assert.ok((await until(async () => (await line(A)).uCall === 0, { timeout: 20000 })).ok, "Bel winds it up again"); await go(B, ...BACK);
    }
    assert.ok((await until(async () => (await line(A)).uRed > 0, { timeout: 60000, every: 50 })).ok, "it rings");
    assert.ok((await until(async () => (await line(A)).uCall === 1, { timeout: 30000, every: 30 })).ok, "and lands");
    await go(A, LANDING.x, LANDING.z - 1.6); await face(A);
    for (let k = 0; k < 24 && !whole; k++) { await A.page.keyboard.press("KeyJ"); await sleep(90); await look(); }
    await go(A, LANDING.x, LANDING.z - 3.4); await face(A);
  }
  assert.ok(whole && !broke, "all three, and with a friend here the cage stays where it is for both");
  assert.ok(rang, "it rings for Ada"); await sleep(1500); await look(); assert.ok(!hers, "her blow is hers");
  const after = await both(line); assert.ok(Math.abs(after[0].uTurn - after[1].uTurn) < 0.1 && after[0].uCall === after[1].uCall, "one cage for both: " + JSON.stringify(after));
  console.log("the axle rings for the one who struck it, and the cage is where it was for both");

  // Ada was there for a clean lift: she tells Mara, and rides it down and up while Bel, on foot, watches from the line
  await both((p) => go(p, ...HALL)); assert.ok((await until(async () => (await both(line)).every((q) => q.uTurn > 1.8), { timeout: 40000 })).ok, "at the top for both");
  await A.teleport("over", 6, 12); await A.frames(3, 60000); await A.clearModals();
  assert.ok(await A.V("talkNpc", "mara")); assert.ok((await says(A, /not a trap/)).ok, "Mara hears of it");
  await A.page.getByText("I'll ride it.").click();
  const ada = () => B.page.evaluate(() => window.__veyr.online().remotes?.find?.((r) => r.name === "Ada") ?? window.__veyr.online().players?.find?.((r) => r.name === "Ada") ?? null);
  await go(B, ...BACK); await go(A, DIAL.x - 0.9, DIAL.z - 1.6); await sleep(4000); await face(B);
  for (const [label, turn] of [[/Ride the lift down/, -1.5], [/Ride the lift up/, 1.8]]) {
    assert.ok((await says(A, label, 40000)).ok, "offered: " + label);
    const from = (await line(B)).reds; let seen = 0; await A.V("interact");
    const far = turn > 0 ? DIAL.z : LANDING.z, there = async () => { const q = await line(B); if (Math.abs(q.uTurn) < 1.4) seen++; return Math.abs((await A.state()).z - far) < 4 && Math.abs((await A.state()).z - LANDING.z) > 1 && (turn > 0 ? q.uTurn > turn : q.uTurn < turn); };
    if (turn > 0) { await sleep(2200); await shot(B, "mobile", "friend-rides"); }
    assert.ok((await until(there, { timeout: 60000, every: 80 })).ok, `carried, and Bel's needle goes with her: ${JSON.stringify([await A.state().then((q) => [q.x - OX.mine, q.z]), await line(B)])}`);
    assert.equal((await line(B)).reds, from, "no bells for a rider"); console.log("  Bel saw the needle moving", seen, "times;", JSON.stringify(await ada())?.slice(0, 160));
    await sleep(1500);
  }
  console.log("ridden down and up, and the friend's cage goes with the rider");
  for (const p of [A, B]) { assert.deepEqual(p.errors, [], p.name); assert.deepEqual(p.rpcFails, [], p.name); }
  console.log("ok:", tier, "no page errors, no refused calls");
} catch (e) { for (const [p, n] of [[A, "a"], [B, "b"]]) { console.log(n, JSON.stringify(p && (await line(p).catch(() => 0)))); await p?.page.screenshot({ path: join(out, `two-failed-${tier}-${n}.png`) }).catch(() => {}); } throw e; } finally { await browser.close(); stack.stop(); }
