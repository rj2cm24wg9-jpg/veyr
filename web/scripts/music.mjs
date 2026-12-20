// AUD: the recorded soundtrack in a real page. Music waits for a gesture, one piece sounds at a time,
// it is not restarted by a zone change or the bag; death plays one stinger before waking,
// and the sound settings survive a reload.
//   node scripts/music.mjs [--url http://127.0.0.1:4173/] [--out dir]
// HEADLESS: this proves state and flow in software-rendered Chromium. Nobody hears anything here.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:4173/");
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, page } = h;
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
const titleMusic = () => until(() => {
  const m = window.__veyr.music();
  const on = m?.decks.filter((d) => !d.paused);
  return m?.unlocked && !m.synth && m.cue === "menu" && m.track === "main_menu" &&
    on.length === 1 && on[0].id === "main_menu" && on[0].time > 0;
}, null, 60000);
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
  const started = await titleMusic();
  const m1 = await music();
  check(started && !m1.synth && m1.track === "main_menu", `the cleared title recording starts after the gesture (cue ${m1?.cue}, track ${m1?.track})`);
  check(requested.length > 0 && requested.every((path) => /^\/audio\/music\/q04-main-menu\.(opus|m4a)$/.test(path)), `only the cleared title recording is fetched in the menu (${[...new Set(requested)].join(", ")})`);
  await shot("title");

  // into the world without a reload
  await tap(page, /^Single Player/);
  await tap(page, "New Character");
  await page.fill(".vm-creator:not(.vm-select) input", "Music");
  await tap(page, "Create");
  await page.waitForSelector(".vm-select");
  await tap(page, "Play");
  await tap(page, "New World");
  await tap(page, "Create");
  const inPlay = () => mode().then((x) => x === "play");
  await until(() => window.__veyr?.state().mode === "play");
  check(await inPlay(), "reaches the world");
  await h.settle(4);
  await V("setHour", 12);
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
  // the exploration piece starts after the opening fight
  starts = total(await music());
  last = null;
  const mw = await steady("title to world");
  check(mw.cue === "world" && mw.track === "exploration_day", `the world cue has the scene (${mw.cue}, ${mw.track})`);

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
  const defeated = await until(() => window.__veyr.music()?.decks.some((d) => d.id === "defeat_death" && !d.paused && d.time > 0.3));
  check(defeated, `death plays the recorded defeat stinger (${JSON.stringify(await music())})`);
  const deathEnded = await until(() => window.__veyr.music()?.cue === "defeat" && window.__veyr.music()?.track === null);
  check(deathEnded && (await music()).starts.defeat_death === 1, "the stinger ends without restarting on the death screen");
  await V("press", "wake");
  await until(() => window.__veyr.state().mode === "play");
  check((await mode()) === "play", "the player wakes");
  await until(() => window.__veyr.music()?.track === "exploration_day" && window.__veyr.music().decks.filter((d) => !d.paused).length === 1);
  starts += 2; // one stinger and one resume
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
  check(sounding(mo)[0]?.time >= (md.decks.find((d) => d.id === "exploration_day")?.time ?? Infinity) - 0.5, "it resumes from where it was paused, not from the start");

  await V("press", "pause");
  await h.settle(2);
  await page.locator('[aria-label="Music"] button').last().evaluate((button) => button.click());
  const muted = await until(() => { const m = window.__veyr.music(); return m.track === null && m.decks.every((d) => d.paused); });
  check(muted, "music off parks the currently playing exploration piece");
  await page.locator('[aria-label="Music"] button').first().evaluate((button) => button.click());
  await V("press", "title");
  await until(() => window.__veyr.state().mode === "title");
  // the cue changes after the 1.5 s settle, counted in frames that software rendering makes slow
  check(await titleMusic(), "returning to title parks exploration and restores the cleared title recording");
  const files = [...new Set(requested)];
  check(files.length <= 4 && files.every((f) => /^\/audio\/music\/q04-(main-menu|exploration-day|combat-start|defeat-death)\.(opus|m4a)$/.test(f)), `only selected tracks are fetched in the whole run (${files.join(", ")})`);

  // preferences: set through the settings panel, reload, read back
  await page.reload();
  await page.waitForSelector(".vm-title");
  await until(() => window.__veyr?.state?.().mode === "title");
  await page.mouse.click(8, 8);
  check(await titleMusic(), "after reload the cleared title recording starts again with a gesture");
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
  check(sounding(quiet).length === 0 && quiet.track === null, `music remains off in Settings (${quiet.track})`);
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
