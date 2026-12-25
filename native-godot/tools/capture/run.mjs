// Records figures: node run.mjs [--only regex] [--force] [--shots]
//   WEB=<checkout>/web  OUT=<scratch folder>  PLAYWRIGHT=<playwright/index.mjs>
// Every figure is its own file under OUT/raw, so a stopped run goes on where it was.
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] ?? true : undefined; };
const { WEB, OUT } = process.env;
if (!WEB || !OUT) throw new Error("set WEB and OUT");
mkdirSync(OUT, { recursive: true });
const vite = await import(pathToFileURL(createRequire(resolve(WEB, "package.json")).resolve("vite")).href);
const server = await vite.createServer({ configFile: resolve(here, "vite.config.mjs") });
await server.listen();
const port = server.config.server.port;
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const browser = await pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-dev-shm-usage"] });
let failed = 0;
const stop = async () => { await browser.close().catch(() => {}); await server.close().catch(() => {}); };
const until = Date.now() + Number(arg("seconds") ?? 100) * 1000;
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  page.setDefaultTimeout(110000);
  let broken = null;
  page.on("pageerror", (e) => { broken ??= e; console.log("page error:", e.message); });
  page.on("console", (m) => { if (m.type() === "error" || /\[mob\]|\[cap\]/.test(m.text())) console.log("  >", m.text().slice(0, 300)); });
  // the same dice every time
  await page.addInitScript(() => { let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`http://127.0.0.1:${port}/__page`);
  for (let i = 0; !(await page.evaluate(() => !!window.cap?.ready)); i++) {
    if (broken || i > 900) throw broken ?? new Error("the page never got ready");
    await new Promise((r) => setTimeout(r, 100));
  }
  const ids = await page.evaluate(() => window.cap.list());
  const only = arg("only") ? new RegExp(arg("only")) : null;
  const todo = ids.filter((id) => (!only || only.test(id)) && (process.argv.includes("--force") || !existsSync(resolve(OUT, "raw", id + ".json"))));
  console.log(`${ids.length} known, ${todo.length} to do`);
  if (process.argv.includes("--list")) console.log(ids.join(" "));
  else for (const id of todo) {
    if (Date.now() > until) { console.log("time is up, run again to go on"); break; }
    const t = Date.now();
    try {
      const r = await page.evaluate((x) => window.cap.make(x), id);
      console.log(id, r, ((Date.now() - t) / 1000).toFixed(1) + "s");
    } catch (e) { failed++; console.log("FAILED", id, String(e.message).slice(0, 700)); }
  }
} finally { await stop(); }
process.exit(failed ? 1 : 0);
