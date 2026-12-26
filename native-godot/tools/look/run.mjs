// The browser game's own shapes and painted pictures, made by its own code, as files for the native game.
//   WEB=<checkout>/web OUT=<scratch folder> [PLAYWRIGHT=<playwright/index.mjs>] [PORT=4395] node run.mjs [set ...]
// Each set is a function in page.ts. It gives back shapes (written here as art/world/<set>.glb) and pictures
// (OUT/raw/*.png, packed by scans.mjs). Without a name every set is made.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeGlb } from "./glb.mjs";

const here = dirname(fileURLToPath(import.meta.url)), art = resolve(here, "../../art/world");
const { WEB, OUT } = process.env;
if (!WEB || !OUT) throw new Error("set WEB and OUT");
mkdirSync(resolve(OUT, "raw"), { recursive: true });
mkdirSync(art, { recursive: true });
const vite = await import(pathToFileURL(createRequire(resolve(WEB, "package.json")).resolve("vite")).href);
const server = await vite.createServer({ configFile: resolve(here, "vite.config.mjs") });
await server.listen();
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const browser = await (pw.chromium ?? pw.default.chromium).launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"] });
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  page.setDefaultTimeout(240000);
  let broken = null;
  page.on("pageerror", (e) => { broken ??= e; console.log("page error:", e.message); });
  page.on("console", (m) => { if (m.type() === "error") console.log("  >", m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.config.server.port}/__page`);
  for (let i = 0; !(await page.evaluate(() => !!window.look)); i++) {
    if (broken || i > 1200) throw broken ?? new Error("the page never got ready");
    await new Promise((r) => setTimeout(r, 100));
  }
  const all = await page.evaluate(() => Object.keys(window.look)), want = process.argv.slice(2);
  for (const id of want.length ? want : all) {
    const t = Date.now();
    try {
      const { shapes, notes, golden } = await page.evaluate((x) => window.run(x), id);
      const bin = shapes.length ? readFileSync(resolve(OUT, "raw", id + ".bin")) : null, table = [];
      const list = shapes.map((s) => {
        const cut = (k, T) => (s[k] ? new T(bin.buffer.slice(bin.byteOffset + s[k][0], bin.byteOffset + s[k][0] + s[k][1])) : undefined);
        const one = { name: s.name, position: cut("position", Float32Array), normal: cut("normal", Float32Array), uv: cut("uv", Float32Array), uv2: cut("uv2", Float32Array), color: cut("color", Uint8Array), index: cut("index", Uint32Array) };
        table.push(`${s.name} ${one.index.length / 3}`);
        return one;
      });
      if (list.length) writeGlb(resolve(art, id + ".glb"), list);
      if (notes) writeFileSync(resolve(art, id + ".json"), JSON.stringify(notes));
      if (golden) writeFileSync(resolve(here, "../../tests/look", id + "_golden.json"), JSON.stringify(golden, null, 1));
      console.log(`${id}: ${list.length} shapes, ${((Date.now() - t) / 1000).toFixed(1)} s\n  ${table.join(", ")}`);
    } catch (e) { failed++; console.log("FAILED", id, String(e.stack ?? e).slice(0, 900)); }
  }
} finally { await browser.close().catch(() => {}); await server.close().catch(() => {}); }
process.exit(failed ? 1 : 0);
