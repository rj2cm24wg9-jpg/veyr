// From Bram's fall back down the lantern road, on the local realm with real clients: the prize is taken, the lanterns turn
// green from his stones to the castle, the player walks back to the paw board, and it is all still so on the next visit.
//   npm run mp:build && node --experimental-strip-types scripts/bram-green.mjs --players 1|2 --out shots
// Set up, not played: Cookie down, the blow that fells Bram, no damage taken. The walk is the player's own.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { bramRoad } from "../src/game/systems/bramRoad.ts";
import { PATH_SHRINE } from "../src/game/world/layout.ts";

const count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "8900"));
const size = arg("size", "844x390").split("x").map(Number), quality = arg("quality", "low");
const t0 = Date.now();
const log = (...a) => console.error("GREEN", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 });
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 12, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery", "cookie"]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  const errors = [], each = (f) => Promise.all(P.map(f));
  await each(async (p) => {
    p.page.on("pageerror", (e) => errors.push(e.message));
    await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie"], xp: 900 });
    await stack.dev("give", { char: p.char, def: "wpn_steel_greatsword", n: 1, equip: true });
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
  });
  const shot = async (p, i, name) => { if (out) await p.page.screenshot({ path: join(out, `green-${count}p${i + 1}-${name}.png`), timeout: 120000 }); };
  const road = (p) => p.V("bramRoad");
  await each((p, i) => p.teleport("over", 40 + (i ? 4 : -1), 107));
  assert.ok((await until(async () => { const s = await road(P[0]); return s && s.lit === s.posts.length; }, { timeout: 30000 })).ok, "they burn already");
  assert.equal((await road(P[0])).green, 0, "and gold, while Bram stands");
  assert.ok((await until(async () => (await Promise.all(P.map((p) => p.V("bossState", "bram")))).every((b) => b && !["dormant", "intro"].includes(b.st)), { timeout: 60000 })).ok, "the fight starts");
  for (const p of P) await p.V("renderMin", 2);
  log("fighting");
  await until(async () => { for (const p of P) await p.V("strike", "bram", 9999); return ["dying", "dead"].includes((await P[0].V("bossState", "bram")).st); }, { timeout: 90000, every: 250 });
  await each(async (p, i) => {
    await p.page.evaluate(() => {
      const said = (window.__said = []), tick = () => { const w = document.querySelector(".vm-toast")?.textContent; if (w && said.at(-1) !== w) said.push(w); requestAnimationFrame(tick); };
      tick();
    });
    await p.page.locator(".vm-reward .vm-mbtn").waitFor({ timeout: 120000 });
    await p.page.waitForTimeout(2200);
    assert.match(await p.page.evaluate(() => document.querySelector(".vm-seal").textContent), /turn green/);
    assert.equal((await road(p)).green, 0, "nothing turns behind the prize");
    await shot(p, i, "1-prize");
    await p.page.locator(".vm-reward .vm-mbtn").click({ timeout: 15000 });
    // from his stones, back along the road
    const last = (await road(p)).posts.at(-1), s = await p.state();
    await p.V("face", Math.atan2(last.x - s.x, last.z - s.z));
    const seen = [];
    const all = await until(async () => { const r = await road(p); if (seen.at(-1) !== r.green) { seen.push(r.green); if (r.green >= 2 && !seen.shot) { seen.shot = true; await shot(p, i, "2-stones"); } } return r.green === r.posts.length; }, { timeout: 60000, every: 60 });
    log(`P${i + 1} lanterns green, as they turned:`, seen.join(" "));
    assert.ok(all.ok && seen.length > 3, "one after another, until all have");
    const words = await p.page.evaluate(() => window.__said);
    assert.ok(words.some((w) => /turning green/.test(w)), `P${i + 1} is told: ${JSON.stringify(words)}`);
  });
  const { posts, board } = bramRoad(), at = posts[board];
  await each(async (p, i) => {
    await p.clearModals();
    for (const [x, z] of PATH_SHRINE.slice().reverse().filter(([x]) => x < 32 && x > 9).filter((_, k) => k % 3 === 0)) {
      const w = await p.walkTo(x, z + (i ? 0.8 : 0), { near: 1.6, sprint: true, timeout: 40000 });
      assert.ok(w.ok, `P${i + 1} walks back ${JSON.stringify(w)}`);
    }
    await p.V("face", Math.atan2(at.x - (await p.state()).x, at.z - (await p.state()).z));
    await p.frames(6);
    await shot(p, i, "3-back");
    assert.ok((await p.walkTo(at.x - 1.7 - i * 0.5, at.z + 0.4 + i * 0.6, { near: 0.9 })).ok, "to the board");
    await p.V("aim", at.x, at.z);
    const read = await until(async () => { if (/paw board/.test((await p.V("prompt")) ?? "")) await p.V("interact"); return (await p.page.evaluate(() => window.__said)).some((w) => /burn green/.test(w)); }, { timeout: 20000, every: 400 });
    assert.ok(read.ok, `P${i + 1} reads the board: ${await p.V("prompt")}`);
    await shot(p, i, "4-board");
  });
  assert.deepEqual(errors, [], "no page errors");
  await P[0].closeTab();
  // every word shown on the way back in
  await P[0].ctx.addInitScript(() => {
    const told = (window.__told = []), tick = () => { const w = document.querySelector(".vm-toast")?.textContent; if (w && told.at(-1) !== w) told.push(w); requestAnimationFrame(tick); };
    tick();
  });
  await P[0].reopen();
  assert.ok((await until(async () => { const s = await road(P[0]); return s && s.green === s.posts.length && s.lit === s.posts.length; }, { timeout: 60000 })).ok, "still green on the next visit");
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
