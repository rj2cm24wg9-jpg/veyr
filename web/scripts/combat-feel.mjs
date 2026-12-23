// CB-02 readability: a staged fight, stepped frame by frame, photographed at fixed moments of a blow.
//   node scripts/combat-feel.mjs --url http://127.0.0.1:4173/ --out /tmp/cf [--phone] [--quality low]
// The same script runs against an older build, so before and after are the same fight.
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
const out = arg("out", "/tmp/cf"); mkdirSync(out, { recursive: true });
const phone = process.argv.includes("--phone");
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: phone ? 844 : 1280, height: phone ? 390 : 720, quality: arg("quality", "low"), touch: phone, seed: 7, query: "?fixed=1&hold=1&bench=1&batchSteps=1" });
const t0 = Date.now();
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + "s", ...a);
const step = (n) => h.V("step", n);
const shot = async (name) => { await h.page.screenshot({ path: `${out}/${name}.png` }); log("shot", name); };
const part = arg("part", "all"); // fight | loot | all
/** Draw calls and triangles of one rendered frame, counted at the GL calls (all passes). */
const draws = () => h.page.evaluate(async () => {
  const p = WebGL2RenderingContext.prototype, n = { calls: 0, tris: 0 }, old = {};
  for (const [f, c, i] of [["drawElements", 1, -1], ["drawArrays", 2, -1], ["drawElementsInstanced", 1, 4], ["drawArraysInstanced", 2, 3]]) {
    old[f] = p[f];
    p[f] = function (...a) { n.calls++; if (a[0] === this.TRIANGLES) n.tris += (a[c] / 3) * (i < 0 ? 1 : a[i]); return old[f].apply(this, a); };
  }
  await window.__veyr.step(1);
  Object.assign(p, old);
  return n;
});
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const near = () => h.page.evaluate(() => { const s = window.__veyr.state(); return window.__veyr.mobs().map((m) => ({ ...m, d: Math.hypot(m.x - s.x, m.z - s.z) })).sort((a, b) => a.d - b.d)[0]; });
const faceNear = async () => { const m = await near(); const s = await h.V("state"); if (m) await h.V("face", Math.atan2(m.x - s.x, m.z - s.z)); return m; };
/** Swings and steps to the frame the blow lands; false if it never does. */
const land = async (heavy) => {
  await h.V("heal");
  for (let tries = 0; tries < 5; tries++) {
    await faceNear();
    const n = (await h.V("combatLog")).length;
    await h.V("swing", heavy);
    for (let i = 0; i < 40; i++) { await step(2); if ((await h.V("combatLog")).length > n) return true; }
  }
  return false;
};
try {
  const pump = setInterval(() => h.page.evaluate(() => void window.__veyr?.step?.(20)).catch(() => {}), 300);
  await h.enter("Feel");
  clearInterval(pump);
  log("in play");
  await h.V("setHour", 15);
  await h.V("god", true);
  if (part !== "loot") {
  const [k, x, z] = arg("at", "bandit,150,150").split(",");
  await h.V("teleport", +x, +z, "over");
  await step(20);
  await h.V("soloPlace");
  await step(30);
  await h.V("wield", "wpn_iron_sword"); // after the realm's first bag sync, which would put it back
  log("mobs", JSON.stringify((await h.V("mobs")).filter((m) => m.k === k).slice(0, 8)));
  await h.V("spawnTest", k, 3);
  for (let i = 0; i < 40; i++) { await step(8); const m = await near(); if (m && m.d < 1.9) break; }
  log("closest", JSON.stringify(await near()));
  check(await land(false), "a light blow lands"); await step(2); await shot("1-light"); log("a blow, one frame", JSON.stringify(await draws()));
  await step(14); await shot("2-light-late");
  await step(40); log("between blows", JSON.stringify(await draws()));
  check(await land(true), "a heavy blow lands"); await step(2); await shot("3-heavy");
  await step(14); await shot("4-heavy-late");
  await step(30);
  await h.V("god", false); await h.V("takeBlow", 9); await step(8); await shot("5-hurt"); await h.V("god", true); await h.V("heal");
  }
  // a real foe (a test one never pays), to see it fall and what it carried
  if (part !== "fight") {
    const count = async () => (await h.V("mobs")).length;
    const named = () => h.page.evaluate(() => [...document.querySelectorAll(".vm-float-heal")].map((e) => e.textContent).filter((t) => /^\+\d+ \D/.test(t)));
    await h.V("teleport", -39, 90, "over"); await step(10); await h.V("soloPlace"); await step(10);
    await h.V("wield", "wpn_iron_sword");
    let got = [];
    for (let n = 1; n <= 4 && !got.length; n++) {
      const g = await near();
      if (!g || g.d > 30) break;
      await h.V("teleport", g.x + 1.4, g.z, "over"); await step(4); await h.V("soloPlace");
      const was = await count();
      for (let i = 0; i < 12 && (await count()) >= was; i++) await land(i % 2 === 1);
      log("fell", g.k); await shot(`6-${n}-falls`);
      for (let i = 0; i < 24 && !got.length; i++) { await step(4); if (i === 7) log("loot out", JSON.stringify(await draws())); if (i === 3 || i === 7 || i === 11 || i === 14) await shot(`7-${n}-loot${i}`); got = await named(); }
    }
    if (got.length) await shot("8-named");
    check(got.length > 0, "loot is named: " + got.join(", "));
  }
  check(h.errors.length === 0, "no page errors " + h.errors.slice(0, 3).join(" | "));
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
