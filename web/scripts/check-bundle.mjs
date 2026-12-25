// P0-13: enforce the Game-*.js bundle-size budget (< 900 kB minified) and verify dist/sw.js precache manifest.
//   node scripts/check-bundle.mjs [--dist dist]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const distIdx = process.argv.indexOf("--dist");
const distDir = distIdx >= 0 && process.argv[distIdx + 1] ? process.argv[distIdx + 1] : "dist";
const assetsDir = join(distDir, "assets");
const MAX_GAME_BYTES = 900_000; // 900 kB (Vite decimal kB)

const files = readdirSync(assetsDir).filter((f) => f.endsWith(".js"));
const measure = (prefix) => {
  const name = files.find((f) => f.startsWith(`${prefix}-`) && f.endsWith(".js"));
  if (!name) return null;
  const buf = readFileSync(join(assetsDir, name));
  return { name, bytes: buf.byteLength, gzip: gzipSync(buf, { level: 9 }).byteLength };
};

const fmt = (n) => `${(n / 1000).toFixed(2)} kB`;
const fails = [];

const entry = measure("index");
const game = measure("Game");
const three = measure("three");

if (!entry) fails.push("missing index-*.js entry chunk");
else console.log(`ok   entry  ${entry.name}: ${fmt(entry.bytes)} minified | ${fmt(entry.gzip)} gzip`);

if (!game) fails.push("missing Game-*.js chunk");
else {
  const ok = game.bytes < MAX_GAME_BYTES;
  console.log(`${ok ? "ok  " : "FAIL"} Game   ${game.name}: ${fmt(game.bytes)} minified | ${fmt(game.gzip)} gzip (limit ${fmt(MAX_GAME_BYTES)})`);
  if (!ok) fails.push(`${game.name} is ${fmt(game.bytes)}, limit is < ${fmt(MAX_GAME_BYTES)}`);
}

if (three) console.log(`ok   three  ${three.name}: ${fmt(three.bytes)} minified | ${fmt(three.gzip)} gzip`);

for (const lazy of ["music", "boss", "dungeon", "boe", "finlay", "graveking"]) {
  const c = measure(lazy);
  if (!c) fails.push(`missing lazy chunk ${lazy}-*.js`);
  else console.log(`ok   lazy   ${c.name}: ${fmt(c.bytes)} minified | ${fmt(c.gzip)} gzip`);
}

const sw = readFileSync(join(distDir, "sw.js"), "utf8");
const m = sw.match(/const PRECACHE = (\[[^\]]*\]);/);
const precache = m ? JSON.parse(m[1]) : [];
const hasAll = [entry, game, three].filter(Boolean).every((c) => precache.includes(`/assets/${c.name}`));
// the texture decoder loads before the worker takes over on a first visit, so only this list gets it kept for the next one
const decoder = ["basis_transcoder.js", "basis_transcoder.wasm"].filter((n) => !precache.includes(`/basis/${n}`) || !statSync(join(distDir, "basis", n), { throwIfNoEntry: false }));
if (decoder.length) fails.push(`dist/sw.js PRECACHE manifest is missing the texture decoder: ${decoder.join(", ")}`);
if (!precache.length || !hasAll) fails.push("dist/sw.js PRECACHE manifest is missing built chunks");
else console.log(`ok   sw.js  PRECACHE has ${precache.length} built assets (${statSync(join(distDir, "sw.js")).size} B)`);

// The Xbox full download (src/update/offline.ts) takes the files listed here; the list must be whole and within budget.
const OFFLINE_BUDGET = 200_000_000;
const listed = Object.entries(JSON.parse(readFileSync(join(distDir, "version.json"), "utf8")).offline ?? {});
const total = listed.reduce((n, [, [size]]) => n + size, 0);
const gone = listed.filter(([u, [size]]) => statSync(join(distDir, decodeURI(u)), { throwIfNoEntry: false })?.size !== size);
if (!listed.length || gone.length) fails.push(`dist/version.json offline list is ${listed.length ? `out of date: ${gone.slice(0, 3).map(([u]) => u).join(", ")}` : "empty"}`);
else if (total > OFFLINE_BUDGET) fails.push(`offline download is ${fmt(total)}, budget is ${fmt(OFFLINE_BUDGET)}`);
else console.log(`ok   offline ${listed.length} files: ${fmt(total)} (budget ${fmt(OFFLINE_BUDGET)})`);

if (fails.length) {
  console.error("Bundle check failed:\n- " + fails.join("\n- "));
  process.exit(1);
}
