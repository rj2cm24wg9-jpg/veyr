// Shared Playwright setup for the browser harnesses (bench, smoke, e2e).
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
export { arg };
export const OX = { over: 0, castle: 1200, kingdom: 3000, hunt: 5000, kennel: 7000, mire: 9000, keep: 11000, waste: 13000, citadel: 15000, mine: 17000, burger: 19000 };
// --disable-dev-shm-usage: this VM's /dev/shm is 800 MB and the renderer crashes on heavy WebGL
// pages when it fills; with the flag Chromium spills its shared buffers to the profile dir instead
// (run the bench with TMPDIR on disk, not the 512 MB /tmp tmpfs). Counts are unaffected.
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-dev-shm-usage"];

/** Clicks the first button whose text matches, through the DOM: Playwright's own click waits on frames that a software-rendered game cannot spare. */
export async function tap(page, name, { optional = false } = {}) {
  const src = name instanceof RegExp ? name.source : "^" + name + "$";
  const hit = () => page.evaluate((s) => { const r = new RegExp(s); const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent !== null && r.test((x.getAttribute("aria-label") || x.textContent).trim())); if (b) b.click(); return !!b; }, src);
  if (optional) return hit();
  for (let i = 0; i < 600; i++) { if (await hit()) return true; await page.waitForTimeout(500); }
  throw new Error("no button " + src);
}

/** Opens the game with a fresh browser profile. `gpu: true` leaves the GL backend to the browser (for machines with a GPU). */
export async function open({ url, width = 1280, height = 720, dpr = 1, quality = "low", gpu = false, storage = {}, query = "", seed, touch = false, serviceWorkers } = {}) {
  const pw = await import(process.env.PLAYWRIGHT || "playwright");
  const browser = await pw.chromium.launch({ args: gpu ? GL.slice(3) : GL });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, serviceWorkers });
  // fonts are self-hosted; a stray request to Google Fonts would hang a headless load, so it is refused and counted
  const blocked = [];
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => { blocked.push(r.request().url()); return r.abort(); });
  // a fixed seed replaces Math.random with mulberry32 so that renderer counts repeat between runs
  if (seed !== undefined) await ctx.addInitScript((s) => { let a = s >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, seed);
  await ctx.addInitScript(([q, extra]) => {
    try {
      const set = (k, v) => localStorage.getItem(k) === null && localStorage.setItem(k, v);
      set("veyrmarch.hint", "1"); set("veyrmarch.quality", q); set("veyrmarch.muted", "1"); set("veyrmarch.realm", "off");
      for (const [k, v] of Object.entries(extra)) set(k, v);
      set("veyrmarch.platform", "desktop"); // already answered; pass "ask" to see the first-visit screen
    } catch {}
  }, [quality, storage]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const V = (fn, ...a) => page.evaluate(([f, a]) => window.__veyr[f](...a), [fn, a]);
  const settle = async (n = 8) => { const f0 = (await V("state")).frameN; await page.waitForFunction((f) => window.__veyr.state().frameN > f, f0 + n); };
  const click = (re) => page.evaluate((s) => { const r = new RegExp(s); const b = [...document.querySelectorAll("button")].find((x) => r.test(x.textContent.trim())); if (b) b.click(); return !!b; }, re);
  const inPlay = () => page.evaluate(() => window.__veyr?.state?.().mode === "play").catch(() => false);
  /** Title → Single Player → (new character `name` | Continue) → world, until the game is in play.
   *  CHARSELECT-01: the selection screen also carries .vm-creator, so the creator is matched without .vm-select;
   *  on the selection screen the Play / New Character presses below apply. */
  const enter = async (name = "Harness") => {
    await page.goto(url + query);
    await page.waitForSelector(".vm-title");
    await click("^Single Player");
    for (let i = 0; i < 300 && !(await inPlay()); i++) {
      if (await page.$(".vm-creator:not(.vm-select)")) {
        // the creator may already be closing: do not wait the page's ten-minute default for its input
        // the list can show empty for a moment after a character is made, and "New Character" is pressed again: the
        // game then refuses the name it already has, so give the second one its own
        const taken = await page.evaluate(() => /already have a character/.test(document.querySelector(".vm-err")?.textContent ?? ""));
        await page.fill(".vm-creator:not(.vm-select) input", taken ? `${name} II` : name, { timeout: 5000 }).catch(() => {});
        await click("^(Create|Wake in Hearthfen)$");
      }
      else (await click("^(Continue|Play)$")) || (await click("^(New Character|New World|Create)"));
      await page.waitForTimeout(1500);
    }
    if (!(await inPlay())) throw new Error("never reached play");
    await settle(4);
  };
  /** Move to a zone-local spot the way the tour does. */
  const view = async (zone, x, z, yaw, hour, opts = {}) => {
    if (hour !== undefined) await V("setHour", hour);
    await V("loadZone", zone);
    await page.waitForTimeout(300);
    await V("teleport", OX[zone] + x, z, zone);
    if (yaw !== undefined) await V("face", yaw);
    await settle(opts.settleFrames ?? 10);
  };
  return { browser, ctx, page, V, settle, click, enter, view, errors, blocked };
}
