// Xbox Edge fallback smoke: what scripts/xbox.mjs does not cover. Launch under Edge-on-Xbox's user agent, the browser
// things a console may refuse (full screen, a file picker, a microphone), mining by controller, a save surviving a
// page reload, and signing in to a shared realm (the device key). SIMULATED controller, Chromium, software renderer:
// it says nothing about a real console. The console's own checks are in Docs/testing/xbox-edge-smoke.md.
//
//   VITE_MP_TEST=1 npx vite build --outDir scripts/mp/.build/test --emptyOutDir     (mining needs the test hooks)
//   npx vite preview --outDir scripts/mp/.build/test --host 127.0.0.1 --port 4175 --strictPort
//   npm run realm                                                                  (local realm, for --part online)
//   node scripts/xbox-edge.mjs --url http://127.0.0.1:4175/ [--part launch|sound|picker|leave|reconnect|safe|startup|slowMenu|recover|savefail|offline|killed|mine|online] [--out xbox-edge-out]
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4175/"), out = arg("out", "xbox-edge-out"), only = arg("part", "");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox One) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("local builds only: this makes characters and worlds");
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };
const known = (name, still, note) => console.log(`${still ? "KNOWN" : "info no longer true:"} ${name}  ${JSON.stringify(note)}`);
const info = (name, note) => console.log(`info ${name}  ${typeof note === "string" ? note : JSON.stringify(note)}`);

const B = { A: 0, B: 1, X: 2, RT: 7, Menu: 9, Up: 12, Down: 13, Right: 15 };

/** A simulated controller, a count of anything asking for a microphone, and drawing off unless a picture is wanted. */
const standIns = () => {
  const pad = { index: 0, id: "Simulated Xbox controller", connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad;
  window.__padOn = false;
  navigator.getGamepads = () => (window.__padOn ? (pad.index ? [null, pad] : [pad]) : [null]);
  window.__mic = 0;
  const md = navigator.mediaDevices;
  if (md) md.getUserMedia = () => (window.__mic++, Promise.reject(new DOMException("no microphone", "NotAllowedError")));
  // a software renderer draws about one frame a second: draw only for pictures, so everything else runs at speed
  window.__draw = false;
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) {
    const real = WebGL2RenderingContext.prototype[f];
    // counted whether or not it is drawn: what the game asks the graphics chip for does not depend on this machine
    const at = f === "drawArrays" || f === "drawArraysInstanced" ? 2 : f === "drawRangeElements" ? 3 : 1, many = f.endsWith("Instanced");
    WebGL2RenderingContext.prototype[f] = function (...a) {
      const n = (window.__gl ??= { draws: 0, tris: 0 });
      n.draws++;
      if (a[0] === 4) n.tris += (a[at] / 3) * (many ? a[a.length - 1] : 1);
      // a graphics chip that is too slow: the first draw of a frame holds the thread
      if (window.__drawCost && window.__costed !== document.timeline.currentTime) {
        window.__costed = document.timeline.currentTime;
        for (const until = performance.now() + window.__drawCost; performance.now() < until; );
      }
      if (window.__draw) return real.apply(this, a);
    };
  }
};

/** A console: Xbox's user agent, a controller that can be pressed, and a count of anything asking for a microphone. */
async function console_(storage, { width = 1920, height = 1080, quality = "low", serviceWorkers, at = url } = {}) {
  const h = await open({ url: at, width, height, quality, storage, serviceWorkers });
  const { page, ctx } = h;
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.setUserAgentOverride", { userAgent: UA });
  await page.addInitScript(standIns);
  const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  const set = (b, on) => page.evaluate(([i, on]) => { window.__padOn = true; window.__pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; }, [B[b], on]);
  const press = async (b) => { await set(b, true); await frames(3); await set(b, false); await frames(3); };
  const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await page.waitForTimeout(150); } return false; };
  const shot = async (n) => { await page.evaluate(() => { window.__draw = true; }); await frames(2); await page.screenshot({ path: `${out}/${n}.png` }); await page.evaluate(() => { window.__draw = false; }); };
  const done = async (expected = /favicon|net::ERR/) => {
    check("nothing asked for a microphone", (await page.evaluate(() => window.__mic).catch(() => 0)) === 0);
    const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e) && !expected.test(e));
    check("no page errors", errors.length === 0, errors.slice(0, 3));
    await h.browser.close();
  };
  return { ...h, frames, set, press, until, shot, done };
}

