// On a console the title menu must cost the graphics chip nothing: the 3D world behind it is hidden by the painting,
// and the controller is only read once a frame, so drawing there slows the menu and loses presses.
//   PLAYWRIGHT=$(npm root -g)/playwright/index.mjs node scripts/title-idle.mjs [--url http://127.0.0.1:4173/]
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
let failed = 0;
const check = (name, ok, more = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${more ? `  ${more}` : ""}`); };

const h = await open({ url, width: 1280, height: 720, quality: "high", storage: { "veyrmarch.platform": "xbox", "veyrmarch.tv": JSON.stringify({ console: "seriesx", cap: 0 }) } });
const page = h.page;
page.setDefaultTimeout(600000);
await page.addInitScript(() => {
  window.__gl = 0;
  for (const n of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"]) {
    const f = WebGL2RenderingContext.prototype[n];
    WebGL2RenderingContext.prototype[n] = function (...a) { window.__gl++; return f.apply(this, a); };
  }
});
/** draw calls made over the next `n` frames */
const draws = (n) => page.evaluate((n) => new Promise((done) => { const from = window.__gl; const f = () => (--n <= 0 ? done(window.__gl - from) : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const click = (re) => page.evaluate((re) => [...document.querySelectorAll("button")].find((b) => new RegExp(re).test(b.textContent.trim()))?.click(), re);

await page.goto(url);
await page.waitForSelector(".vm-title button");
await draws(4);
let n = await draws(30);
check("title: nothing drawn behind the menu", n === 0, `${n} draw calls in 30 frames`);
await click("^Settings");
await page.waitForSelector(".vm-settings");
n = await draws(30);
check("title settings: nothing drawn behind them", n === 0, `${n} draw calls in 30 frames`);
const errors = h.errors.filter((e) => !/favicon|404/.test(e));
check("no page errors", !errors.length, errors.join(" | "));
await h.browser.close();
process.exit(failed ? 1 : 0);
