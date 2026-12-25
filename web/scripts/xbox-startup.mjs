// Times the start of the game as the Xbox shell opens it on a Series X, up to the world, and says where it stops.
// Chromium's software renderer (what the console falls back to if WebView2 is not given the graphics chip): the times
// are for comparing one build with another on this machine, never for what a console does.
//   node scripts/xbox-startup.mjs --url http://127.0.0.1:4173/ [--minutes 8] [--shot out.png] [--bridge bridge.js]
// With --bridge (the shell's Bridge/bridge.js, which is not on this branch) the controller is the shell's own, and at
// the title and in the world it counts how many 100 ms presses the game's controller reads saw.
import { readFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), minutes = Number(arg("minutes", "8"));
// what xbox/Veyrmarch/Bridge/bridge.js writes on a Series X's first launch
const storage = { "veyrmarch.platform": "xbox", "veyrmarch.tv": JSON.stringify({ console: "seriesx", margin: 5, cap: 0 }) };
const h = await open({ url, width: 1920, height: 1080, quality: "high", storage, query: "?platform=xbox&diag=1", seed: 7 });
await h.page.addInitScript((shellScript) => {
  // stands in for the shell only where its own script is not given (that script keeps out of a page that has this)
  if (!shellScript) window.__veyrXbox = Object.freeze({ shell: "0.1.6.0", bridge: 1, model: "Xbox Series X" });
  // the longest the page has gone without being able to run anything, which is how long a press waits
  let last = performance.now();
  window.__worst = 0;
  setInterval(() => { const now = performance.now(); window.__worst = Math.max(window.__worst, now - last); last = now; }, 50);
}, !!arg("bridge", ""));
const bridge = arg("bridge", "");
if (bridge) {
  // what the shell gives the page: a message channel, then its script
  await h.page.addInitScript(() => {
    const heard = [];
    window.chrome = Object.assign(window.chrome ?? {}, { webview: { postMessage() {}, addEventListener: (_, f) => heard.push(f) } });
    window.__pad = (b) => heard.forEach((f) => f({ data: { t: "pad", v: 1, i: 0, on: true, b, l: 0, r: 0, lx: 0, ly: 0, rx: 0, ry: 0 } }));
  });
  await h.page.addInitScript({ content: readFileSync(bridge, "utf8") });
}
/**
 * Ten presses of the right stick (nothing is chosen by it in a menu), 100 ms each: how many any read of the pad saw.
 * Press and release are sent from here, as the shell sends them, so they queue behind whatever the page is doing.
 */
const presses = async (where) => {
  if (!bridge) return;
  await h.page.evaluate(() => {
    const read = navigator.getGamepads.bind(navigator);
    window.__unwatch = () => Object.defineProperty(navigator, "getGamepads", { configurable: true, value: read });
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => { const pads = read(); if (pads[0]?.buttons[11]?.pressed) window.__hit = true; return pads; } });
    window.__pad(0);
  });
  let count = 0;
  for (let i = 0; i < 10; i++) {
    const down = h.page.evaluate(() => { window.__hit = false; window.__pad(8192); });
    await new Promise((r) => setTimeout(r, 100));
    await Promise.all([down, h.page.evaluate(() => window.__pad(0))]);
    await h.page.waitForTimeout(700);
    if (await h.page.evaluate(() => window.__hit)) count++;
  }
  await h.page.evaluate(() => window.__unwatch());
  console.log(JSON.stringify({ stage: where, pressesSeen: `${count}/10` }));
};
const t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 100) / 10;
let stage = "page";
const limit = setTimeout(async () => { console.log(`STOPPED at "${stage}" after ${secs()} s`); await h.browser.close().catch(() => {}); process.exit(2); }, minutes * 60000);
const now = async (name) => {
  const r = await h.page.evaluate(() => { const worst = Math.round(window.__worst); window.__worst = 0; const c = document.querySelector("canvas"); const s = window.__veyr?.perfSample?.(); return { worstWaitMs: worst, canvas: c && `${c.width}x${c.height}`, tier: s?.tier, programs: s?.progs, frameP50: s?.p50 }; });
  console.log(JSON.stringify({ stage: name, atSeconds: secs(), ...r }));
};
stage = "title";
await h.page.goto(url + "?platform=xbox&diag=1");
await h.page.waitForSelector(".vm-title button", { timeout: 0 });
await now(stage);
stage = "title, 20 s on";
await h.page.waitForTimeout(20000);
await now(stage);
await presses(stage);
stage = "world";
// the helper loads the page afresh before it goes in: the start is already timed, so go on from this title
h.page.goto = async () => null;
await h.enter();
await now(stage);
stage = "world, 20 s on";
await h.page.waitForTimeout(20000);
await now(stage);
await presses(stage);
if (arg("shot", "")) await h.page.screenshot({ path: arg("shot", ""), timeout: 0 });
clearTimeout(limit);
if (h.errors.length) console.log("errors:", h.errors.slice(0, 5));
await h.browser.close();