async function launch() {
  const c = await console_({ "veyrmarch.platform": "ask", "veyrmarch.hint": "" });
  const { page } = c;
  await page.goto(url);
  await page.waitForSelector(".vm-platform");
  check("the game launches under Xbox Edge's user agent", true);
  check("Xbox is suggested before any button is pressed", await page.evaluate(() => /Xbox/.test(document.querySelector(".vm-plat-card.is-best")?.textContent ?? "")));
  info("what this Chromium offers (read the same on the console)", await page.evaluate(() => ({ gamepad: !!navigator.getGamepads, webgl2: !!document.createElement("canvas").getContext("webgl2"), worker: !!window.Worker, indexedDB: !!window.indexedDB, serviceWorker: "serviceWorker" in navigator, fullscreen: !!document.fullscreenEnabled, secure: window.isSecureContext })));
  await c.shot("01-launch");

  // full screen refused: the player is told, and can carry on
  await page.evaluate(() => localStorage.setItem("veyrmarch.platform", "xbox"));
  await page.reload();
  await page.waitForSelector(".vm-title");
  await page.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new TypeError("refused")); });
  await c.click("^Settings");
  await page.waitForSelector(".vm-settings");
  const offered = await c.click("^Full screen$");
  check("a refused full screen says so, and how to get it", offered && await c.until(() => page.evaluate(() => /did not allow.*hold Menu/.test(document.querySelector(".vm-settings")?.textContent ?? "")), 5000));
  await c.done();
}

/** A browser that does not count a controller press as a gesture: audio stays suspended until a real click or key. */
async function sound() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, until } = c;
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.muted", "0");
    window.__gesture = false;
    window.__asked = 0;
    for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, (ev) => { if (ev.isTrusted) window.__gesture = true; }, true);
    const real = window.AudioContext;
    window.AudioContext = class extends real {
      get state() { return window.__gesture ? super.state : "suspended"; }
      resume() { window.__asked++; return window.__gesture ? super.resume() : Promise.resolve(); }
    };
  });
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  const notice = () => page.evaluate(() => document.querySelector(".vm-pad-sound")?.textContent ?? "");
  await c.frames(10);
  check("no sound notice before the controller is touched", (await notice()) === "");
  await c.press("Down");
  check("a controller press alone asks the browser for sound", await until(() => page.evaluate(() => window.__asked > 0), 5000));
  check("sound held back is said, with the way out", await until(async () => /Hold Menu/.test(await notice()), 8000), await notice());
  await c.shot("04-sound-off");
  await c.enter("Sleeper");
  await c.press("B");
  check("it is still said in play", await until(async () => /Hold Menu/.test(await notice()), 8000));
  await c.frames(10);
  await c.shot("04b-sound-off-play");
  await page.mouse.click(5, 5);
  check("one click frees it and the notice goes", await until(async () => (await notice()) === "", 8000));
  await c.done();
}

/** "Load from file" from the controller, where a controller press cannot open a file picker. */
async function picker() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, until } = c;
  let choosers = 0;
  page.on("filechooser", () => choosers++);
  // the harness's own scripting counts as a gesture in Chromium, so stand in for a browser that does not count the controller
  await page.addInitScript(() => {
    let clicked = 0;
    window.addEventListener("pointerdown", (e) => { if (e.isTrusted) clicked = performance.now(); }, true);
    const real = HTMLInputElement.prototype.showPicker;
    HTMLInputElement.prototype.showPicker = function () {
      if (performance.now() - clicked > 1000) throw new DOMException("needs a user gesture", "NotAllowedError");
      return real.call(this);
    };
  });
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  const lit = () => page.evaluate(() => document.querySelector("[data-pad-focus]")?.textContent?.trim() ?? "");
  const reach = async (re) => { for (let i = 0; i < 14 && !re.test(await lit()); i++) { const was = await lit(); await c.press("Down"); if ((await lit()) === was) await c.press("Right"); } return re.test(await lit()); };
  check("the controller reaches Single Player", await reach(/^Single Player/));
  await c.press("A");
  await page.waitForSelector(".vm-savefile", { timeout: 60000 });
  await c.frames(6);
  check("the controller reaches Load from file", await reach(/^Load from file$/), await lit());
  await c.press("A");
  const said = () => page.evaluate(() => document.querySelector(".vm-err")?.textContent ?? "");
  check("a refused picker is said, with the way out", await until(async () => /Hold Menu/.test(await said()), 5000), { said: await said(), choosers });
  check("no picker opened from the controller", choosers === 0);
  await c.shot("05-load-refused");
  const at = await page.evaluate(() => { const r = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Load from file").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.click(...at);
  check("with the pointer the picker opens and the message goes", await until(async () => choosers === 1 && (await said()) === "", 8000), { choosers, said: await said() });
  await c.done();
}

/** The page losing focus writes what would otherwise wait up to a minute (where the player stands). */
async function leave() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, V, frames, until } = c;
  await page.addInitScript(() => {
    window.__writes = [];
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) { if (this.name === "s") window.__writes.push(Date.now()); return put.apply(this, a); };
  });
  await c.enter("Sleeper");
  await V("god", true);
  // the realm first records a character only where one can wake, so start at the bedroll
  await V("teleport", -7.4, -9, "over");
  await frames(6);
  await V("beat");
  const writes = () => page.evaluate(() => window.__writes.length);
  // right after a save the next routine one is about a minute away, so whatever is written now is the blur's doing
  const seen = await writes();
  check("a save has just been written", await until(async () => (await writes()) > seen, 100000));
  const from = await V("state");
  await page.evaluate(() => { window.__padOn = true; window.__pad.axes = [0, -1, 0, 0]; });
  await until(async () => { const s = await V("state"); return Math.hypot(s.x - from.x, s.z - from.z) > 2; }, 15000);
  await page.evaluate(() => (window.__pad.axes = [0, 0, 0, 0]));
  await frames(6);
  const to = await V("state");
  await V("beat");
  await page.waitForTimeout(1500);
  const before = await writes();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  check("losing focus writes the save at once", await until(async () => (await writes()) > before, 15000), { before, after: await writes() });
  await page.waitForTimeout(2000);
  await page.reload();
  await c.enter("Sleeper");
  const s = await V("state");
  check("and where the player walked to is kept", Math.hypot(s.x - to.x, s.z - to.z) < 0.5 && Math.hypot(to.x - from.x, to.z - from.z) > 1.5, { from: [from.x, from.z], to: [to.x, to.z], back: [s.x, s.z] });
  await c.done();
}

