// AUD: the recorded soundtrack in a real page. Music waits for a gesture, one piece sounds at a time,
// it is not restarted by a zone change, the bag, death and waking, or the way back to the title,
// and the sound settings survive a reload.
//   node scripts/music.mjs [--url http://127.0.0.1:4173/] [--out dir]
// HEADLESS: this proves state and flow in software-rendered Chromium. Nobody hears anything here.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:4173/");
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, page } = h;
// a wait that names no limit of its own gets 80 s, not the harness's ten minutes: a stall that long outlasts the piece being checked
page.setDefaultTimeout(80000);
const fails = [];
// Progress: this script and music-fight.mjs share one CI step budget, so say how long each takes and what
// it was last doing. A heartbeat every 30 s and a kill signal both name the last check that passed.
const t0 = Date.now();
let lastCheck = "start", lastAt = t0;
const secs = (since) => ((Date.now() - since) / 1000).toFixed(0);
const check = (ok, what) => { lastCheck = what; lastAt = Date.now(); console.log(`${ok ? "ok  " : "FAIL"} ${what} (+${secs(t0)}s)`); if (!ok) fails.push(what); };
const beat = setInterval(() => console.log(`... music.mjs: ${secs(lastAt)}s since last check "${lastCheck}" (${secs(t0)}s total)`), 30000);
beat.unref();
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.log(`FAIL killed by ${sig}: ${secs(lastAt)}s after last check "${lastCheck}", ${secs(t0)}s total`); process.exit(1); });
const shot = (name) => (out ? page.screenshot({ path: join(out, `music-${name}.png`) }) : null);
const music = () => V("music");
const sounding = (m) => (m?.decks ?? []).filter((d) => !d.paused);
const total = (m) => Object.values(m?.starts ?? {}).reduce((a, b) => a + b, 0);
const mode = () => V("state").then((s) => s.mode);
const until = (fn, arg, timeout = 180000) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(() => true, () => false);
/** one sounding piece, the same one as before, further along, and never started again */
let last = null;
let starts = 1;
const steady = async (what) => {
  await page.waitForTimeout(2500);
  const m = await music();
  const on = sounding(m);
  const t = on[0]?.time ?? -1;
  const ok = on.length === 1 && total(m) === starts && (!last || (on[0].id === last.id && t > last.t));
  check(ok, `${what}: one piece sounding, not restarted (${on.map((d) => `${d.id} @ ${d.time.toFixed(1)}s`).join(", ") || "none"}; starts ${JSON.stringify(m?.starts)})`);
  if (on[0]) last = { id: on[0].id, t };
  return m;
};
try {
  // the harness mutes sound by default; this run wants it on
  await page.goto(url);
  await page.evaluate(() => localStorage.setItem("veyrmarch.muted", "0"));
  await page.reload();
  await page.waitForSelector(".vm-title");
  await until(() => window.__veyr?.state?.().mode === "title");
  await page.waitForTimeout(5000);
  const requested = [];
  // recorded effects and ambience load after the first gesture by design (src/audio/samples.ts); these checks are about the music pieces
  page.on("request", (r) => /\/audio\/music\//.test(r.url()) && requested.push(new URL(r.url()).pathname));
  const m0 = await music();
  check(!m0 || (sounding(m0).length === 0 && total(m0) === 0), `nothing plays before a gesture (${JSON.stringify(m0)})`);
  check(await page.evaluate(() => document.querySelectorAll("audio").length === 0 && !performance.getEntriesByType("resource").some((e) => /\/audio\//.test(e.name))), "no audio file is fetched before a gesture");

  // a real click on the page (not on a button): the first gesture
  await page.mouse.click(8, 8);
  const started = await until(() => { const m = window.__veyr.music(); return !!m && m.decks.some((d) => !d.paused && d.time > 0.5); });
  const m1 = await music();
  check(started && m1.cue === "menu" && m1.track === "veyrmarch_chronicle", `the menu music starts after the gesture (cue ${m1?.cue}, track ${m1?.track})`);
  check(requested.length > 0 && requested.every((p) => p.includes("veyrmarch-chronicle")), `only the piece that plays is fetched (${[...new Set(requested)].join(", ")})`);
  await steady("title");
  await shot("title");

  // into the world without a reload
  await h.click("^Single Player");
  const inPlay = () => mode().then((x) => x === "play");
  for (let i = 0; i < 300 && !(await inPlay()); i++) {
    if (await page.$(".vm-creator:not(.vm-select)")) { await page.fill(".vm-creator:not(.vm-select) input", "Music", { timeout: 5000 }).catch(() => {}); await h.click("^(Create|Wake in Hearthfen)$"); }
    else (await h.click("^(Continue|Play)$")) || (await h.click("^(New Character|New World|Create)"));
    await page.waitForTimeout(1500);
  }
  check(await inPlay(), "reaches the world");
  await h.settle(4);
  // a new character wakes to a fight, which has its own music (scripts/music-fight.mjs); the rest of this run is away from any foe
  await V("god", true);
  {
    const CALM = new Set(["deer", "horse", "mouse", "rabbit"]);
    const p0 = await V("state");
    const foes = (await V("mobs")).filter((m) => !CALM.has(m.k));
    const far = (x, z) => Math.min(...foes.map((m) => Math.hypot(m.x - x, m.z - z)));
    let calm = null;
    for (let x = p0.x - 120; x <= p0.x + 120; x += 12) for (let z = p0.z - 120; z <= p0.z + 120; z += 12) if (!calm || far(x, z) > far(calm.x, calm.z)) calm = { x, z };
    await V("teleport", calm.x, calm.z, p0.zone);
  }
  await until(() => { const m = window.__veyr.music(); return m.cue === "world" && m.decks.filter((d) => !d.paused).length === 1; }, null, 60000);
  // the menu piece is taken up again after the fight: from here on nothing may start
  starts = total(await music());
  last = null;
  const mw = await steady("title to world");
  check(mw.cue === "world", `the world cue has the scene (${mw.cue})`);

  await h.view("kingdom", 0, 20);
  check((await V("state")).zone === "kingdom", "moved to another zone");
  await steady("zone change");

  await V("press", "bag");
  await h.settle(4);
  check((await mode()) === "bag", "bag is open");
  await steady("bag open");
  await V("press", "close");
  await h.settle(4);
  await steady("bag closed");

  await V("press", "pause");
  await h.settle(2);
  check((await mode()) === "pause", "pause menu is open");
  await steady("pause menu");
  await V("press", "resume");
  await h.settle(2);

  await V("god", false);
  const blow = await V("takeBlow", 99999, "test");
  await until(() => window.__veyr.state().mode === "dead");
  check(blow.dead && (await mode()) === "dead", "the player dies");
  await steady("death");
  await V("press", "wake");
  await until(() => window.__veyr.state().mode === "play");
  check((await mode()) === "play", "the player wakes");
  await steady("respawn");
  await shot("world");

  // a dungeon has no recorded music: the piece is paused where it is, the synthesised theme plays, and coming out picks it up again
  await h.view("castle", 0, 10);
  const parked = await until(() => { const m = window.__veyr.music(); return m.track === null && m.decks.every((d) => d.paused); });
  const md = await music();
  check(parked && (await V("theme")) !== "none", `indoors the recorded piece is paused and the synthesised theme plays (${await V("theme")}; ${md.decks.map((d) => `${d.id} paused @ ${d.time.toFixed(1)}s`).join(", ")})`);
  await h.view("over", 0, 20);
  await until(() => window.__veyr.music().decks.some((d) => !d.paused));
  starts += 1; // taken up again, once
  const mo = await steady("out of the dungeon");
  check(sounding(mo)[0]?.time >= (md.decks[0]?.time ?? Infinity) - 0.5, "it resumes from where it was paused, not from the start");

  await V("press", "pause");
  await h.settle(2);
  await V("press", "title");
  await until(() => window.__veyr.state().mode === "title");
  // the cue changes after the 1.5 s settle, counted in frames that software rendering makes slow
  await until(() => window.__veyr.music().cue === "menu", null, 60000);
  const mt = await steady("return to title");
  check(mt.cue === "menu", `the menu cue has the scene again (${mt.cue})`);

  // a returning hero: one press on the list, and the piece the menu is playing carries on in the world
  await h.click("^Single Player");
  await page.waitForSelector(".vm-select-plate .vm-mbtn");
  check(await h.click("^Continue in "), "a returning hero is offered the way back");
  check(await until(() => window.__veyr.state().mode === "play", null, 240000), "and one press puts them in the world");
  await until(() => window.__veyr.music().cue === "world", null, 60000);
  const mb = await steady("back in the world");
  check(mb.cue === "world", `the world cue has the scene again (${mb.cue})`);
  await shot("returned");

  const files = [...new Set(requested)];
  check(files.length <= 2 && files.every((f) => /veyrmarch-chronicle|war-of-the-veyrmarch/.test(f)), `only the menu and world piece and the opening fight's piece are fetched in the whole run (${files.join(", ")})`);

  // preferences: set through the settings panel, reload, read back
  await page.reload();
  await page.waitForSelector(".vm-title");
  await until(() => window.__veyr?.state?.().mode === "title");
  await page.mouse.click(8, 8);
  check(await until(() => !!window.__veyr.music()?.decks.some((d) => !d.paused && d.time > 0.5)), "after a reload the menu music starts again with a gesture");
  await h.click("^Settings$");
  await page.waitForSelector(".vm-vol input");
  await page.evaluate(() => {
    const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); };
    // by name, not by position: the panel also has Master and Ambience sliders (AUDIO-02)
    const [mus, sfx] = ["music", "sfx"].map((k) => document.querySelector(`.vm-vol input[data-vol=${k}]`));
    set(mus, 35); set(sfx, 60);
    document.querySelector('[aria-label="Music"] button:last-child').click();
  });
  await until(() => { const m = window.__veyr.music(); return m.track === null && m.decks.every((d) => d.paused); }, null, 60000);
  const quiet = await music();
  check(sounding(quiet).length === 0 && quiet.track === null, `music off parks the piece (${quiet.track})`);
  const read = () => page.evaluate(() => ({
    keys: ["veyrmarch.muted", "veyrmarch.muted.music", "veyrmarch.vol.music", "veyrmarch.vol.sfx"].map((k) => localStorage.getItem(k)),
    ui: ["music", "sfx"].map((k) => document.querySelector(`.vm-vol input[data-vol=${k}]`)?.value).concat(document.querySelector('[aria-label="Music"] button:last-child')?.getAttribute("aria-pressed")),
  }));
  const before = await read();
  await page.reload();
  await page.waitForSelector(".vm-title");
  await until(() => window.__veyr?.state?.().mode === "title");
  await h.click("^Settings$");
  await page.waitForSelector(".vm-vol input");
  const after = await read();
  // the two sliders the old panel did not have are left alone: nothing stored, both at their defaults, ambience following effects
  const rest = await page.evaluate(() => ({
    keys: ["veyrmarch.vol.master", "veyrmarch.vol.ambience"].map((k) => localStorage.getItem(k)),
    ui: ["master", "ambience"].map((k) => document.querySelector(`.vm-vol input[data-vol=${k}]`)?.value),
  }));
  check(JSON.stringify(rest) === JSON.stringify({ keys: [null, null], ui: ["100", "60"] }), `master and ambience are untouched (${rest.keys.join(", ")}; ${rest.ui.join(", ")})`);
  check(JSON.stringify(after.keys) === JSON.stringify(["0", "1", "0.35", "0.6"]), `settings are stored under the existing keys (${after.keys.join(", ")})`);
  check(JSON.stringify(after) === JSON.stringify(before) && JSON.stringify(after.ui) === JSON.stringify(["35", "60", "true"]), `the settings panel shows them after a reload (${after.ui.join(", ")})`);
  await page.mouse.click(8, 8);
  await page.waitForTimeout(4000);
  const mm = await music();
  check(sounding(mm).length === 0 && total(mm) === 0, "with music off, a gesture after the reload starts nothing");
  await shot("settings");
} catch (e) { fails.push("harness: " + e.message); console.log("FAIL harness: " + e.message); }
const errs = h.errors.filter((e) => !/net::ERR_FAILED|Failed to load resource/.test(e));
check(errs.length === 0, `no page errors${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);
await h.browser.close();
console.log(`music.mjs finished in ${secs(t0)}s`);
process.exit(fails.length ? 1 : 0);
