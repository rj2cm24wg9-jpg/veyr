// Hearthfen's hens and yard cat, seen by two players in one realm on phone-sized Low screens.
//   npm run mp:build && node --experimental-strip-types scripts/yard-check.mjs --out /tmp/yard
// Both see the same undisturbed hens; one runs through the yard and both see them scatter, then regroup; the cat washes.
import { mkdirSync } from "node:fs";
import { YARD } from "../src/game/play/yard.ts";
import { arg } from "./lib/harness.mjs";
import { launch, Player, sleep, startStack, until } from "./mp/driver.mjs";

const out = arg("out", "/tmp/yard");
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const stack = await startStack();
const real = await launch();
// the driver's players, on a phone
const browser = { newContext: (o) => real.newContext({ ...o, hasTouch: true, isMobile: true }) };
try {
  const session = { stack, browser, players: [], size: [844, 390], renderEvery: 1 };
  const a = await new Player(session, "Fen").open(), b = await new Player(session, "Rowan").open();
  const { code } = await a.enter({ create: true });
  await b.enter({ code });
  const yard = (p) => p.V("yard");
  const both = () => Promise.all([yard(a), yard(b)]);
  const shot = (p, name) => p.page.screenshot({ path: `${out}/${name}.png` });
  const stand = async (p, x, z, at, d) => { await p.V("teleport", x, z, "over"); await p.V("aim", at.x, at.z); await p.V("camDistance", d); };
  // Fen watches through their own eyes, so nothing of theirs is in the way
  await stand(a, YARD.x + 4.4, YARD.z + 2.2, YARD, null);
  await a.page.keyboard.press("v");
  await a.V("face", Math.atan2(-4.4, -2.2), 0.24);
  await stand(b, YARD.x + 0.6, YARD.z + 9.5, YARD, 4.4);
  for (const p of [a, b]) check((await until(async () => (await p.has("yard")) && (await yard(p)).drawn >= 1)).ok, `${p.name} has the yard on screen`);
  await sleep(1500);

  const gap = (m, n) => Math.max(...m.hens.map((h, i) => Math.hypot(h.x - n.hens[i].x, h.z - n.hens[i].z)));
  let worst = 0;
  const acts = new Set();
  for (let i = 0; i < 6; i++) { const [m, n] = await both(); worst = Math.max(worst, gap(m, n)); m.hens.forEach((h) => acts.add(h.act)); await shot(a, `1_calm_${i}`); if (!i) await shot(b, "1_calm_other"); await sleep(700); }
  check(worst < 0.3, `both players see the same hens in the same places (largest gap ${worst.toFixed(2)} m)`);
  check(acts.has("forage") && acts.has("walk"), `they feed and wander (${[...acts]})`);

  // Rowan runs straight through; Fen only watches
  const spread = (y) => y.hens.reduce((s, h) => s + Math.hypot(h.x - YARD.x, h.z - YARD.z), 0) / y.hens.length;
  const calmSpread = spread(await yard(a));
  const fled = [0, 0];
  let widest = 0, running = true;
  const go = b.walkTo(YARD.x - 0.4, YARD.z - 3, { sprint: true, timeout: 25000 }).catch(() => {}).then(() => { running = false; });
  let shots = 0;
  for (let i = 0; (running || (shots && shots < 7)) && i < 60; i++) {
    const [m, n] = await both();
    [m, n].forEach((y, k) => { fled[k] = Math.max(fled[k], y.hens.filter((h) => h.mood === "flee" || h.mood === "wary").length); });
    widest = Math.max(widest, spread(m));
    if (fled[0]) { shots++; await shot(a, `2_scatter_${String(i).padStart(2, "0")}`); if (i % 2) await shot(b, `2_scatter_other_${String(i).padStart(2, "0")}`); }
  }
  await go;
  check(fled[1] >= 4, `the runner's own hens scatter (${fled[1]} of 6)`);
  check(fled[0] >= 4, `the watcher sees them scatter from the other player (${fled[0]} of 6)`);
  check(widest > calmSpread + 0.4, `they spread out (${calmSpread.toFixed(1)} m to ${widest.toFixed(1)} m from the middle)`);
  await stand(b, YARD.x + 0.6, YARD.z + 9.5, YARD, 4.4);
  const back = await until(async () => { const [m, n] = await both(); return [...m.hens, ...n.hens].every((h) => h.mood === "calm") && gap(m, n) < 0.35; }, { timeout: 45000 });
  check(back.ok, "they regroup, and both players see the same flock again");
  if (!back.ok) for (const y of await both()) console.log("     " + y.hens.map((h) => `${h.mood} ${h.x.toFixed(1)},${h.z.toFixed(1)}`).join(" | "));
  await shot(a, "3_regrouped");

  const cat = await until(async () => { const { cat } = await yard(a); return cat.act === "groom" && cat.mood === "calm" && cat.at < 28; }, { timeout: 90000 });
  if (!cat.ok) { const y = await yard(a); console.log("     ", JSON.stringify({ cat: y.cat, sun: y.sun, hour: (await a.state()).hour })); }
  check(cat.ok, "the cat settles on a sunny spot and washes");
  const [c, d] = (await both()).map((y) => y.cat);
  check(Math.hypot(c.x - d.x, c.z - d.z) < 0.4, `on the same spot for both players (${c.x.toFixed(1)}, ${c.z.toFixed(1)} and ${d.x.toFixed(1)}, ${d.z.toFixed(1)})`);
  // from the side with nothing in the way, through the player's own eyes
  const clear = await a.page.evaluate(([x, z, yaw]) => {
    for (const k of [4, -4, 3, -3, 5, -5, 2, -2, 6, -6, 1, -1, 0, 7, -7, 8]) {
      const s = Math.sin(yaw + k * 0.3927), o = Math.cos(yaw + k * 0.3927);
      if ([0.6, 1, 1.4, 1.8, 2.2, 2.6].every((r) => [-0.25, 0.25].every((e) => !window.__veyr.ground(x + s * r + o * e, z + o * r - s * e).blocked))) return { x: x + s * 1.5, z: z + o * 1.5 };
    }
    return { x: x + 1.9, z };
  }, [c.x, c.z, c.yaw]);
  await stand(a, clear.x, clear.z, c, null);
  await a.V("face", Math.atan2(c.x - clear.x, c.z - clear.z) + 0.1, 0.7);
  for (let i = 0; i < 4; i++) { await sleep(450); await shot(a, `4_cat_${i}`); }
  for (const p of [a, b]) check(!p.errors.length && !p.rpcFails.length, `${p.name}: no page or realm errors (${[...p.errors, ...p.rpcFails.map(String)].slice(0, 2).join(" | ")})`);
} finally { await real.close(); stack.stop(); }
process.exit(failed ? 1 : 0);