/** The controller goes and comes back, wherever the player is. The one-pad case in play is also in xbox.mjs --part play. */
async function reconnect() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, V, frames, until } = c;
  const banner = () => page.evaluate(() => document.querySelector(".vm-pad-lost")?.textContent ?? "");
  const lit = () => page.evaluate(() => document.querySelector("[data-pad-focus]")?.textContent?.trim() ?? "");
  const off = async () => { await page.evaluate(() => { window.__padOn = false; }); await frames(6); };
  const on = async (index = 0) => { await page.evaluate((i) => { window.__pad.index = i; window.__padOn = true; }, index); await frames(4); };
  const mode = async () => (await V("state")).mode;

  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await c.press("Down");
  await off();
  check("title: a lost controller is said", /Controller disconnected/.test(await banner()), await banner());
  await on();
  await c.press("Down");
  check("title: a press brings it back and clears the message", (await banner()) === "" && (await lit()) !== "", await lit());

  await c.enter("Sleeper");
  await V("god", true);
  await c.press("Menu"); // any press, so the game knows a controller is in hand
  await until(async () => (await mode()) !== "play", 5000);
  await c.press("B");
  await until(async () => (await mode()) === "play", 5000);

  await page.evaluate(() => { window.__pad.axes = [0, -1, 0, 0]; });
  await c.set("RT", true);
  await frames(6);
  await off();
  check("play, stick and RT held: pauses and says so", (await mode()) === "pause" && /Controller disconnected/.test(await banner()), await mode());
  await c.shot("06-lost-in-play");
  await page.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; });
  await c.set("RT", false);
  await off(); // set() switches the pad on again: keep it off
  await on(1);
  check("back in another slot: still paused until a press", (await mode()) === "pause");
  await c.press("B");
  check("B carries on", await until(async () => (await mode()) === "play" && (await banner()) === "", 5000), await mode());
  const a = await V("state");
  await page.waitForTimeout(2000);
  const b = await V("state");
  check("nothing is left held: the player stands still", Math.hypot(b.x - a.x, b.z - a.z) < 0.3, { a: [a.x, a.z], b: [b.x, b.z] });

  await off();
  await on();
  await c.press("A");
  check("A on the pause screen carries on too", await until(async () => (await mode()) === "play", 5000), { mode: await mode(), lit: await lit() });

  await c.press("Menu");
  await until(async () => (await mode()) === "pause", 5000);
  await c.press("Down");
  const was = await lit();
  await off();
  await on();
  check("menu: still open, highlight kept", (await mode()) === "pause" && (await lit()) === was, { was, now: await lit() });
  await c.done();
}

