// WILDLIFE-01 gameplay check: find wildlife, watch it notice and flee, hunt one with the existing combat,
// dress the carcass once, and confirm it cannot be dressed twice. Works against a local preview or a
// deployed one.
//   node scripts/wildlife-check.mjs --url http://127.0.0.1:4173/ [--out dir]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, page, settle } = h;
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const shot = (name) => (out ? page.screenshot({ path: join(out, `wildlife-${name}.png`) }) : null);
const wild = (zone = "over") => V("wild", zone);
const find = async (key, zone = "over") => (await wild(zone)).find((m) => m.key === key);
const count = (items, def) => items.filter((s) => s.startsWith(def + ":")).reduce((a, s) => a + Number(s.split(":")[1]), 0);

try {
  await h.enter("Ranger");
  await V("god", true);

  // ---- find wildlife: every species is out in the forest, each standing on open ground
  await V("teleport", 0, 40, "over");
  await settle(10);
  const all = await wild("over");
  const kinds = new Set(all.filter((m) => m.alive).map((m) => m.k));
  check(kinds.has("deer") && kinds.has("rabbit") && kinds.has("wolf"), `deer, rabbits and wolves live in Hearthfen (${[...kinds].join(", ")}; ${all.length} animals)`);
  let dry = true;
  for (const m of all) {
    const g = await V("ground", m.x, m.z);
    if (g.blocked || !Number.isFinite(g.y)) dry = false;
  }
  check(dry, "no animal stands in water or off the ground");

  // ---- observe: a rabbit at rest; a player walking up makes it look, then run
  const r0 = all.find((m) => m.key === "r1") ?? all.find((m) => m.k === "rabbit");
  await V("teleport", r0.x + 30, r0.z, "over");
  await V("aim", r0.x, r0.z);
  await settle(40);
  const calm = await find(r0.key);
  check(["idle", "graze", "wander", "rest"].includes(calm.ws), `the rabbit is calm with nobody near (${calm.ws})`);
  const seen = new Set();
  for (let d = 26; d >= 3; d -= 1.5) {
    const r = await find(r0.key);
    await V("teleport", r.x + d, r.z, "over");
    await V("aim", r.x, r.z);
    await settle(12);
    seen.add((await find(r0.key)).ws);
    if (seen.has("flee")) break;
  }
  check(seen.has("alert") || seen.has("flee"), `the rabbit notices the approach (${[...seen].join(" > ")})`);
  check(seen.has("flee"), "the rabbit bolts when the player comes close");
  await shot("rabbit-flees");

  // ---- a deer: alert from afar, then it runs, with the herd
  const d0 = all.find((m) => m.key === "d1") ?? all.find((m) => m.k === "deer");
  const dseen = new Set();
  // walk up at a walking pace (about a metre every few frames), straight at it
  const why = [];
  for (let d = 34; d >= 4; d -= 0.8) {
    const r = await find(d0.key);
    await V("teleport", r.x + d, r.z + 1, "over");
    await V("aim", r.x, r.z);
    await settle(6);
    const now = await find(d0.key);
    if (!dseen.has(now.ws)) why.push(`${now.ws}(${now.why})@${d.toFixed(0)}m`);
    dseen.add(now.ws);
    if (dseen.has("flee")) break;
  }
  check(dseen.has("alert"), `the deer stares before it runs (${why.join(" > ")})`);
  check(dseen.has("flee"), "the deer runs");
  await shot("deer-runs");

  // ---- wolves: shown, and a wolf on its own ground turns on the player
  const w0 = all.find((m) => m.key === "w1") ?? all.find((m) => m.k === "wolf");
  const wseen = new Set();
  for (let i = 0; i < 20; i++) {
    const w = await find(w0.key);
    await V("teleport", w.x + 7, w.z, "over");
    await settle(12);
    const now = await find(w0.key);
    wseen.add(now.ws);
    if (now.st !== "idle") break;
  }
  check(wseen.has("hunt") || wseen.has("attack"), `the wolf warns, then hunts on its ground (${[...wseen].join(" > ")})`);

  // ---- hunt a rabbit with the existing combat: swing at it, else land the blow through the same hit path
  await V("teleport", 0, 40, "over");
  await settle(30);
  const prey = (await wild("over")).filter((m) => m.k === "rabbit" && m.alive).sort((a, b) => Math.hypot(a.x, a.z - 40) - Math.hypot(b.x, b.z - 40))[0];
  let killed = false;
  for (let i = 0; i < 10 && !killed; i++) {
    const r = await find(prey.key);
    if (!r.alive) {
      killed = true;
      break;
    }
    await V("teleport", r.x, r.z - 1.2, "over");
    await V("aim", r.x, r.z);
    await V("press", "attackDown");
    await V("press", "attackUp");
    await settle(14);
  }
  let swung = (await find(prey.key)).alive === false;
  if (!swung) {
    const r = await find(prey.key);
    await V("teleport", r.x, r.z - 1, "over");
    for (let i = 0; i < 5 && (await find(prey.key)).alive; i++) await V("hitMob", "rabbit", 4);
  }
  await settle(4);
  const dead = await find(prey.key);
  check(!dead.alive, `the rabbit falls to the player's ${swung ? "swing" : "blows"}`);
  check(dead.carcass && dead.shown, "it leaves a carcass on the ground");

  // ---- dress it once
  await V("teleport", dead.x + 0.9, dead.z, "over");
  await V("aim", dead.x, dead.z);
  await settle(4);
  const prompt = await V("prompt");
  check(/rabbit/i.test(prompt), `the carcass offers to be dressed ("${prompt}")`);
  const before = (await V("state")).items;
  await V("interact");
  await page.waitForFunction((k) => window.__veyr.wild("over").find((m) => m.key === k)?.claim === "taken", prey.key, { timeout: 30000 }).catch(() => {});
  await settle(10);
  const after = (await V("state")).items;
  const meat = count(after, "mat_meat") - count(before, "mat_meat");
  check(meat >= 1, `dressing pays meat (+${meat}; bag ${after.filter((s) => /mat_(meat|leather|bone)/.test(s)).join(", ")})`);
  const done = await find(prey.key);
  check(done.claim === "taken" && !done.carcass, "the carcass is used up");
  await shot("dressed");

  // ---- and never twice
  await settle(4);
  const again = await V("prompt");
  check(!/rabbit/i.test(again), `no second prompt ("${again}")`);
  await V("interact");
  await settle(30);
  const twice = (await V("state")).items;
  check(count(twice, "mat_meat") === count(after, "mat_meat") && count(twice, "mat_leather") === count(after, "mat_leather"), "a second try pays nothing");

  const errs = h.errors.filter((e) => !/favicon|ERR_NAME_NOT_RESOLVED|net::ERR_|Failed to load resource/i.test(e));
  check(errs.length === 0, "no console errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
} catch (e) {
  check(false, "the check ran to the end: " + (e?.message ?? e));
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} failed` : "\nall passed");
process.exit(fails.length ? 1 : 0);
