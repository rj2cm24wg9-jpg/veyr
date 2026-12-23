// Two players in one realm on phone-sized Low screens.
//   npm run mp:build && node --experimental-strip-types scripts/shared-check.mjs --out /tmp/shared
// 1. While the realm does not know the night foes (data/night.ts) none wake there, and Sera does not offer the hunt.
// 2. Both players see the same boar in the same place, in its own body.
import { mkdirSync } from "node:fs";
import { REALM_KNOWS_NIGHT } from "../src/game/data/night.ts";
import { arg, OX } from "./lib/harness.mjs";
import { launch, Player, sleep, startStack, until } from "./mp/driver.mjs";

const out = arg("out", "/tmp/shared"); mkdirSync(out, { recursive: true });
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
  if (!REALM_KNOWS_NIGHT) {
    await Promise.all([pin(a, 23), pin(b, 23)]);
    await a.V("teleport", 0, 60, "over"); await b.V("teleport", 4, 62, "over"); // the graves, where they rise in single player
    let most = 0;
    for (let i = 0; i < 12; i++) { most = Math.max(most, ...(await Promise.all([a.V("night"), b.V("night")])).map((n) => n.length)); await sleep(1000); }
    check(most === 0, `no night foe wakes in a shared realm at 23:00 (${most} at most)`);
    const there = await a.page.evaluate(() => { window.__veyr.setHour(23); return window.__veyr.talkNpc("sera"); });
    const replies = () => a.page.evaluate(() => [...document.querySelectorAll(".vm-reply")].map((e) => e.textContent.trim()));
    /** through her lines to replies other than `old`; a line types itself out first, slowly under software rendering */
    const toReplies = async (old = "") => {
      let n = 0;
      const r = await until(async () => {
        const now = await replies();
        if (now.length && now.join() !== old) return now;
        if (++n % 12 === 0 && !now.length) await a.V("talkNext");
      }, { timeout: 60000, every: 500 });
      return r.value ?? [];
    };
    const first = await toReplies(), ask = first.findIndex((r) => /moving tonight/i.test(r));
    check(there && ask >= 0, `Sera talks of the night there (${first.join(" / ")})`);
    if (ask >= 0) await a.V("choose", ask);
    const then = await toReplies(first.join());
    check(then.length > 0 && !then.some((r) => /hunt the warg/i.test(r)), `but does not offer the hunt, which that realm could not pay (${then.join(" / ")})`);
    await a.page.screenshot({ path: `${out}/sera.png` });
    for (let i = 0; i < 8; i++) await a.V("talkNext").catch(() => {});
  }
  await Promise.all([pin(a, 12), pin(b, 12)]);
  const X = OX.kingdom - 60;
  for (const p of [a, b]) { await p.V("god", true); await p.V("loadZone", "kingdom"); }
  await a.V("teleport", X + 14, 72, "kingdom"); await b.V("teleport", X + 14, 80, "kingdom");
  const boars = async (p) => (await p.V("online")).mobs.filter((m) => m.k === "boar");
  const bodies = await until(async () => (await Promise.all([a, b].map((p) => p.V("mobs")))).every((l) => { const n = l.filter((m) => m.k === "boar"); return n.length && n.every((m) => m.body); }), { timeout: 40000 });
  check(bodies.ok, "both players' boars wear their own bodies");
  await sleep(2500);
  let gap = 99, seen = 0;
  for (let i = 0; i < 8; i++) {
    const [m, n] = await Promise.all([boars(a), boars(b)]);
    const d = m.map((x) => { const y = n.find((q) => q.key === x.key); return y ? Math.hypot(x.x - y.x, x.z - y.z) : 99; });
    if (d.length) { seen = d.length; gap = Math.min(gap, Math.max(...d)); }
    await sleep(400);
  }
  check(gap < 1, `the same ${seen} boars stand in the same places for both (${gap.toFixed(2)} m apart at most)`);
  const [m] = await boars(b); await b.V("aim", m.x, m.z); await sleep(1200); await b.page.screenshot({ path: `${out}/boar.png` });
  for (const p of [a, b]) check(p.errors.length === 0, `${p.name} has no page errors (${p.errors.slice(0, 2).join(" | ").slice(0, 200)})`);
} finally { await real.close(); stack.stop(); }
process.exit(failed ? 1 : 0);