/** Every label and button on screen, checked against the strip the player keeps clear for the television. */
async function safe() {
  const cases = [["default 1080p", 100, 3, 1920, 1080], ["largest, widest margin 1080p", 135, 8, 1920, 1080], ["largest, widest margin 720p", 135, 8, 1280, 720]];
  for (const [name, size, margin, width, height] of cases) {
    const c = await console_({ "veyrmarch.platform": "xbox", "veyrmarch.tv": JSON.stringify({ size, margin }) }, { width, height });
    const { page, V, frames, until } = c;
    const outside = (m = margin) => page.evaluate((m) => {
      const x = (innerWidth * m) / 100 - 2, y = (innerHeight * m) / 100 - 2, out = [];
      let seen = 0;
      for (const e of document.querySelectorAll(".vm-root *")) {
        if (e.closest(".vm-overlay, .vm-touch, .vm-fade")) continue;
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own && !e.matches("button, input")) continue;
        if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        let { left, top, right, bottom } = e.getBoundingClientRect();
        // what a scrolling or clipping box hides is not on screen
        for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).overflow === "visible") continue;
          const r = p.getBoundingClientRect();
          left = Math.max(left, r.left); top = Math.max(top, r.top); right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom);
        }
        if (right - left < 2 || bottom - top < 2) continue;
        seen++;
        const over = Math.round(Math.max(x - left, y - top, right - (innerWidth - x), bottom - (innerHeight - y)));
        if (over > 0) out.push(`${String(e.className).split(" ")[0] || e.tagName} "${e.textContent.trim().slice(0, 24)}" ${over}px`);
      }
      return { seen, bad: [...new Set(out)].slice(0, 8) };
    }, m);
    const look = async (where, file, want) => {
      await frames(8);
      const mode = await V("state").then((s) => s.mode, () => "title");
      const { seen, bad } = await outside();
      check(`${name}: ${where} is inside the margin`, seen >= 2 && bad.length === 0 && (!want || mode === want), { mode, seen, ...(bad.length ? { bad } : {}) });
      if (file) await c.shot(file);
    };
    const slug = `${width}-${size}-${margin}`;
    await page.goto(url);
    await page.waitForSelector(".vm-title");
    await c.press("Down");
    await look("title", `07-title-${slug}`);
    // the control: a strip far wider than the one set must be reported as crossed, or the check sees nothing
    check(`${name}: the check does report what crosses a strip`, (await outside(margin + 15)).bad.length > 0);
    await c.enter("Sleeper");
    await V("god", true);
    await c.press("B");
    await look("play HUD", `08-hud-${slug}`, "play");
    const shared = await page.evaluate(() => {
      const [a, b] = [".vm-compass", ".vm-vitals"].map((q) => document.querySelector(q)?.getBoundingClientRect());
      return a && b ? [Math.round(Math.min(a.right, b.right) - Math.max(a.left, b.left)), Math.round(Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))] : null;
    });
    const crosses = !!shared && shared[0] > 0 && shared[1] > 0;
    if (size === 135 && margin === 8) known(`${name}: the compass runs over the character panel (TV HUD lane)`, crosses, { overlapPx: shared });
    else check(`${name}: the compass is clear of the character panel`, !!shared && !crosses, { overlapPx: shared });
    await c.press("Menu");
    await until(async () => (await V("state")).mode === "pause", 8000);
    await look("pause and settings", `09-pause-${slug}`, "pause");
    await c.press("B");
    await c.press("Up"); // the bag
    await until(async () => (await V("state")).mode === "bag", 8000);
    await look("bag", `10-bag-${slug}`, "bag");
    await c.press("B");
    await until(async () => (await V("state")).mode === "play", 8000);
    await page.evaluate(() => { window.__padOn = false; });
    await frames(8);
    await look("disconnected message", `11-lost-${slug}`, "pause");
    await c.done();
  }
}

/**
 * What the game asks of a console on the title and in a world, at each console's starting settings. Sizes, draw calls
 * and triangles are the same on any machine; the times are this software renderer's and say nothing about a console.
 */
