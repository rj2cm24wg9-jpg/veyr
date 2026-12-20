// AUD: battle music and the Grave King's piece in a real page. Fighting brings in a cleared battle track
// once, the world piece comes back where it left off, the Grave King's piece begins with his
// introduction and belongs to him alone.
//   node scripts/music-fight.mjs [--url http://127.0.0.1:4173/] [--out dir]
// HEADLESS: this proves state and flow in software-rendered Chromium. Nobody hears anything here.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { CUES } from "../src/audio/manifest.ts";
import { arg, open, OX, tap } from "./lib/harness.mjs";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:4173/");
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, page } = h;
const requested = new Set();
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (path.startsWith("/audio/music/")) requested.add(path);
});
const fails = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) fails.push(what); };
const shot = (name) => (out ? page.screenshot({ path: join(out, `music-${name}.png`), timeout: 180000 }).catch(() => null) : null);
// Progress: name the phase the run is in, so a CI timeout says where it stopped instead of going silent.
// Each phase prints one line when it starts, a heartbeat prints every 30 s, and a kill signal (the step
// timeout) prints the phase before the process dies. Timing only: nothing here changes what is checked.
const t0 = Date.now();
let phaseName = "start", phaseAt = t0;
const secs = (since) => ((Date.now() - since) / 1000).toFixed(0);
const phase = (name) => { phaseName = name; phaseAt = Date.now(); console.log(`PHASE ${name} (+${secs(t0)}s)`); };
const beat = setInterval(() => console.log(`... still in phase "${phaseName}" for ${secs(phaseAt)}s (${secs(t0)}s total)`), 30000);
beat.unref();
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.log(`FAIL killed by ${sig} in phase "${phaseName}" after ${secs(phaseAt)}s in phase, ${secs(t0)}s total`); process.exit(1); });
const entryBudget = Number(arg("entry-budget", "240")) * 1000; // wall-clock cap on getting from the title into the world
const music = () => V("music");
const sounding = (m) => (m?.decks ?? []).filter((d) => !d.paused);
const until = (fn, a, timeout = 180000) => page.waitForFunction(fn, a, { timeout, polling: 250 }).then(() => true, () => false);
const cueIs = (cue, timeout) => until((c) => { const m = window.__veyr.music(); return !!m && m.cue === c && (c === null ? m.decks.every((d) => d.paused) : m.decks.some((d) => !d.paused && d.time > 0.3)); }, cue, timeout);
const desc = (m) => `cue ${m?.cue}, track ${m?.track}, sounding ${sounding(m).map((d) => `${d.src} @ ${d.time.toFixed(1)}s`).join(" + ") || "none"}, starts ${JSON.stringify(m?.starts)}`;
try {
  phase("entry: load page");
  await page.goto(url);
  await page.evaluate(() => localStorage.setItem("veyrmarch.muted", "0"));
  await page.reload();
  phase("entry: wait for title");
  await page.waitForSelector(".vm-title");
  await until(() => window.__veyr?.state?.().mode === "title");
  await page.mouse.click(8, 8);
  const inPlay = () => V("state").then((s) => s.mode === "play");
  phase("entry: title to world");
  const entryEnd = Date.now() + entryBudget;
  await tap(page, /^Single Player/);
  await tap(page, "New Character");
  await page.fill(".vm-creator:not(.vm-select) input", "Music");
  await tap(page, "Create");
  await page.waitForSelector(".vm-select");
  await tap(page, "Play");
  await tap(page, "New World");
  await tap(page, "Create");
  await until(() => window.__veyr?.state().mode === "play", null, Math.max(1, entryEnd - Date.now()));
  check(await inPlay(), `reaches the world (entry took ${secs(phaseAt)}s of ${entryBudget / 1000}s)`);
  if (!(await inPlay())) throw new Error(`stuck in entry: no world after ${secs(phaseAt)}s`);
  phase("calm: find a quiet place");
  await h.settle(4);
  await V("setHour", 12);
  // a place with nothing that fights within 60 m
  await V("god", true);
  const CALM = new Set(["deer", "horse", "mouse", "rabbit"]);
  const p0 = await V("state");
  const foes = (await V("mobs")).filter((m) => !CALM.has(m.k));
  const far = (x, z) => Math.min(...foes.map((m) => Math.hypot(m.x - x, m.z - z)));
  let calm = null;
  for (let x = p0.x - 120; x <= p0.x + 120; x += 12) for (let z = p0.z - 120; z <= p0.z + 120; z += 12) if (!calm || far(x, z) > far(calm.x, calm.z)) calm = { x, z };
  check(foes.length > 0 && far(calm.x, calm.z) > 60, `a quiet place and a foe exist in the starting zone (${foes.length} foes, nearest to the quiet place ${far(calm.x, calm.z).toFixed(0)} m)`);
  await V("teleport", calm.x, calm.z, p0.zone);
  phase("calm: world cue alone");
  const calmed = await cueIs("world");
  // a slow runner can still be fading out a fight from the spawn point: wait for one piece, not a fixed 3 s
  const alone = () => until(() => window.__veyr.music().decks.filter((d) => !d.paused).length === 1, null, 60000);
  await alone();
  await page.waitForTimeout(3000);
  const m0 = await music();
  check(calmed && sounding(m0).length === 1, `away from any foe the world cue has the scene (${desc(m0)})`);
  const world = sounding(m0)[0];
  const battleTracks = CUES.find((cue) => cue.id === "combat").playlist;
  const battleStarts = (m) => battleTracks.reduce((sum, id) => sum + (m.starts[id] ?? 0), 0);
  const war0 = battleStarts(m0);

  // stand beside the nearest thing that fights
  phase("fight: cleared battle playlist");
  const foe = (await V("mobs")).filter((m) => !CALM.has(m.k)).sort((a, b) => Math.hypot(a.x - p0.x, a.z - p0.z) - Math.hypot(b.x - p0.x, b.z - p0.z))[0];
  await V("teleport", foe.x, foe.z - 2, p0.zone);
  let fought = await cueIs("combat", 60000);
  // the foe may have wandered off between the reading and the teleport on a slow runner: go to where it is now
  for (let i = 0; i < 4 && !fought; i++) {
    const now = (await V("mobs")).filter((m) => !CALM.has(m.k)).sort((a, b) => Math.hypot(a.x - foe.x, a.z - foe.z) - Math.hypot(b.x - foe.x, b.z - foe.z))[0];
    await V("teleport", now.x, now.z - 2, p0.zone);
    fought = await cueIs("combat", 60000);
  }
  const m1 = await music();
  check(fought && battleTracks.includes(m1.track), `a fight brings in a cleared battle track (${desc(m1)})`);
  await alone();
  const m2 = await music();
  const on2 = sounding(m2);
  check(battleStarts(m2) === war0 + 1 && on2.length === 1 && on2[0].id === m1.track, `it is the only piece sounding and was started once (${desc(m2)})`);
  await shot("combat");

  phase("leave: world piece carries on");
  // leave: the fight ends, the hold passes, the world piece carries on
  await V("teleport", calm.x, calm.z, p0.zone);
  const back = await cueIs("world");
  await alone();
  await page.waitForTimeout(3000);
  const m3 = await music();
  const on3 = sounding(m3);
  check(back && on3.length === 1 && on3[0].id === world?.id && on3[0].time > world?.time, `after the fight the world piece carries on from where it was (was ${world?.id} @ ${world?.time.toFixed(1)}s; ${desc(m3)})`);
  check(battleStarts(m3) === war0 + 1, "the battle piece was not started again");

  phase("grave king");
  // the Grave King: his piece from his introduction
  await V("loadZone", "citadel");
  await page.waitForTimeout(400);
  await V("teleport", OX.citadel, 103, "citadel");
  await V("face", 0);
  const intro = await until(() => { const b = window.__veyr.bossState("grave_king"); return !!b && b.st !== "idle"; });
  const king = await cueIs("grave_king");
  const m4 = await music();
  check(intro && king && m4.track === "boss_grave_king", `the Grave King's piece begins with his entrance (boss ${JSON.stringify((await V("bossState", "grave_king"))?.st)}; ${desc(m4)})`);
  await page.waitForTimeout(8000);
  await alone();
  const m5 = await music();
  const on5 = sounding(m5);
  check(on5.length === 1 && on5[0].id === "boss_grave_king" && m5.starts.boss_grave_king === 1, `it is the only piece sounding and was started once (${desc(m5)})`);
  await shot("grave-king");

  phase("boe: recorded boss piece");
  // another boss: the recorded boss piece (AUDIO-02), not his synthesised theme; the Grave King's piece stays his alone
  await V("loadZone", "kennel");
  await page.waitForTimeout(400);
  await V("teleport", OX.kennel, 107, "kennel");
  await V("face", 0);
  await until(() => { const b = window.__veyr.bossState("boe"); return !!b && b.st !== "idle" && b.st !== "intro"; });
  const boss = await cueIs("boss", 60000);
  await alone();
  const m6 = await music();
  check(boss && m6.track === "boss_start" && sounding(m6).length === 1 && (await V("theme")) !== "boe", `Boe gets the recorded boss loop, not his synthesised theme (theme ${await V("theme")}; ${desc(m6)})`);
  check(m6.starts.boss_grave_king === 1, "the Grave King's piece was not started for another boss");
  phase("defeat stinger");
  await V("god", false);
  const blow = await V("takeBlow", 99999, "test");
  const defeated = await cueIs("defeat", 60000);
  const m7 = await music();
  check(blow.dead && defeated && m7.track === "defeat_death", `defeat interrupts the boss cue (${desc(m7)})`);
  await shot("defeat");
  phase("done");
} catch (e) { fails.push("harness: " + e.message); console.log(`FAIL harness in phase "${phaseName}": ` + e.message); }
for (const stem of ["exploration-day", "combat-start", "boss-grave-king", "boss-start"]) {
  check([...requested].some((path) => path === `/audio/music/q04-${stem}.opus` || path === `/audio/music/q04-${stem}.m4a`), `production requested cleared q04-${stem}`);
}
check(![...requested].some((path) => /^\/audio\/music\/(veyrmarch-chronicle|the-forgotten-kingdom|war-of-the-veyrmarch|the-grave-kings-awakening)\./.test(path)), "no retired music requests");
const errs = h.errors.filter((e) => !/net::ERR_FAILED|Failed to load resource/.test(e));
check(errs.length === 0, `no page errors${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);
await h.browser.close();
console.log(`music-fight.mjs finished in ${secs(t0)}s`);
process.exit(fails.length ? 1 : 0);
