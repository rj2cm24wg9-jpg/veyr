// Deep expansion check: each new boss wakes when a fighter enters its arena, takes damage through its phases and
// dies once; the deep lands load with their creatures. node scripts/e2e/deep-bosses.mjs --url http://127.0.0.1:4173/ --out /tmp/deep
import { mkdirSync } from "node:fs";
import { arg, open } from "../lib/harness.mjs";

const out = arg("out", "/tmp/deep");
mkdirSync(out, { recursive: true });
const only = arg("only", "");
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, quality: "low" });
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const OX = { hunt: 5000, mire: 9000, waste: 13000, sump: 19000, wyrm: 21000, heart: 23000 };
const BOSSES = [
  ["hollow_bear", "hunt", -92, 110], ["broodmother", "mire", -96, 104], ["tuskgrave", "waste", 100, -136],
  ["sump_mother", "sump", 0, 120], ["ash_wyrm", "wyrm", 0, 120], ["hydra", "heart", 0, 120],
].filter((b) => !only || only.split(",").includes(b[0]));
const until = async (fn, frames = 400) => { for (let i = 0; i < frames; i++) { const v = await fn(); if (v) return v; await h.settle(2); } return null; };
try {
  console.log("entering"); await h.enter("Delver"); console.log("in world");
  await h.V("god", true);
  // level and weapon in the device's own realm, which decides the damage of every blow
  check(await h.V("soloXp", 50), "level 50 written to the device's realm");
  check(await h.V("soloWield", "wpn_veyrite_greatsword"), "a veyrite greatsword equipped in the device's realm");
  for (const [id, zone, x, z] of BOSSES) {
    const ox = OX[zone];
    await h.V("loadZone", zone);
    await until(async () => (await h.V("zoneLoads")).built.includes(zone) && (await h.V("bossState", id)));
    await h.V("teleport", ox + x, z + 9, zone);
    await h.settle(10);
    const s0 = await h.V("bossState", id); console.log(id, "state", JSON.stringify(s0));
    check(!!s0, `${id}: built in ${zone}`);
    if (!s0) continue;
    if (zone === "sump" || zone === "wyrm" || zone === "heart") {
      const mobs = await h.V("zoneMobs", zone);
      check(mobs.length >= 8, `${zone}: ${mobs.length} creatures (${[...new Set(mobs.map((m) => m.k))].join(",")})`);
    }
    await h.V("teleport", ox + x, z + 6, zone);
    await h.V("aim", ox + x, z);
    const woke = await until(async () => { const s = await h.V("bossState", id); return s && s.st !== "dormant" && s.st !== "intro" ? s : null; }, 600);
    check(!!woke, `${id}: wakes and fights (${woke?.st})`);
    await h.settle(20);
    await h.page.screenshot({ path: `${out}/${id}-fight.png` });
    // real swings, as a player lands them (the strike hook only reaches an online realm)
    const phases = new Set();
    let hurt = false;
    for (let i = 0; i < 500; i++) {
      const s = await h.V("bossState", id);
      if (!s || s.hp <= 0 || s.st === "dying" || s.st === "dead") break;
      phases.add(s.phase);
      if (s.hp < s.max) hurt = true;
      await h.V("teleport", s.x, s.z - 1.8, zone);
      if (i % 5 === 0) await h.V("soloPlace"); // the device's realm keeps the place a door would have written
      await h.V("aim", s.x, s.z);
      if (i % 25 === 0 || s.st === "dormant") { const p = await h.V("state"); console.log("  ", id, i, s.st, "phase", s.phase, Math.round(s.hp), "/", s.max, "| player", p.zone, p.mode, Math.round(p.hp ?? -1), p.dead ? "dead" : ""); }
      if (s.st === "dormant") { check(false, `${id}: the fight reset before the kill`); break; }
      await h.V("swing", i % 4 === 3);
      await h.settle(3);
    }
    check(hurt, `${id}: swings hurt it`);
    const end = await until(async () => { const s = await h.V("bossState", id); return s && (s.st === "dead" || s.st === "dying") ? s : null; }, 200);
    check(!!end, `${id}: dies (${end?.st}); phases seen ${[...phases].join(",")}`);
    check(phases.size >= 2, `${id}: more than one phase`);
    await h.settle(30);
    await h.page.screenshot({ path: `${out}/${id}-down.png` });
  }
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