async function startup() {
  const rows = [];
  // the installed package sets these itself on first launch; a browser gets them from the "Which Xbox is this?" answer
  for (const [name, which, quality, cap] of [["Series X start", "seriesx", "high", 0], ["Series S start", "seriess", "medium", 0], ["Xbox One start (safe)", "one", "low", 30]]) {
    const c = await console_({ "veyrmarch.platform": "xbox", "veyrmarch.tv": JSON.stringify({ console: which, margin: 5, cap }) }, { quality });
    const { page, V, frames, until } = c;
    await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
    const bytes = () => page.evaluate(() => Math.round([...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")].reduce((n, e) => n + e.encodedBodySize, 0) / 1e5) / 10);
    const perFrame = async (n = 20) => {
      await page.evaluate(() => (window.__gl = { draws: 0, tris: 0 }));
      await frames(n);
      return page.evaluate((n) => ({ draws: Math.round((window.__gl?.draws ?? 0) / n), tris: Math.round((window.__gl?.tris ?? 0) / n), pixels: Math.max(0, ...[...document.querySelectorAll("canvas.vm-canvas, .vm-canvas canvas")].map((e) => e.width * e.height)) }), n);
    };
    let t = Date.now();
    await page.goto(url);
    await page.waitForSelector(".vm-title");
    const titleMs = Date.now() - t;
    await page.waitForTimeout(3000);
    const title = { ms: titleMs, MB: await bytes(), ...(await perFrame()) };
    await page.evaluate(() => (window.__padOn = true));
    await c.press("Down");
    const moved = await page.evaluate(async () => {
      const lit = () => document.querySelector("[data-pad-focus]")?.textContent ?? "", was = lit();
      window.__pad.buttons[13] = { pressed: true, touched: true, value: 1 };
      let n = 0;
      while (n < 30 && lit() === was) { await new Promise(requestAnimationFrame); n++; }
      window.__pad.buttons[13] = { pressed: false, touched: false, value: 0 };
      return lit() === was ? -1 : n;
    });
    check(`${name}: a press on the title moves the highlight within 3 frames`, moved >= 0 && moved <= 3, { frames: moved });
    t = Date.now();
    await c.enter("Sleeper");
    const world = { ms: Date.now() - t, MB: await bytes() };
    check(`${name}: a world is entered`, await until(async () => (await V("state")).mode === "play", 5000));
    Object.assign(world, await perFrame());
    info(`${name}: title`, title);
    info(`${name}: in the world`, world);
    rows.push({ title, world });
    await c.done();
  }
  const [x, , safe] = rows;
  check("the safe start asks for less than the Series X start in the world", safe.world.tris < x.world.tris && safe.world.pixels <= x.world.pixels, { world: [x.world.tris, safe.world.tris], pixels: [x.world.pixels, safe.world.pixels] });

  // the safe start is reachable with the controller alone, on a first visit
  const c = await console_({ "veyrmarch.platform": "ask" });
  const { page, until } = c;
  await page.goto(url);
  await page.waitForSelector(".vm-plat-card");
  await page.evaluate(() => { localStorage.removeItem("veyrmarch.quality"); window.__padOn = true; });
  const lit = () => page.evaluate(() => document.querySelector("[data-pad-focus]")?.textContent ?? "");
  await c.press("Right");
  for (let i = 0; i < 4 && !/Xbox/.test(await lit()); i++) await c.press(i < 2 ? "Right" : "Down");
  await c.press("A");
  await until(async () => /Which Xbox/.test(await page.evaluate(() => document.body.textContent)), 8000);
  for (let i = 0; i < 4 && !/Xbox One/.test(await lit()); i++) await c.press(i < 2 ? "Right" : "Down");
  await c.press("A");
  const kept = () => page.evaluate(() => ({ quality: localStorage.getItem("veyrmarch.quality"), tv: JSON.parse(localStorage.getItem("veyrmarch.tv") ?? "{}") }));
  check("first visit, controller only: choosing Xbox One gives Low at a steady 30", await until(async () => { const k = await kept(); return k.quality === "low" && k.tv.console === "one" && k.tv.cap === 30; }, 8000), await kept());
  await c.done();
}

/** The 0.1.6.0 report: a console too slow to draw the world must still have a menu that answers. */
async function slowMenu() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, frames, until } = c;
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.evaluate(() => { window.__draw = true; window.__drawCost = 600; window.__padOn = true; });
  const drawn = async (n) => {
    await page.evaluate(() => (window.__gl = { draws: 0, tris: 0 }));
    await frames(n);
    return page.evaluate(() => window.__gl.draws);
  };
  check("a slow machine's title stops redrawing the world", await until(async () => (await drawn(3)) === 0, 120000));
  await c.press("Down");
  const ms = await page.evaluate(async () => {
    const lit = () => document.querySelector("[data-pad-focus]")?.textContent ?? "", was = lit(), t = performance.now();
    window.__pad.buttons[12] = { pressed: true, touched: true, value: 1 };
    while (lit() === was && performance.now() - t < 8000) await new Promise(requestAnimationFrame);
    window.__pad.buttons[12] = { pressed: false, touched: false, value: 0 };
    return Math.round(performance.now() - t);
  });
  check("and a press moves the highlight inside a second", ms < 1000, { ms });
  const png = await page.screenshot({ path: `${out}/20-slow-title.png` });
  check("with the title's picture still on screen", png.length > 300000, { bytes: png.length });
  await c.done();
}

/** One press towards a first world, by whatever the screen offers, never reloading. True once there. */
const firstWorld = (page) => page.evaluate(() => {
  if (document.querySelector(".vm-compass, .vm-vitals")) return true;
  const go = (re) => { const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent && re.test(x.textContent.trim())); b?.click(); return !!b; };
  const input = document.querySelector(".vm-creator:not(.vm-select) input");
  if (input && !input.value) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Sleeper"); input.dispatchEvent(new Event("input", { bubbles: true })); }
  else if (input) go(/^(Create|Wake in Hearthfen)/);
  else go(/^Single Player/) || go(/^(Try again|Retry|Continue|Play$)/) || go(/^(New Character|New World|Create)/);
  return false;
});

/** One failed database download on the way into Single Player must not leave the player waiting for ever. */
async function failedStart() {
  const c = await console_({ "veyrmarch.platform": "xbox" }, { serviceWorkers: "block" });
  const { page, until } = c;
  let failed = 0;
  await page.context().route(/pglite[^/]*\.(wasm|data)$/, (r) => (failed < 1 ? (failed++, info("aborted", r.request().url().split("/").pop()), r.abort()) : r.continue()));
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  const inWorld = await until(async () => { if (await firstWorld(page)) return true; await page.waitForTimeout(1500); return false; }, 180000);
  check("after one failed database download the player still reaches a world, without reloading", failed === 1 && inWorld, { failed, inWorld });
  await c.done(/Failed to fetch/);
}

