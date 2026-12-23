// The boar and the hounds in the kingdom, the crocodile in the Mire, the skeletons on the ash road, the bandits and the orc warlord: each wears its own body, moves, strikes and
// falls.   node scripts/beast-check.mjs --url http://127.0.0.1:4173/ --out /tmp/beasts [--only boar,croc,hound,skeleton,bandit,warlord] [--quality low]
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";

const out = arg("out", "/tmp/beasts"); mkdirSync(out, { recursive: true });
const only = arg("only", "boar,croc").split(",");
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 844, height: 390, quality: arg("quality", "low"), touch: true, query: "?bench=1" });
const PLACES = { boar: [OX.kingdom - 60, 72, "kingdom"], croc: [OX.mire + 60, 10, "mire"], hound: [OX.kingdom - 96, -66, "kingdom"], skeleton: [OX.waste - 8, -120, "waste"], bandit: [OX.kingdom + 94, -84, "kingdom"], warlord: [-52, 102, "over"] };
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const stand = [];
h.page.on("console", (m) => /stand-in body/.test(m.text()) && stand.push(m.text().slice(0, 120)));
try {
  await h.enter("Beasts");
  await h.V("god", true);
  await h.page.evaluate(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr.setHour(12); cb(t); }); });
  for (const kind of only) {
    const [x, z, zone] = PLACES[kind];
    await h.V("loadZone", zone);
    await h.V("teleport", x + 9, z + 9, zone);
    const near = async () => { const s = await h.V("state"); return (await h.V("mobs")).filter((m) => m.k === kind).map((m) => ({ ...m, d: Math.hypot(m.x - s.x, m.z - s.z) })).sort((a, b) => a.d - b.d)[0]; };
    let m;
    for (let i = 0; i < 30 && !(m = await near())?.body; i++) await h.settle(2);
    check(!!m, `a ${kind} lives in the ${zone}`);
    if (!m) continue;
    check(m.body, `the ${kind} wears its own body`);
    const shot = async (name) => { const at = await near(); if (at) await h.V("aim", at.x, at.z); await h.settle(1); await h.page.screenshot({ path: `${out}/${kind}_${name}.png` }); };
    const others = async () => (await h.V("mobs")).filter((n) => n.k === kind);
    for (let i = 0; i < 20 && !(await others()).every((n) => n.body); i++) await h.settle(2);
    const all = await others();
    check(all.every((n) => n.body), `every ${kind} there does (${all.filter((n) => n.body).length} of ${all.length})`);
    await shot("calm");
    await h.V("teleport", m.x + 1.6, m.z + 2.4, zone);
    const hp = m.hp, from = { x: m.x, z: m.z }; let moved = 0;
    for (let i = 0; i < 7; i++) { await shot(`near${i}`); const n = await near(); moved = Math.max(moved, Math.hypot(n.x - from.x, n.z - from.z)); }
    check(moved > 0.3, `it comes for the player (${moved.toFixed(1)} m)`);
    const many = async () => (await h.V("mobs")).filter((n) => n.k === kind).length;
    const alive = await many(); let left = hp;
    for (let i = 0; i < 45 && (await many()) === alive; i++) { const n = await near(); if (n.d > 2) await h.V("teleport", n.x + 0.9, n.z + 1.3, zone); await h.V("aim", n.x, n.z); await h.V("swing", true); await h.settle(3); left = Math.min(left, n.hp); }
    check(left < hp, `it can be hurt (${hp} to ${left})`);
    if ((await many()) < alive) for (let i = 0; i < 3; i++) { await h.settle(2); await h.page.screenshot({ path: `${out}/${kind}_dead${i}.png` }); }
    const p = await h.V("perf"); console.log(`     ${kind}: ${p.calls} draws, ${p.tris} triangles in view`);
  }
  const ours = stand.filter((s) => only.some((k) => s.startsWith(`[mob] ${k} `)));
  check(ours.length === 0, `neither keeps a stand-in body (${ours.join(" | ")})`);
  if (stand.length > ours.length) console.log(`     others that do: ${[...new Set(stand.filter((s) => !ours.includes(s)).map((s) => s.split(" ")[1]))].join(", ")}`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
