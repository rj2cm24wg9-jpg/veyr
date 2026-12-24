// The way on from Bram to the old mine in Harrenvale's quarry, on the local realm with real clients.
//   npm run mp:build && node --experimental-strip-types scripts/onward-road.mjs --part turning|mouth|before --players 1|2 --out shots
// turning: Bram falls, the lanterns run green, and at the turning more catch and go south; the pick board; the objective.
// mouth: along the quarry track, the wheel starting, the tally board, down, and what is left on the next visit.
// before: while Bram stands nothing burns, nothing turns, and the tally board says why.
// Set up, not played: the story so far, the blow that fells Bram, no damage taken, the ride between the lands.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { FORK } from "../src/game/systems/bramRoad.ts";
import { QUARRY_TRACK, kingdomLeg, overLeg } from "../src/game/systems/onward.ts";
import { PATH_SHRINE } from "../src/game/world/layout.ts";

const part = arg("part", "mouth"), count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "8900"));
const size = arg("size", "844x390").split("x").map(Number), quality = arg("quality", "low"), hour = Number(arg("hour", "19"));
const OX = 3000, t0 = Date.now();
const log = (...a) => console.error("ONWARD", part, `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 });
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 12, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery", "cookie", "gate", ...(part === "mouth" ? ["bram"] : [])]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  const errors = [], each = (f) => Promise.all(P.map(f));
  const visit = async (p) => {
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
    await p.page.evaluate((h) => {
      const raf = window.requestAnimationFrame.bind(window), said = (window.__said = []), heads = (window.__heads = []);
      window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr?.setHour?.(h); cb(t); });
      const tick = () => {
        const w = document.querySelector(".vm-toast")?.textContent, b = document.querySelector(".vm-banner")?.textContent;
        if (w && said.at(-1) !== w) said.push(w);
        if (b && heads.at(-1) !== b) heads.push(b);
        raf(tick);
      };
      tick();
    }, hour);
  };
  await each(async (p) => {
    p.page.on("pageerror", (e) => errors.push(e.message));
    await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie", "q_gate"], xp: 2400 });
    await stack.dev("give", { char: p.char, def: "wpn_steel_greatsword", n: 1, equip: true });
    await visit(p);
  });
  const shot = async (p, i, name) => { if (out) { await p.page.screenshot({ path: join(out, `onward-${count}p${i + 1}-${name}.png`), timeout: 120000 }); log("shot", name, "hour", (await p.V("weather"))?.hour?.toFixed?.(2)); } };
  const goal = async (p) => (await p.V("objective"))?.text ?? "";
  const said = (p, re) => p.page.evaluate((s) => window.__said.some((w) => new RegExp(s).test(w)), re.source);
  const read = async (p, i, at, what, words) => {
    await p.V("aim", at.x, at.z);
    const r = await until(async () => { if (what.test((await p.V("prompt")) ?? "")) await p.V("interact"); return said(p, words); }, { timeout: 20000, every: 400 });
    assert.ok(r.ok, `P${i + 1} reads it: ${await p.V("prompt")}`);
  };
  const face = async (p, x, z) => { const s = await p.state(); await p.V("face", Math.atan2(x - s.x, z - s.z)); await p.frames(6); };

  if (part === "turning") {
    await each((p, i) => p.teleport("over", 40 + (i ? 4 : -1), 107));
    assert.ok((await until(async () => (await Promise.all(P.map((p) => p.V("bossState", "bram")))).every((b) => b && !["dormant", "intro"].includes(b.st)), { timeout: 60000 })).ok, "the fight starts");
    assert.doesNotMatch(await goal(P[0]), /lanterns/);
    for (const p of P) await p.V("renderMin", 2);
    await until(async () => { for (const p of P) await p.V("strike", "bram", 9999); return ["dying", "dead"].includes((await P[0].V("bossState", "bram")).st); }, { timeout: 90000, every: 250 });
    const { posts, boards } = overLeg(), first = posts[0];
    await each(async (p, i) => {
      await p.page.locator(".vm-reward .vm-mbtn").click({ timeout: 120000 });
      assert.ok((await until(async () => { const r = await p.V("bramRoad"); return r.green === r.posts.length; }, { timeout: 60000 })).ok, "the road home is green");
      const r = await p.V("bramRoad");
      assert.equal(r.onward.lit, 0, "nothing of the way on burns until they are there to see it");
      assert.equal((await p.V("onward")).stage, null);
      await p.clearModals();
      for (const [x, z] of PATH_SHRINE.slice().reverse().filter(([x]) => x < 32 && x > 9).filter((_, k) => k % 3 === 0)) {
        const w = await p.walkTo(x, z + (i ? 0.8 : 0), { near: 1.6, sprint: true, timeout: 40000 });
        assert.ok(w.ok, `P${i + 1} walks back ${JSON.stringify(w)}`);
      }
      await face(p, first.x, first.z);
      const seen = [], all = await until(async () => { const n = (await p.V("bramRoad")).onward; if (seen.at(-1) !== n.lit) seen.push(n.lit); return n.lit === n.posts; }, { timeout: 150000, every: 60 });
      log(`P${i + 1} caught:`, seen.join(" "));
      assert.ok(all.ok && seen.length > 3, "one after another, until all have");
      assert.ok(await said(p, /they go south/), `P${i + 1} is told`);
      await shot(p, i, "1-turning");
      const o = await p.V("objective");
      assert.match(o.text, /Follow the new lanterns/);
      assert.equal((await p.V("onward")).stage, "go");
      assert.ok((await p.walkTo(first.x + 1.2 + i * 0.4, first.z + 0.9 + i * 0.6, { near: 0.8 })).ok, "to the board");
      await read(p, i, first, /pick board/, /down to Hearthfen/);
      await shot(p, i, "2-board");
      // the way it points
      const next = posts[1];
      await face(p, next.x, next.z);
      await shot(p, i, "3-south");
      assert.ok((await p.walkTo(next.x + 2.2, next.z, { near: 2.5, sprint: true, timeout: 40000 })).ok, "south to the next");
    });
    assert.equal(boards.length, 2);
    await P[0].teleport("over", posts[boards[1].post].x - 8, 1);
    await face(P[0], posts[boards[1].post].x + 6, 1);
    await P[0].page.waitForTimeout(1200);
    await shot(P[0], 0, "4-east");
    await visit(P[0]);
    assert.ok((await until(async () => { const r = await P[0].V("bramRoad"); return r && r.onward.lit === r.onward.posts; }, { timeout: 40000 })).ok, "still burning on the next visit");
    assert.match(await goal(P[0]), /Follow the new lanterns/);
    assert.ok(!(await said(P[0], /they go south/)), "and not told twice");
  } else {
    const { posts, boards } = kingdomLeg(), way = QUARRY_TRACK.slice(3), town = posts[boards[1].post];
    await each((p, i) => p.teleport("kingdom", town.x + 0.4 + i, town.z - 1.8));
    assert.ok((await until(async () => (await Promise.all(P.map((p) => p.V("onward")))).every((o) => o?.ready), { timeout: 60000 })).ok, "the mine head is built");
    if (part === "before") {
      await P[0].teleport("kingdom", 116.5, 47);
      const a = await P[0].V("onward");
      await P[0].walkTo(OX + 113.9, 53.6, { near: 0.7, timeout: 30000 });
      await P[0].page.waitForTimeout(2500);
      const b = await P[0].V("onward");
      assert.equal(b.wheel, a.wheel, "the wheel is still");
      assert.equal(b.since, null);
      assert.equal(b.stage, null);
      await shot(P[0], 0, "before");
      await read(P[0], 0, { x: OX + 114.6, z: 55.6 }, /tally board/, /warden's mark/);
      assert.doesNotMatch(await goal(P[0]), /mine/);
    } else {
      await each(async (p, i) => {
        // somebody who was not there when the lanterns caught reads the board
        assert.doesNotMatch(await goal(p), /lanterns/, "their quests still lead");
        await read(p, i, { x: OX + town.x, z: town.z }, /pick board/, /to the quarry and the old mine/);
        assert.match(await goal(p), /Follow the new lanterns/);
        await face(p, OX + 24, 60);
        await shot(p, i, "5-track");
        await p.teleport("kingdom", 60 + i, 54);
        for (const [x, z] of way) assert.ok((await p.walkTo(OX + Math.min(x, 114), z + 1 + i, { near: 2, sprint: true, timeout: 40000 })).ok, `P${i + 1} up the track ${x}`);
        const o = await p.V("onward");
        assert.ok(o.since === null && o.stage === "go", "still until they come");
        await face(p, OX + 111, 60);
        await shot(p, i, "6-quarry");
      });
      await each(async (p, i) => {
        assert.ok((await p.walkTo(OX + 116 - i, 49, { near: 1.2, timeout: 30000 })).ok, "to the mouth");
        const s = await until(async () => (await p.V("onward")).since !== null, { timeout: 20000, every: 60 });
        assert.ok(s.ok, "it starts as they come");
        await face(p, OX + 111, 60);
        await shot(p, i, "7-arrive");
        assert.ok((await until(async () => (await p.V("onward")).since > 3, { timeout: 30000 })).ok);
        const a = await p.V("onward");
        await p.page.waitForTimeout(800);
        const b = await p.V("onward");
        assert.ok(Math.abs(b.wheel - a.wheel) > 0.05 && b.crank !== a.crank, "the wheel and the crank turn");
        assert.equal(b.stage, "heard");
        assert.match(await goal(p), /Go down the old mine/);
        const heads = await p.page.evaluate(() => window.__heads);
        assert.ok(heads.some((h) => /Nobody is at the crank/.test(h)), `P${i + 1} banner: ${JSON.stringify(heads)}`);
        await shot(p, i, "8-turning");
        const w = await p.walkTo(OX + 113.6 + i * 0.7, 53.6, { near: 0.9, timeout: 30000 });
        assert.ok(w.ok, `to the tally board ${JSON.stringify(w)}`);
        await read(p, i, { x: OX + 114.6, z: 55.6 }, /tally board/, /still swinging/);
        await shot(p, i, "9-tally");
        assert.ok((await p.walkTo(OX + 116.8 + i * 0.7, 56.4, { near: 0.7, timeout: 20000 })).ok, "to the winch");
        await read(p, i, { x: OX + 116.6, z: 58.8 }, /Tap the winch/, /You knock three times/);
        await until(async () => (await p.V("onward")).heard >= 4, { timeout: 30000, every: 60 });
        await shot(p, i, "a-answer");
        assert.ok((await until(async () => said(p, /come back up the cable/), { timeout: 30000 })).ok, `P${i + 1} is answered`);
        assert.ok((await until(async () => (await p.V("onward")).tapped === null, { timeout: 30000 })).ok, "and it runs on");
        await p.walkTo(OX + 113, 53.6, { near: 1, timeout: 20000 });
        await p.walkTo(OX + 111, 55.4, { near: 1, timeout: 20000 });
        await p.V("aim", OX + 111, 60);
        const down = await until(async () => {
          if ((await p.state()).zone === "mine") return true;
          if (/mine/i.test((await p.V("prompt")) ?? "")) await p.V("interact"); else await p.walkTo(OX + 111, 57.4, { near: 0.6, timeout: 3000 });
          return false;
        }, { timeout: 60000, every: 700 });
        assert.ok(down.ok, `P${i + 1} goes down: ${await p.V("prompt")} ${JSON.stringify(await p.state())}`);
        assert.ok((await until(async () => (await p.V("onward")).stage === "done", { timeout: 20000 })).ok, "that was the way there");
        assert.doesNotMatch(await goal(p), /lanterns|Go down the old mine/, "and the quests lead again");
      });
      await visit(P[0]);
      await P[0].teleport("kingdom", 104, 46);
      assert.ok((await until(async () => (await P[0].V("onward")).since >= 60, { timeout: 40000 })).ok, "it is running when they come back");
      await P[0].page.waitForTimeout(1500);
      assert.ok(!(await P[0].page.evaluate(() => window.__heads)).some((h) => /crank/.test(h)), "with no second welcome");
      assert.doesNotMatch(await goal(P[0]), /old mine/);
    }
  }
  assert.deepEqual(errors, [], "no page errors");
  log("PASS");
} catch (e) {
  failed = true;
  log("FAIL", e?.message ?? e, e?.stack?.split("\n").slice(1, 3).join(" ") ?? "");
} finally {
  await browser.close();
  stack.stop();
  process.exit(failed ? 1 : 0);
}