/**
 * A player with a save, whose database download fails on a later visit. However long it fails, the save must still be
 * there once it stops; and while the game cannot read it, the player must not be shown an empty list as if it were gone.
 */
async function savedThenFailed() {
  for (const [what, failures] of [["two downloads fail", 2], ["every download fails until the connection returns", Infinity]]) {
    const c = await console_({ "veyrmarch.platform": "xbox" }, { serviceWorkers: "block" });
    const { page, until } = c;
    await c.enter("Sleeper");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.waitForTimeout(6000);
    let left = 0, failed = 0;
    await page.context().route(/pglite[^/]*\.(wasm|data)$/, (r) => (left > 0 ? (left--, failed++, r.abort()) : r.continue()));
    const click = (re) => page.evaluate((s) => { const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent && new RegExp(s).test(x.textContent.trim())); b?.click(); return !!b; }, re);
    const screen = () => page.evaluate(() => ({ listed: document.body.textContent.includes("Sleeper"), said: [...document.querySelectorAll(".vm-err, [role=alert]")].map((e) => e.textContent).join(" ").trim(), empty: !document.body.textContent.includes("Sleeper") && ([...document.querySelectorAll("button")].some((b) => /New Character/.test(b.textContent)) || !!document.querySelector(".vm-creator:not(.vm-select) input")) }));
    const visit = async () => {
      await page.goto(url);
      await page.waitForSelector(".vm-title");
      await click("^Single Player");
      await until(async () => { const s = await screen(); return s.listed || s.said || s.empty; }, 150000);
      await page.waitForTimeout(2000);
      return screen();
    };
    check(`${what}: control, an ordinary next visit lists the character`, (await visit()).listed, await screen());
    left = failures;
    const during = await visit();
    const hidden = !during.listed && !during.said && during.empty;
    if (failures === 2) check(`${what}: the player is not shown an empty list without being told`, !hidden, { failed, ...during });
    else check(`${what}: the player is told`, !!during.said && !during.empty, { failed, ...during });
    left = 0;
    if (failures === Infinity) {
      await click("^Try again");
      await until(async () => (await screen()).listed || /another tab/.test((await screen()).said), 150000);
      const retried = await screen();
      // the tab lock is kept by an open that failed: a fault of net/solo.ts, printed until it is gone
      known(`${what}: Try again says "already open in another tab" (save lane)`, /another tab/.test(retried.said), retried);
      const after = await visit();
      check(`${what}: reloading the page finds the character`, after.listed, after);
    } else {
      const after = await visit();
      check(`${what}: the character is still there on the next visit`, after.listed, after);
    }
    await c.done(/Failed to fetch/);
  }
}

const button = (page, re) => page.evaluate((s) => { const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent && new RegExp(s).test(x.textContent.trim())); b?.click(); return !!b; }, re);
const poll = async (fn, ms) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 200))) if (await fn()) return true; return false; };
/** From a freshly opened title to the character list, then into the world. Only ever continues: it never makes a character. */
async function carryOn(page, name) {
  await page.waitForSelector(".vm-title", { timeout: 120000 });
  await button(page, "^Single Player");
  const text = () => page.evaluate(() => document.body.innerText);
  const listed = await poll(async () => (await text()).includes(name), 90000);
  const said = listed ? "" : (await text()).slice(0, 300);
  const playing = () => page.evaluate(() => window.__veyr?.state?.().mode === "play").catch(() => false);
  const inWorld = listed && (await poll(async () => (await playing()) || (await button(page, "^(Continue|Play)$"), false), 90000));
  return { listed, inWorld, said };
}

