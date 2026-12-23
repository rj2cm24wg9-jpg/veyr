// Two real players under Bram's bell, one at a desk and one on a phone, in one world on the local realm: the ring is drawn for both,
// follows and is fixed for both at the same moment, and comes to its rim for both.
//   npm run mp:build && node scripts/bram-toll-two.mjs --out <dir> [--tier low] [--realm-port 8791] [--web-port 4191]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg } from "./lib/harness.mjs";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";

const out = arg("out", "/tmp/bram-toll"), tier = arg("tier", "low");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: Number(arg("realm-port", "8791")), webPort: Number(arg("web-port", "4191")) });
const browser = await launch();
/** This player's screen and tier, and a note of the ring as the graphics card is given it: only a ring that is drawn is given anything. */
const seat = (size, ctxOpts) => ({
  stack, players: [], renderEvery: 8, size,
  browser: { newContext: async (o) => {
    const ctx = await browser.newContext({ ...o, ...ctxOpts });
    await ctx.addInitScript((t) => {
      try { localStorage.setItem("veyrmarch.quality", t); } catch {}
      const gl = WebGL2RenderingContext.prototype, where = gl.getUniformLocation, set = gl.uniform1f, ours = new WeakMap();
      window.__toll = [];
      gl.getUniformLocation = function (p, n) { const l = where.call(this, p, n); if (l && (n === "uAt" || n === "uFixed")) ours.set(l, n); return l; };
      gl.uniform1f = function (l, v) { const n = l && ours.get(l); if (n) window.__toll.push([n, +v.toFixed(3), Date.now()]); return set.call(this, l, v); };
    }, tier);
    return ctx;
  } },
});
const both = (f) => Promise.all([A, B].map(f));
let A, B;
try {
  A = await newPlayer(seat([1280, 720], {}), "Ada");
  B = await newPlayer(seat([390, 844], { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), "Bel", { code: A.code });
  await both((p) => p.V("god", true));
  await A.teleport("over", 37, 112); await B.teleport("over", 43, 108);
  const boss = (p) => p.V("bossState", "bram");
  assert.ok((await until(async () => { await both((p) => p.clearModals()); return !["dormant", "intro"].includes((await boss(A))?.st); }, { timeout: 60000, every: 250 })).ok, "he wakes: " + JSON.stringify([await both((p) => p.state()), await both(boss)]));
  await stack.dev("give", { char: A.char, def: "wpn_grave_blade", n: 1, equip: true });
  assert.ok((await until(async () => { await A.V("strike", "bram", 50); return (await boss(A)).phase >= 2; }, { timeout: 60000, every: 280 })).ok, "the forest rages");
  const runs = await both(boss); console.log("puppet:", runs.map((b) => b.puppet));
  assert.equal(runs.filter((b) => b.puppet).length, 1, "one of them runs him, the other is shown him");
  const seen = (p) => p.page.evaluate(() => { const l = window.__toll, on = l.findLast(([n, v]) => n === "uFixed" && v === 1), top = Math.max(0, ...l.filter(([n]) => n === "uAt").map(([, v]) => v)); return { fixed: on?.[2] ?? 0, top, n: l.length }; });
  let shots = 0, told = null; const trace = [], t0 = Date.now();
  await until(async () => {
    await both((p) => p.clearModals());
    const b = await boss(A), bb = await boss(B), line = `${b.st}/${bb.st} ${b.hp}`;
    if (trace.at(-1)?.slice(1).join() !== line) trace.push([Date.now() - t0, line]);
    if (b.st === "stalk") { const s = b.x > 40 ? -1 : 1; await Promise.all([A.V("teleport", b.x + s * 6, 117, "over"), B.V("teleport", b.x + s * 6.5, 111, "over")]); }
    await both(async (p) => { const s = await p.state(), q = await boss(p); await p.V("face", Math.atan2(q.x - s.x, q.z - s.z), 0.42); });
    if (b.st === "leaptell") {
      await both((p, i) => p.page.screenshot({ path: join(out, `two-${i ? "phone" : "desk"}-${++shots}.png`), timeout: 60000 }));
      await until(async () => !["leaptell", "leap"].includes((await boss(A)).st), { timeout: 8000, every: 50 });
      const s = await both(seen);
      if (s.every((q) => q.fixed && q.top > 0.8)) told = s;
    }
    return told;
  }, { timeout: 90000, every: 60 });
  if (!told) console.log(JSON.stringify(trace.slice(-60)));
  assert.ok(told, "the ring was drawn, fixed and filled for both: " + JSON.stringify(await both(seen)));
  console.log("both:", JSON.stringify(told), "fixed", Math.abs(told[0].fixed - told[1].fixed), "ms apart");
  assert.ok(Math.abs(told[0].fixed - told[1].fixed) < 500, "at the same moment");
} finally {
  await browser.close(); await stack.stop?.(); await stack.close?.();
}
process.exit(0);
