// From Cookie's fall to Bram's stones, on the local realm with real clients: the prize is read and taken, the player leaves
// by the courtyard gate, the lanterns catch down the hill, the paw board turns them off the road, and Bram wakes.
//   npm run mp:build && node --experimental-strip-types scripts/bram-road.mjs --players 1|2 --out shots
// Set up, not played: the story so far, the blow that fells Cookie, no damage taken. The walk is the player's own.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { bramRoad } from "../src/game/systems/bramRoad.ts";
import { PATH_MAIN, PATH_SHRINE } from "../src/game/world/layout.ts";

const count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "8900"));
const size = arg("size", "844x390").split("x").map(Number), quality = arg("quality", "low");
const t0 = Date.now();
const log = (...a) => console.error("ROAD", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 });
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 12, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery"]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  const errors = [];
  for (const p of P) {
    p.page.on("pageerror", (e) => errors.push(e.message));
    await stack.dev("story", { char: p.char, done: ["q_bell"], at: { q_cookie: 3 }, xp: 900 });
    await stack.dev("give", { char: p.char, def: "wpn_steel_greatsword", n: 1, equip: true });
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
  }
  const each = (f) => Promise.all(P.map(f));
  const shot = async (p, i, name) => { if (out) await p.page.screenshot({ path: join(out, `road-${count}p${i + 1}-${name}.png`), timeout: 120000 }); };
  const said = (p) => p.page.evaluate(() => document.querySelector(".vm-toast")?.textContent ?? "");
  const before = await P[0].V("bramRoad");
  assert.ok(before.posts.length >= 7, "the lanterns stand");
  assert.equal(before.lit, 0, "and are dark while Cookie stands");
  if (out && count === 1) {
    await P[0].teleport("over", 0.5, 158);
    await P[0].V("face", Math.PI);
    await P[0].V("renderMin", 2);
    await P[0].frames(6);
    await shot(P[0], 0, "0-dark");
  }
  for (const [i, p] of P.entries()) await p.teleport("castle", i ? 4 : -1, 97);
  assert.ok((await until(async () => (await Promise.all(P.map((p) => p.V("bossState", "cookie")))).every((b) => b && !["dormant", "intro"].includes(b.st)), { timeout: 60000 })).ok, "the fight starts");
  log("fighting");
  for (const p of P) await p.V("renderMin", 2);
  await until(async () => { for (const p of P) await p.V("strike", "cookie", 9999); return ["dying", "dead"].includes((await P[0].V("bossState", "cookie")).st); }, { timeout: 90000, every: 250 });
  await each(async (p, i) => {
    // from the moment it opens, a player still striking taps where the button is; the prize has to survive that until it can be read
    const early = await p.page.evaluate(() => new Promise((done) => {
      const t = performance.now(), seen = { opened: 0, taps: 0, blocked: 0 };
      const tick = () => {
        const b = document.querySelector(".vm-reward .vm-mbtn"), cards = [...document.querySelectorAll(".vm-reward-card")];
        if (!b) return performance.now() - t > 60000 ? done(seen) : requestAnimationFrame(tick);
        seen.opened ||= performance.now();
        const read = cards.length > 0 && cards.every((c) => Number(getComputedStyle(c).opacity) > 0.6);
        const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        const takes = !!hit?.closest(".vm-mbtn");
        if (!read) { seen.taps++; if (!takes) seen.blocked++; }
        if (read && takes) return done({ ...seen, ms: Math.round(performance.now() - seen.opened), cards: cards.length });
        requestAnimationFrame(tick);
      };
      tick();
    }));
    log(`P${i + 1} prize:`, JSON.stringify(early));
    assert.equal(early.cards, 3, "three gifts, read");
    assert.equal(early.blocked, early.taps, "no tap takes the prize before its cards can be read");
    assert.ok(early.ms < 6000, "and it is not kept from the player long");
    await p.page.waitForTimeout(1200);
    const fits = await p.page.evaluate(() => [...document.querySelectorAll(".vm-reward > *")].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
    assert.ok(fits, "all of it is on the screen");
    assert.match(await p.page.evaluate(() => document.querySelector(".vm-seal").textContent), /forest road/);
    await shot(p, i, "1-prize");
    await p.page.locator(".vm-reward .vm-mbtn").click({ timeout: 15000 });
    await until(async () => (await p.state()).mode === "play", { timeout: 15000 });
    assert.equal((await p.V("bramRoad")).lit, 0, "nothing burns down before anyone is there to see it");
    // every word shown from here on, however briefly the poll looks away
    await p.page.evaluate(() => {
      const said = (window.__said = []), tick = () => { const w = document.querySelector(".vm-toast")?.textContent; if (w && said.at(-1) !== w) said.push(w); requestAnimationFrame(tick); };
      tick();
    });
    // round the music box, and out by the courtyard's gate
    for (const [x, z] of [[i ? 8 : -8, 99], [i ? 8 : -8, 109]]) assert.ok((await p.walkTo(1200 + x, z, { near: 1.5, timeout: 30000 })).ok, "round the box");
    const gate = await p.walkTo(1200 + (i ? 0.8 : -0.4), 116.6, { near: 1.2 });
    assert.ok(gate.ok, `walks to the gate ${JSON.stringify(gate)}`);
    await until(async () => { const s = await p.state(); if (s.zone === "over") return true; await p.clearModals(); await p.V("face", 0); await p.V("interact"); return false; }, { timeout: 60000, every: 500 });
    assert.equal((await p.state()).zone, "over", "out on the hill");
    await p.page.waitForTimeout(1500);
    assert.equal((await p.V("bramRoad")).lit, 0, "they wait until the player is clear of the door");
    assert.ok((await p.walkTo(i ? 1.4 : 0, 156, { near: 0.8, timeout: 30000 })).ok, "steps out");
    await p.V("face", Math.PI);
    const lit = [];
    const all = await until(async () => { const s = await p.V("bramRoad"); if (lit.at(-1) !== s.lit) { lit.push(s.lit); if (s.lit >= 4 && !lit.shot) { lit.shot = true; await shot(p, i, "2-hill"); } } return s.lit === s.posts.length; }, { timeout: 60000, every: 60 });
    const words = await p.page.evaluate(() => window.__said);
    assert.ok(words.some((w) => /lanterns are catching/.test(w)), `P${i + 1} is told: ${JSON.stringify(words)}`);
    log(`P${i + 1} lanterns burning, as they caught:`, lit.join(" "));
    assert.ok(all.ok && lit.length > 3, "they catch one after another until all burn");
  });
  const { posts, board } = bramRoad(), at = posts[board];
  // the first down the hill walks it all; a friend goes along
  const steps = [...PATH_MAIN.filter(([, z]) => z < 156 && z > 107).reverse().filter((_, i) => i % 6 === 0)];
  await each(async (p, i) => {
    for (const [x, z] of steps) { const w = await p.walkTo(x + (i ? 0.9 : -0.3), z, { near: 1.6, sprint: true, timeout: 40000 }); assert.ok(w.ok, `P${i + 1} walks the hill ${JSON.stringify(w)}`); }
    await p.clearModals();
    await p.V("face", Math.atan2(at.x - (await p.state()).x, at.z - (await p.state()).z) + (i ? 0.25 : -0.25));
    await p.frames(6);
    await shot(p, i, "3-turning");
    const w = await p.walkTo(at.x - 1.7 - i * 0.5, at.z + 0.4 + i * 0.6, { near: 0.9 });
    assert.ok(w.ok, `to the board ${JSON.stringify(w)}`);
    await p.V("aim", at.x, at.z);
    const read = await until(async () => { if (/paw board/.test((await p.V("prompt")) ?? "")) await p.V("interact"); return /where Bram keeps his watch/.test(await said(p)); }, { timeout: 20000, every: 400 });
    assert.ok(read.ok, `P${i + 1} reads the board: ${await p.V("prompt")} / ${await said(p)}`);
    // one message at a time: none left standing from before
    assert.equal(await p.page.evaluate(() => document.querySelectorAll(".vm-toast").length), 1, `P${i + 1} has one message on the screen`);
    await shot(p, i, "4-board");
    for (const [x, z] of PATH_SHRINE.filter((_, k) => k % 3 === 0 && k > 0 && k < 11)) assert.ok((await p.walkTo(x, z + (i ? 0.8 : 0), { near: 1.6, sprint: true, timeout: 40000 })).ok, "up the grove road");
    await p.V("face", Math.atan2(40 - (await p.state()).x, 114 - (await p.state()).z));
    await p.frames(6);
    await shot(p, i, "5-grove");
  });
  await P[0].walkTo(36, 113.6, { near: 2, timeout: 40000 });
  const woke = await until(async () => { const b = await P[0].V("bossState", "bram"); return b && b.st !== "dormant" && b.st; }, { timeout: 40000 });
  assert.ok(woke.ok, "Bram wakes");
  log("Bram:", woke.value);
  assert.deepEqual(errors, [], "no page errors");
  // a world where it happened some other day: they are burning when the player comes in
  await P[0].closeTab();
  // every word shown on the way back in
  await P[0].ctx.addInitScript(() => {
    const told = (window.__told = []), tick = () => { const w = document.querySelector(".vm-toast")?.textContent; if (w && told.at(-1) !== w) told.push(w); requestAnimationFrame(tick); };
    tick();
  });
  await P[0].reopen();
  const back = await until(async () => { const s = await P[0].V("bramRoad"); return s && s.lit === s.posts.length; }, { timeout: 60000 });
  assert.ok(back.ok, "still burning on the next visit");
  // they are so from the first look at the world, and nothing is told a second time
  await P[0].page.waitForTimeout(3000);
  const told = await P[0].page.evaluate(() => window.__told);
  assert.ok(!told.some((w) => /lanterns are/.test(w)), `not told again: ${JSON.stringify(told)}`);
  log("PASS");
} catch (e) {
  failed = true;
  log("FAIL", e?.message ?? e, e?.stack?.split("\n")[1] ?? "");
} finally {
  await browser.close();
  stack.stop();
  process.exit(failed ? 1 : 0);
}