/** Played once online, then the console has no connection at all: the game must reopen, list the character and enter the world. */
async function offline() {
  // everything the page and its workers fetch goes through here, so closing it is a real loss of network for all of them
  const sockets = new Set();
  const relay = createServer((q, r) => {
    const up = request(new URL(q.url, url), { method: q.method, headers: { ...q.headers, host: new URL(url).host } }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
    up.on("error", () => r.destroy());
    q.pipe(up);
  }).on("connection", (k) => { sockets.add(k); k.on("close", () => sockets.delete(k)); });
  await new Promise((r) => relay.listen(0, "127.0.0.1", r));
  const c = await console_({ "veyrmarch.platform": "xbox" }, { at: `http://127.0.0.1:${relay.address().port}/` });
  const { page } = c, address = `http://127.0.0.1:${relay.address().port}/`;
  await c.enter("Sleeper");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  const kept = () => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((q) => new URL(q.url).pathname)))).flat());
  // the rest of the game is kept in the background: finished when nothing has been added for five seconds
  let n = -1, since = Date.now();
  await poll(async () => { const now = (await kept()).length; if (now !== n) { n = now; since = Date.now(); } return Date.now() - since > 5000; }, 120000);
  info("files kept on the first visit", { files: n, database: (await kept()).filter((f) => /pglite|initdb|solo-db/.test(f)).length });
  await page.goto("about:blank");
  await new Promise((r) => { relay.close(r); for (const k of sockets) k.destroy(); });
  const dead = await fetch(address).then(() => false, () => true);
  await page.goto(address, { waitUntil: "domcontentloaded" }).catch((e) => info("offline open", String(e).slice(0, 120)));
  const got = await carryOn(page, "Sleeper").catch((e) => ({ said: String(e).slice(0, 200) }));
  check("with no connection, the reopened game lists the saved character", dead && got.listed, { dead, ...got });
  check("and Continue enters the world", got.inWorld, got);
  await c.shot("21-offline-world");
  await c.done(/Failed to (fetch|load)|NetworkError|Could not load|Load failed/);
}

/**
 * The console ends the browser with no warning (power, a crash, Quit) around a save. A real profile on disk and SIGKILL:
 * whichever moment it lands on, the next start must find the character, at the old place or the new one, never neither.
 */
async function killed() {
  const pw = await import(process.env.PLAYWRIGHT || "playwright");
  const dir = mkdtempSync(join(tmpdir(), "veyr-killed-")), A = [-7.4, -9], Z = [1.5, -16];
  let browser;
  const start = async () => {
    browser = await pw.chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 720 }, userAgent: UA, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] });
    await browser.addInitScript(standIns);
    await browser.addInitScript(() => {
      for (const [k, v] of Object.entries({ hint: "1", quality: "low", muted: "1", realm: "off", platform: "xbox" })) if (localStorage.getItem("veyrmarch." + k) === null) localStorage.setItem("veyrmarch." + k, v);
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        const r = put.apply(this, a);
        if (this.name !== "s") return r;
        const store = this;
        this.transaction.addEventListener("complete", () => console.log("vm-save done"));
        console.log("vm-save put");
        // a slow disk: the write is handed over, and its transaction stays open
        if (window.__slowDisk) (function hold() { store.get("db").onsuccess = hold; })();
        return r;
      };
    });
    const page = browser.pages()[0] ?? (await browser.newPage()), log = [];
    page.on("console", (m) => m.text().startsWith("vm-save") && log.push(m.text().slice(8)));
    await page.goto(url);
    return { page, log, V: (f, ...a) => page.evaluate(([f, a]) => window.__veyr[f](...a), [f, a]) };
  };
  const kill = async () => {
    const gone = new Promise((r) => browser.once("close", r));
    execFileSync("pkill", ["-KILL", "-f", dir]);
    await gone;
  };
  const near = (s, [x, z]) => Math.hypot(s.x - x, s.z - z) < 1;
  // stands the character somewhere and has it saved; `to` says how far the save has to get before this returns
  const save = async (g, at, to) => {
    // on a slow disk whichever write comes first is the one held open; otherwise only one begun after the move counts
    if (to === "put") g.log.length = 0;
    await g.V("teleport", ...at, "over");
    await g.V("soloPlace");
    if (to !== "put") g.log.length = 0;
    if (to) await g.page.evaluate(() => window.dispatchEvent(new Event("blur")));
    return to ? poll(async () => g.log.includes(to), 30000) : true;
  };
  try {
    let g = await start();
    await g.page.waitForSelector(".vm-title");
    check("a first character reaches the world", await poll(() => firstWorld(g.page), 180000));
    check("and is saved", await save(g, A, "done"));
    await kill();
    g = await start();
    // the save is on disk at once, but the key that says whose it is (localStorage) is written by the browser up to about a minute later
    const key = await g.page.evaluate(() => !!localStorage.getItem("veyrmarch.player.solo"));
    const early = await carryOn(g.page, "Sleeper");
    known("killed seconds after the very first save: the player key is lost, and the character with it (save lane)", !key && !early.listed, { key, listed: early.listed });
    // from here on the key is safely down, as it is for anyone who has played before
    if (!early.inWorld) await poll(() => firstWorld(g.page), 180000);
    await save(g, A, "done");
    await browser.close();
    g = await start();
    const control = await carryOn(g.page, "Sleeper");
    check("control: closed properly and opened again, the character is there", control.inWorld, control);
    for (const [when, to] of [["before the save is written", ""], ["while the save is being written", "put"], ["just after the save is written", "done"]]) {
      if (to === "put") await g.page.evaluate(() => (window.__slowDisk = true));
      const reached = await save(g, Z, to), log = [...g.log];
      await kill();
      g = await start();
      const got = await carryOn(g.page, "Sleeper"), s = got.inWorld ? await g.V("state") : { x: NaN, z: NaN };
      const place = near(s, Z) ? "new" : near(s, A) ? "old" : `lost (${s.x}, ${s.z})`;
      check(`killed ${when}: the character is there and the world opens`, reached && got.listed && got.inWorld, { log, ...got });
      check(`killed ${when}: ${to === "done" ? "at the new place" : "at the old place or the new one"}`, to === "done" ? place === "new" : place === "old" || place === "new", { place });
      if (to === "put") check("and that kill did land inside the write", log.includes("put") && !log.includes("done") && place === "old", { log });
      check(`killed ${when}: it can be saved again`, await save(g, A, "done"));
    }
  } finally {
    await browser?.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

async function mine() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, V, frames, set, until } = c;
  await c.enter("Delver");
  await V("god", true);
  check("mining is offered in single player", await until(() => page.evaluate(() => window.__veyr.mining?.().available !== undefined), 5000), "needs a VITE_MP_TEST=1 build");
  // handed out through the device's own realm (the server judges every strike), then equipped as a player would
  await V("give", "wpn_stone_pick", 1);
  await c.press("B");
  await tap(page, /^Stone Pick/);
  await frames(6);
  await c.press("X");
  check("the pick is equipped by controller", await until(() => page.evaluate(() => /Stone Pick/.test(document.querySelector(".vm-weapon")?.textContent ?? "")), 8000));
  for (let i = 0; i < 6 && (await V("state")).mode !== "play"; i++) await c.press("B");
  await V("loadZone", "mine");
  await V("teleport", 17000, 4, "mine");
  await frames(30);
  const seam = async () => (await V("mining")).nodes.find((s) => s.id === "seam_mine_copper_0");
  const count = async (id) => { const i = (await V("state")).items.find((x) => x.startsWith(id + ":")); return i ? Number(i.split(":")[1]) : 0; };
  const stand = async () => {
    const s = await seam();
    const x = s.x - Math.sign(s.x - 17004) * 2.3, z = s.z - 1.1;
    await V("teleport", x, z, "mine");
    await V("face", Math.atan2(s.x - x, 1.1), 0.29);
    await V("soloPlace");
    await frames(12);
  };
  await until(async () => !!(await seam()), 30000);
  await stand();
  check("the prompt at a seam says Mine", await until(async () => /^Mine /.test(await V("prompt")), 8000), await V("prompt"));
  // for a few seconds after a blow (arriving can be one) RT is the weapon: the button column says which it is
  await until(() => page.evaluate(() => /Hold: mine/.test(document.querySelector(".vm-pad-hints")?.textContent ?? "")));
  const had = await count("mat_copper"), left = (await seam()).left;
  await c.shot("02-seam");
  await set("RT", true);
  const broke = await until(async () => (await count("mat_copper")) > had, 60000);
  await set("RT", false);
  check("hold RT breaks a copper seam and pays ore", broke, { left, now: (await seam())?.left, copper: await count("mat_copper") });

  // the page itself goes away and comes back, as when the console puts Edge to sleep
  const items = (await V("state")).items.join();
  // single player is written 1.5 s after the last change, at least every 10 s (src/net/solo-save.ts)
  await page.waitForTimeout(12000);
  await page.reload();
  await c.enter("Delver");
  check("a page reload keeps the character and the ore", await until(async () => (await V("state")).items.join() === items, 10000), { before: items, after: (await V("state")).items.join() });
  await c.done();
}

