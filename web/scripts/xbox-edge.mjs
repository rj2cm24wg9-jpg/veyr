// Xbox Edge fallback smoke: what scripts/xbox.mjs does not cover. Launch under Edge-on-Xbox's user agent, the browser
// things a console may refuse (full screen, a file picker, a microphone), mining by controller, a save surviving a
// page reload, and signing in to a shared realm (the device key). SIMULATED controller, Chromium, software renderer:
// it says nothing about a real console. The console's own checks are in Docs/testing/xbox-edge-smoke.md.
//
//   VITE_MP_TEST=1 npx vite build --outDir scripts/mp/.build/test --emptyOutDir     (mining needs the test hooks)
//   npx vite preview --outDir scripts/mp/.build/test --host 127.0.0.1 --port 4175 --strictPort
//   npm run realm                                                                  (local realm, for --part online)
//   node scripts/xbox-edge.mjs --url http://127.0.0.1:4175/ [--part launch|mine|online] [--out xbox-edge-out]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4175/"), out = arg("out", "xbox-edge-out"), only = arg("part", "");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox One) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("local builds only: this makes characters and worlds");
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };
const info = (name, note) => console.log(`info ${name}  ${typeof note === "string" ? note : JSON.stringify(note)}`);

const B = { A: 0, B: 1, X: 2, RT: 7, Up: 12 };

/** A console: Xbox's user agent, a controller that can be pressed, and a count of anything asking for a microphone. */
async function console_(storage) {
  const h = await open({ url, width: 1920, height: 1080, quality: "low", storage });
  const { page, ctx } = h;
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.setUserAgentOverride", { userAgent: UA });
  await page.addInitScript(() => {
    const pad = { index: 0, id: "Simulated Xbox controller", connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__pad = pad;
    window.__padOn = false;
    navigator.getGamepads = () => (window.__padOn ? [pad] : [null]);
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
  check("a refused full screen says so", offered && await c.until(() => page.evaluate(() => /did not allow/.test(document.querySelector(".vm-settings")?.textContent ?? "")), 5000));
  await c.done();
}

async function mine() {
  const c = await console_({ "veyrmarch.platform": "xbox" });
  const { page, V, frames, set, until } = c;
  await c.enter("Delver");
  await V("god", true);
  check("mining is offered in single player", await until(() => page.evaluate(() => window.__veyr.mining?.().available !== undefined), 5000), "needs a VITE_MP_TEST=1 build");
  // handed out through the device's own realm (the server judges every strike), then equipped as a player would
  await V("give", "wpn_stone_pick", 1);
  await c.press("Up");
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
  for (const [name, part] of Object.entries({ launch, mine, online })) if (!only || only === name) {
    console.log(`=== ${name}`);
    await part().catch((e) => check(`${name} ran to the end`, false, String(e).slice(0, 300)));
  }
} finally {
  console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, not a console)`);
  process.exit(results.every(Boolean) ? 0 : 1);
}
