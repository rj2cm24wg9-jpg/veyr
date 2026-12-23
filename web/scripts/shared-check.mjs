// Two players in one realm on phone-sized Low screens.
//   npm run mp:build && node --experimental-strip-types scripts/shared-check.mjs --out /tmp/shared [--only night,boar,bandit,warlord]
// 1. While the realm does not know the night foes (data/night.ts) none wake there, and Sera does not offer the hunt.
// 2. Both players see the same boars, bandits and orc warlord in the same places, in their own bodies; a bandit and the
//    warlord that one of them strikes are hurt, and fall, for the other too.
import { mkdirSync } from "node:fs";
import { REALM_KNOWS_NIGHT } from "../src/game/data/night.ts";
import { arg, OX } from "./lib/harness.mjs";
import { launch, Player, sleep, startStack, until } from "./mp/driver.mjs";

const out = arg("out", "/tmp/shared"); mkdirSync(out, { recursive: true });
const only = arg("only", "night,boar,bandit,warlord").split(",");
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const stack = await startStack();
const real = await launch();
const browser = { newContext: (o) => real.newContext({ ...o, hasTouch: true, isMobile: true }) };
const pin = (p, hour) => p.page.evaluate((h) => {
  if (window.__pin === undefined) { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr.setHour(window.__pin); cb(t); }); }
  window.__pin = h;
}, hour);
try {
  const session = { stack, browser, players: [], size: [844, 390], renderEvery: 1 };
  const a = await new Player(session, "Fen").open(), b = await new Player(session, "Rowan").open();
  const { code } = await a.enter({ create: true });
  await b.enter({ code });
  if (!REALM_KNOWS_NIGHT && only.includes("night")) {
    await Promise.all([pin(a, 23), pin(b, 23)]);
    await a.V("teleport", 0, 60, "over"); await b.V("teleport", 4, 62, "over"); // the graves, where they rise in single player
    let most = 0;
    for (let i = 0; i < 12; i++) { most = Math.max(most, ...(await Promise.all([a.V("night"), b.V("night")])).map((n) => n.length)); await sleep(1000); }
    check(most === 0, `no night foe wakes in a shared realm at 23:00 (${most} at most)`);
    const there = await a.page.evaluate(() => { window.__veyr.setHour(23); return window.__veyr.talkNpc("sera"); });
    // read from the game's own talk, not the buttons: those wait for each line to type itself out
    const view = () => a.V("talkView");
    const toReplies = async () => {
      for (let i = 0; i < 12; i++) {
        const v = await view();
        if (!v) return [];
        if (v.choices?.length) return v.choices.map((c) => c.text);
        await a.V("talkNext");
        await sleep(400);
      }
      return [];
    };
    const first = await toReplies(), ask = first.findIndex((r) => /moving tonight/i.test(r));
    check(there && ask >= 0, `Sera talks of the night there (${first.join(" / ")})`);
    if (ask >= 0) await a.V("choose", (await view()).choices[ask].i);
    await sleep(600);
    const then = await toReplies();
    check(then.length > 0 && !then.some((r) => /hunt the warg/i.test(r)), `but does not offer the hunt, which that realm could not pay (${then.join(" / ")})`);
    await a.page.screenshot({ path: `${out}/sera.png` });
    const bye = then.findIndex((r) => /stay by the fire/i.test(r));
    if (bye >= 0) await a.V("choose", (await view()).choices[bye].i);
    for (let i = 0; i < 12 && await view(); i++) { await a.V("talkNext"); await sleep(300); }
    check(!(await view()), "and lets a player go");
  }
  await Promise.all([pin(a, 12), pin(b, 12)]);
  for (const p of [a, b]) await p.V("god", true);
  // kind, where the two stand, and whether one of them picks a fight
  for (const [k, x, z, zone, fight] of [["boar", OX.kingdom - 46, 72, "kingdom"], ["bandit", OX.kingdom + 85, -84, "kingdom", true], ["warlord", -46, 96, "over", true]].filter((p) => only.includes(p[0]))) {
    // the driver's teleport, not the page's: the server must know where they are, or nobody is told to run the foes there
    await Promise.all([a.teleport(zone, x - OX[zone], z), b.teleport(zone, x - OX[zone], z + (k === "boar" ? 8 : 3))]);
    const run = await until(async () => (await Promise.all([a.V("online"), b.V("online")])).filter((o) => o.runner).length === 1, { timeout: 20000 });
    check(run.ok, `one of the two runs the ${zone}'s foes`);
    const those = async (p) => (await p.V("online")).mobs.filter((m) => m.k === k && Math.hypot(m.x - x, m.z - z) < 60);
    const bodies = await until(async () => (await Promise.all([a, b].map((p) => p.V("mobs")))).every((l) => { const n = l.filter((m) => m.k === k); return n.length && n.every((m) => m.body); }), { timeout: 40000 });
    check(bodies.ok, `both players' ${k}s wear their own bodies`);
    await sleep(2500);
    let gap = 99, seen = 0;
    for (let i = 0; i < 8; i++) {
      const [m, n] = await Promise.all([those(a), those(b)]);
      const d = m.map((p) => { const q = n.find((r) => r.key === p.key); return q ? Math.hypot(p.x - q.x, p.z - q.z) : 99; });
      if (d.length) { seen = d.length; gap = Math.min(gap, Math.max(...d)); }
      await sleep(400);
    }
    check(gap < 1, `${seen} of kind ${k} stand in the same places for both (${gap.toFixed(2)} m apart at most)`);
    const near = async (p) => { const s = await p.V("state"); return (await those(p)).sort((m, n) => Math.hypot(m.x - s.x, m.z - s.z) - Math.hypot(n.x - s.x, n.z - s.z))[0]; };
    if (fight) {
      const { key, hp } = await near(b);
      const strike = async (dmg) => { const m = (await those(b)).find((n) => n.key === key); if (!m) return; await b.V("teleport", m.x + 1.2, m.z + 0.8, zone); await b.V("hitMob", k, dmg); };
      const other = async () => (await those(a)).find((n) => n.key === key);
      let left = hp;
      for (let i = 0; i < 12 && left >= hp; i++) { await strike(5); await sleep(700); left = (await other())?.hp ?? 0; }
      check(left < hp, `a ${k} ${b.name} strikes is hurt for ${a.name} too (${hp} to ${left})`);
      const m = await other(); if (m) { await a.V("aim", m.x, m.z); await sleep(700); await a.page.screenshot({ path: `${out}/${k}_struck.png` }); }
      // the hook strikes whichever is nearest, and bandits scatter: any of the camp may fall first, but for both players
      const camp = (await those(a)).map((n) => n.key);
      const fallen = async () => { const [m, n] = await Promise.all([those(a), those(b)]); return camp.filter((c) => !m.some((q) => q.key === c) && !n.some((q) => q.key === c)); };
      for (let i = 0; i < 30 && !(await fallen()).length; i++) { await strike(60); await sleep(700); }
      const down = await fallen();
      check(down.length > 0, `and one falls for both (${down.join(", ")} of ${camp.join(", ")})`);
      await a.page.screenshot({ path: `${out}/${k}_fallen.png` });
    }
    const m = await near(b); if (m) { await b.V("aim", m.x, m.z); await sleep(1200); await b.page.screenshot({ path: `${out}/${k}.png` }); }
  }
  for (const p of [a, b]) check(p.errors.length === 0, `${p.name} has no page errors (${p.errors.slice(0, 2).join(" | ").slice(0, 200)})`);
} finally { await real.close(); stack.stop(); }
process.exit(failed ? 1 : 0);