async function online() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, click, until } = c;
  const id = () => page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.player") ?? "null")?.id ?? null);
  const text = () => page.evaluate(() => document.querySelector(".vm-online, .vm-creator")?.textContent?.slice(0, 200) ?? "");
  const toOnline = async () => { await page.waitForSelector(".vm-title"); await click("^Play"); return until(() => page.evaluate(() => !!document.querySelector(".vm-online, .vm-creator")), 30000); };
  // the address is what chooses the local realm; the live one is never touched
  await page.goto(`${url}?realm=local`);
  await toOnline();
  check("Play reaches the realm and signs this device in", await until(async () => !!(await id()), 30000), await text());
  const first = await id();
  await page.reload();
  await toOnline();
  await until(async () => /Character|Name your/.test(await text()), 20000);
  check("a reload is the same player", !!first && (await id()) === first, [first, await id()]);
  await c.shot("03-online");
  await c.done();
}

try {
  for (const [name, part] of Object.entries({ launch, sound, picker, leave, reconnect, safe, startup, slowMenu, recover: failedStart, savefail: savedThenFailed, offline, killed, mine, online })) if (!only || only === name) {
    console.log(`=== ${name}`);
    await part().catch((e) => check(`${name} ran to the end`, false, String(e).slice(0, 300)));
  }
} finally {
  console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, not a console)`);
  process.exit(results.every(Boolean) ? 0 : 1);
}
