// Xbox Edge fallback smoke: what scripts/xbox.mjs does not cover. Launch under Edge-on-Xbox's user agent, the browser
// things a console may refuse (full screen, a file picker, a microphone), mining by controller, a save surviving a
// page reload, and signing in to a shared realm (the device key). SIMULATED controller, Chromium, software renderer:
// it says nothing about a real console. The console's own checks are in Docs/testing/xbox-edge-smoke.md.
//
//   VITE_MP_TEST=1 npx vite build --outDir scripts/mp/.build/test --emptyOutDir     (mining needs the test hooks)
//   npx vite preview --outDir scripts/mp/.build/test --host 127.0.0.1 --port 4175 --strictPort
//   npm run realm                                                                  (local realm, for --part online)
//   node scripts/xbox-edge.mjs --url http://127.0.0.1:4175/ [--part launch|sound|picker|leave|reconnect|safe|mine|online] [--out xbox-edge-out]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4175/"), out = arg("out", "xbox-edge-out"), only = arg("part", "");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox One) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("local builds only: this makes characters and worlds");
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };
const info = (name, note) => console.log(`info ${name}  ${typeof note === "string" ? note : JSON.stringify(note)}`);

const B = { A: 0, B: 1, X: 2, RT: 7, Menu: 9, Up: 12, Down: 13, Right: 15 };

/** A console: Xbox's user agent, a controller that can be pressed, and a count of anything asking for a microphone. */
async function console_(storage, { width = 1920, height = 1080 } = {}) {
  const h = await open({ url, width, height, quality: "low", storage });
  const { page, ctx } = h;
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.setUserAgentOverride", { userAgent: UA });
  await page.addInitScript(() => {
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
      WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); };
    }
  });
  const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  const set = (b, on) => page.evaluate(([i, on]) => { window.__padOn = true; window.__pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; }, [B[b], on]);
  const press = async (b) => { await set(b, true); await frames(3); await set(b, false); await frames(3); };
  const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await page.waitForTimeout(150); } return false; };
  const shot = async (n) => { await page.evaluate(() => { window.__draw = true; }); await frames(2); await page.screenshot({ path: `${out}/${n}.png` }); await page.evaluate(() => { window.__draw = false; }); };
  const done = async () => {
    check("nothing asked for a microphone", (await page.evaluate(() => window.__mic).catch(() => 0)) === 0);
    const errors = h.errors.filter((e) => !/favicon|net::ERR/.test(e));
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
  for (const [name, part] of Object.entries({ launch, sound, picker, leave, reconnect, safe, mine, online })) if (!only || only === name) {
    console.log(`=== ${name}`);
    await part().catch((e) => check(`${name} ran to the end`, false, String(e).slice(0, 300)));
  }
} finally {
  console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, not a console)`);
  process.exit(results.every(Boolean) ? 0 : 1);
}
