// The people and suits of the browser game as plain numbers, for thin.mjs and bake.gd (README.md).
//   WEB=<checkout>/web FROM=<packed files> OUT=<scratch folder> PLAYWRIGHT=<playwright/index.mjs> node run.mjs [--only regex] [--force]
// Every part is its own file under OUT/raw, so a stopped run goes on where it was.
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] ?? true : undefined; };
const { WEB, OUT, FROM } = process.env;
if (!WEB || !OUT || !FROM) throw new Error("set WEB, FROM and OUT");
mkdirSync(OUT, { recursive: true });
const vite = await import(pathToFileURL(createRequire(resolve(WEB, "package.json")).resolve("vite")).href), server = await vite.createServer({ configFile: resolve(here, "vite.config.mjs") });
await server.listen();
const pw = await import(process.env.PLAYWRIGHT || "playwright"), browser = await pw.chromium.launch({ args: ["--disable-background-timer-throttling", "--disable-dev-shm-usage"] });
let failed = 0;
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(300000);
  let broken = null;
  page.on("pageerror", (e) => { broken ??= e; console.log("page error:", e.message); });
  page.on("console", (m) => { if (m.type() === "error") console.log("  >", m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.config.server.port}/__page`);
  for (let i = 0; !(await page.evaluate(() => !!window.people?.ready)); i++) {
    if (broken || i > 900) throw broken ?? new Error("the page never got ready");
    await new Promise((r) => setTimeout(r, 100));
  }
  const only = arg("only") ? new RegExp(arg("only")) : null, ids = (await page.evaluate(() => window.people.list())).filter((id) => (!only || only.test(id)) && (process.argv.includes("--force") || !existsSync(resolve(OUT, "raw", id + ".json"))));
  for (const id of ids) {
    const t = Date.now();
    try { console.log(await page.evaluate((x) => window.people.make(x), id), ((Date.now() - t) / 1000).toFixed(1) + " s"); } catch (e) { failed++; console.log("FAILED", id, String(e.message).slice(0, 900)); }
  }
} finally { await browser.close().catch(() => {}); await server.close().catch(() => {}); }
process.exit(failed ? 1 : 0);
