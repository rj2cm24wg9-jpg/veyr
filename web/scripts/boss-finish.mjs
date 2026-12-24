// What a player sees when a boss falls, on the local realm with real clients: the body, the words, the prize, the
// level, then the journal. A recorder inside each page notes, every drawn frame, which of those can really be seen.
//   npm run mp:build && node scripts/boss-finish.mjs --boss bram --players 1 --out shots
// The hero is placed in the arena, cannot be killed and strikes through the boss's own damage path; the fall, the
// realm's payment and everything after it are the game's own.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { BOSSES } from "../src/game/data/bosses.ts";
import { LEVEL_XP } from "../src/game/data/progression.ts";

const id = arg("boss", "bram");
const count = Number(arg("players", "1"));
const out = arg("out", "");
const quality = arg("quality", "low");
const size = arg("size", "844x390").split("x").map(Number);
const port = Number(arg("port", "8900"));
const measure = process.argv.includes("--measure");
/** x,z,yaw: where the boss stands as it takes the last blow, for a fall against a pillar */
const stand = arg("stand", "").split(",").filter(Boolean).map(Number);
const def = BOSSES[id];
const log = (...a) => console.error("FINISH", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const t0 = Date.now();
if (out) mkdirSync(out, { recursive: true });

/** one level short, by less than the boss pays: its fall is what raises the hero */
const level = LEVEL_XP.findIndex((x, i) => i >= 6 && LEVEL_XP[i + 1] - x > 60) + 1;
const xp = LEVEL_XP[level] - 20;

const stack = await startStack({ realmPort: port, webPort: port + 1 });
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 12, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  if (id !== "cookie") for (const flag of ["slab", "nursery", "cookie", "gate"]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  for (const p of P) {
    await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie", "q_gate"], xp });
    await stack.dev("give", { char: p.char, def: "wpn_steel_greatsword", n: 1, equip: true });
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
  }
  log(`${count} in the world at level ${level}, 20 XP short of ${level + 1}`);
  for (const [i, p] of P.entries()) await p.teleport(def.zone, def.x + (i ? 4 : -1), def.z - Math.min(7, def.r * 0.7));
  const seen = await until(async () => (await Promise.all(P.map((p) => p.V("bossState", id)))).every((b) => b && !["dormant", "intro"].includes(b.st)), { timeout: 60000 });
  if (!seen.ok) for (const p of P) log("not woken:", JSON.stringify({ boss: await p.V("bossState", id), me: await p.state().then(({ x, z, zone, mode, hp, frameN }) => ({ x, z, zone, mode, hp, frameN })) }));
  assert.ok(seen.ok, "the fight starts");
  log("fighting");
  for (const p of P) await p.V("renderMin", 2);
  for (const p of P) await p.page.evaluate(([boss]) => {
    const rec = (window.__finish = []);
    const see = (q) => {
      const el = document.querySelector(q);
      if (!el) return 0;
      const r = el.getBoundingClientRect();
      let o = 1;
      for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      // what covers its middle? (the words take no clicks, so ask with that lifted)
      const was = el.style.pointerEvents;
      el.style.pointerEvents = "auto";
      const top = document.elementFromPoint(x, y);
      el.style.pointerEvents = was;
      return top && (el.contains(top) || top.contains(el)) && r.y >= 0 && r.bottom <= innerHeight ? o : 0;
    };
    /** what of the HUD lies over the boss's head just now, and whether it can be seen */
    const HUD = [".vm-home-entry:not(.vm-home-toggle)", ".vm-vitals", ".vm-top", ".vm-tip", ".vm-toast", ".vm-hotbar", ".vm-minimap", ".vm-topright"];
    const over = (h) => {
      if (!h) return [];
      const x = h.x * innerWidth, y = h.y * innerHeight, r = h.r * innerHeight;
      return HUD.flatMap((q) => {
        const el = document.querySelector(q), b = el?.getBoundingClientRect();
        if (!b?.width || Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)) >= r) return [];
        let o = getComputedStyle(el).visibility === "hidden" ? 0 : 1;
        for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
        return [{ q, o }];
      });
    };
    const tick = () => {
      const b = window.__veyr.bossState(boss);
      const e = document.querySelector(".vm-banner");
      const body = window.__veyr.bossOnScreen?.(boss) ?? null;
      rec.push({ over: body?.shot ? over(body.headOn) : [], t: performance.now(), st: b?.st, act: window.__veyr.state().action, mode: window.__veyr.state().mode, words: e?.textContent ?? "", o: e ? see(".vm-banner div") : 0, body });
      requestAnimationFrame(tick);
    };
    tick();
  }, [id]);
  await until(async () => {
    if (stand.length) for (const p of P) await p.page.evaluate(([b, at]) => {
      const v = window.__veyr;
      if (v.bossState(b).puppet) return;
      // the realm takes a moment to price the blow: he is held there until it does
      const hold = () => { if (!["dying", "dead"].includes(v.bossState(b).st)) v.bossPlace(b, ...at), requestAnimationFrame(hold); };
      if (!window.__held) (window.__held = true), hold();
      v.strike(b, 9999);
    }, [id, stand]);
    else for (const p of P) await p.V("strike", id, 9999);
    return ["dying", "dead"].includes((await P[0].V("bossState", id)).st);
  }, { timeout: 90000, every: 250 });
  log("it falls");
  const shot = async (p, i, name) => { if (out) await p.page.screenshot({ path: join(out, `${id}-${count}p${i + 1}-${name}.png`), timeout: 120000 }); };
  const each = (f) => Promise.all(P.map(f));
  await each(async (p, i) => {
    const mode = async () => (await p.state()).mode;
    await until(async () => (await p.V("bossState", id)).st === "dead", { timeout: 90000, every: 100 });
    await shot(p, i, "1-fallen");
    log(`P${i + 1} at the fall:`, JSON.stringify({ boss: await p.V("bossState", id), me: await p.state().then((s) => ({ x: s.x, z: s.z, act: s.action })), body: await p.V("bossOnScreen", id) }));
    const seen = (await until(async () => { const s = await p.V("bossOnScreen", id, true); return s?.met !== null && s; }, { timeout: 8000, every: 150 })).value || null;
    log(`P${i + 1} in front of the body:`, seen?.front ?? "nothing", "| its body fills", seen?.met, "% of the picture,", seen?.open, "% of it uncovered, its head", seen?.head, "% at", JSON.stringify(seen?.headAt), JSON.stringify(seen?.headOn));
    if (!measure) assert.ok(seen && !seen.front, `P${i + 1} has a clear view of the body`);
    // on a phone the seven bodies fill 0.74 to 4.9 % where they lie in plain sight, and one sunk under the floor 0
    if (!measure) assert.ok(seen.met >= 0.3, `P${i + 1} sees a body where the boss fell, not bare floor`);
    // what the ground itself hides does not count; a stone floor does: the good views measure 70 and up, Bram behind his pillar 52 with 22 of the head
    if (!measure) assert.ok(seen.open >= 60, `P${i + 1}: ferns, pillars and the like leave the body in sight`);
    if (!measure && seen.head !== null) assert.ok(seen.head >= 75, `P${i + 1} sees its head`);
    // every frame drawn since the view came to rest on it, not only this one
    const lay = await p.page.evaluate(() => {
      const shot = window.__finish.filter((f) => f.body?.shot), still = shot.filter((f) => f.t - shot[0].t > 900);
      const by = {};
      for (const f of still) for (const { q, o } of f.over) (by[q] ??= { there: 0, seen: 0 }), by[q].there++, (by[q].seen += o > 0.05 ? 1 : 0);
      return { frames: still.length, by, notice: !!document.querySelector(".vm-home-entry:not(.vm-home-toggle)") };
    });
    log(`P${i + 1} over its head in ${lay.frames} frames:`, JSON.stringify(lay.by), "| the notice is", lay.notice ? "on this screen" : "not on this screen");
    if (!measure) assert.ok(lay.frames > 0 && !lay.by[".vm-home-entry:not(.vm-home-toggle)"]?.seen, `P${i + 1}: the notice never lies over its head`);
    if (!measure) assert.ok(!lay.by[".vm-tip"]?.seen, `P${i + 1}: nor does a hint`);
    const prize = await until(async () => (await mode()) === "reward", { timeout: 60000, every: 100 });
    assert.ok(prize.ok, "the prize screen opens");
    await shot(p, i, "2-prize");
    // read it for as long as a person would
    await new Promise((r) => setTimeout(r, 6000));
    await shot(p, i, "2-prize-read");
    const off = await p.page.evaluate(() => [...document.querySelectorAll(".vm-reward > *")].filter((e) => { const r = e.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth; }).map((e) => e.className));
    if (!measure) assert.deepEqual(off, [], `P${i + 1}: the whole prize is on the screen, and the button that takes it`);
    // no word of a gift runs to the edge of its card or over it
    const tight = await p.page.evaluate(() => [...document.querySelectorAll(".vm-reward-card")].flatMap((c) => { const box = c.getBoundingClientRect(); return [...c.querySelectorAll("b, b + span")].filter((e) => { const r = document.createRange(); r.selectNodeContents(e); const w = r.getBoundingClientRect(); return w.left < box.left + 5 || w.right > box.right - 5 || w.bottom > box.bottom - 2; }).map((e) => e.textContent); }));
    if (!measure) assert.deepEqual(tight, [], `P${i + 1}: every gift's words lie inside its card`);
    await p.V("press", "rewardClose");
    await until(async () => /^Level /.test(await p.page.evaluate(() => (window.__finish.at(-1).o > 0.9 ? window.__finish.at(-1).words : ""))), { timeout: 12000, every: 50 });
    await shot(p, i, "3-level");
    // the words run their course before the count is read
    await until(async () => p.page.evaluate(() => !/^Level /.test(window.__finish.at(-1).words)), { timeout: 45000, every: 250 });
    if (lay.notice) {
      const back = await until(() => p.page.evaluate(() => { const e = document.querySelector(".vm-home-entry:not(.vm-home-toggle)"); return !!e && getComputedStyle(e).visibility === "visible" && Number(getComputedStyle(e).opacity) > 0.95; }), { timeout: 8000, every: 100 });
      assert.ok(back.ok, `P${i + 1}: the notice is back once the fall is over`);
    }
    // the journal's bestiary knows it
    await p.page.locator('button[aria-label*="ournal"]').first().click({ timeout: 15000 });
    await until(async () => (await mode()) === "journal", { timeout: 8000 });
    await p.page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /^bestiary/i.test(b.textContent.trim()))?.click());
    const line = await until(() => p.page.evaluate((name) => {
      const el = [...document.querySelectorAll(".vm-journal .vm-quest")].find((e) => e.textContent.includes(name));
      el?.scrollIntoView({ block: "center" });
      return el?.textContent ?? "";
    }, def.name), { timeout: 8000 });
    log(`P${i + 1} bestiary:`, (line.value ?? "nothing").slice(0, 160));
    // found in the page is not seen on the screen: the panel has to have come all the way in, and the words to have gone
    const open = await until(() => p.page.evaluate(() => {
      const el = document.querySelector(".vm-panel");
      let o = el ? 1 : 0;
      for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return o > 0.95 && !document.querySelector(".vm-banner");
    }), { timeout: 15000 });
    assert.ok(open.ok, "the journal is on the screen, with no banner over it");
    await shot(p, i, "4-journal");
    assert.ok(line.ok, "the bestiary has it");
  });
  for (const [i, p] of P.entries()) {
    const rec = await p.page.evaluate(() => window.__finish);
    const from = rec.find((r) => r.st === "dying")?.t ?? rec[0].t;
    const spans = [];
    for (const r of rec.filter((r) => r.t >= from)) {
      const k = `${r.st}/${r.mode}/${r.words.slice(0, 40) || "-"}/${r.o > 0.6 ? "SEEN" : r.words ? "hidden" : ""}/${r.body ? (r.body.shot ? "SHOT" : "body") : "no body"}/${r.act ?? ""}`;
      if (spans.at(-1)?.k === k) spans.at(-1).to = r.t; else spans.push({ k, at: r.t, to: r.t });
    }
    if (process.env.FINISH_TRACE) for (const s of spans) log(`P${i + 1}`, `${((s.at - from) / 1000).toFixed(1)}-${((s.to - from) / 1000).toFixed(1)}s`, s.k);
    // only frames it is really there for, and never more for one frame than a smooth game would give it
    const ms = rec.reduce((n, r, i) => n + (i && /^Level /.test(r.words) && r.o > 0.6 ? Math.min(50, r.t - rec[i - 1].t) : 0), 0);
    const shown = rec.filter((r) => r.st === "dead" && r.mode === "play" && r.body);
    log(`P${i + 1} the body is in the picture for ${shown.length} frames before the prize, ${shown.filter((r) => r.body.shot).length} of them the fall's own shot`);
    if (!measure) assert.ok(shown.some((r) => r.body.shot && Math.abs(r.body.x - 0.5) < 0.2), `P${i + 1} is shown the fallen boss`);
    log(`P${i + 1} level ${(await p.state()).level ?? "?"}: its banner could be read for ${Math.round(ms)} ms`);
    if (!measure) assert.ok(ms > 2500, `P${i + 1} can read the level banner (${Math.round(ms)} ms)`);
  }
  log("PASS");
} catch (e) {
  failed = true;
  log("FAIL", e?.message ?? e, e?.stack?.split("\n")[1] ?? "");
} finally {
  await browser.close();
  stack.stop();
}
process.exit(failed ? 1 : 0);
