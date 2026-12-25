// The way in, timed: menu to world on an Xbox-sized page. Draws with the software renderer, which stands in for a
// console that is drawing on its processor; it is not a console and its frame rates are not a console's.
//   node scripts/xbox-boot.mjs --url http://127.0.0.1:4173/ [--out xbox-boot-out]
import { mkdirSync } from "node:fs";
import { arg } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const browser = await pw.chromium.launch({ args: ["--use-angle=swiftshader", "--use-gl=angle", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
page.setDefaultTimeout(400000);
// Xbox mode is a stored choice, not the query string: seed what the shell's bridge.js writes on a Series X's first run
await page.addInitScript(() => {
  const set = (k, v) => localStorage.getItem(k) === null && localStorage.setItem(k, v);
  set("veyrmarch.platform", "xbox");
  set("veyrmarch.tv", JSON.stringify({ console: "seriesx", margin: 5, cap: 0 }));
  set("veyrmarch.quality", "high");
});
await page.addInitScript(() => {
  window.__draws = 0;
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) {
    const real = WebGL2RenderingContext.prototype[f];
    WebGL2RenderingContext.prototype[f] = function (...a) { window.__draws++; return real.apply(this, a); };
  }
});
const started = Date.now(), results = [];
const say = (s) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(7)}s  ${s}`);
const check = (name, ok, note) => { results.push(!!ok); say(`${ok ? "ok  " : "FAIL"} ${name}  ${JSON.stringify(note ?? "")}`); };
/** frames a second and GL draw calls over five seconds */
const watch = () => page.evaluate(() => new Promise((done) => {
  const t = performance.now(), from = window.__draws; let n = 0;
  const f = () => { n++; const s = (performance.now() - t) / 1000; s < 5 ? requestAnimationFrame(f) : done({ fps: +(n / s).toFixed(1), draws: window.__draws - from }); };
  requestAnimationFrame(f);
}));
const shot = async (n) => { if (out) await page.screenshot({ path: `${out}/${n}.png`, timeout: 200000 }); };
const press = (re) => page.evaluate((s) => [...document.querySelectorAll("button")].find((b) => new RegExp(s).test(b.textContent.trim()) && !b.disabled)?.click(), re.source);

await page.goto(url + "?platform=xbox");
await page.waitForSelector(".vm-title"); say("title menu");
check("the page is in Xbox mode", (await page.evaluate(() => document.documentElement.dataset.platform)) === "xbox");
const title = await watch();
await shot("1-title");
check("the covered world is not drawn behind the title menu", title.draws === 0, title);
await press(/^Single Player/);
await page.waitForSelector("text=New Character"); say("character list");
await press(/New Character/);
await page.waitForSelector(".vm-creator input"); say("creator");
check("the creator draws the hero", (await watch()).draws > 0);
await shot("2-creator");
await page.fill(".vm-creator input", "Probe");
await press(/^(Create|Wake in Hearthfen)$/);
await page.waitForFunction(() => !document.querySelector(".vm-creator input"));
for (let i = 0; i < 200 && !(await page.evaluate(() => window.__veyr?.state?.().mode === "play")); i++) {
  await press(/^(Play|Enter|Continue|Wake|Begin|Create|New World)/);
  await page.waitForTimeout(1000);
}
check("the world is entered and drawn", (await page.evaluate(() => window.__veyr.state().mode)) === "play" && (await watch()).draws > 0);
await browser.close();
console.log(`${results.filter(Boolean).length}/${results.length} (software renderer, not a console)`);
process.exit(results.every(Boolean) ? 0 : 1);
