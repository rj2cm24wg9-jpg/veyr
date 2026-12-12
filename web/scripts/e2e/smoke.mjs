// SMOKE: Playwright gameplay smoke test — loads the real game in headless
// Chromium, enters single-player, and proves the world loads without page
// errors. Also records which TOOLKIT-01 models the game actually requests,
// which is the in-game proof the wiring loads them (a staged GLB the game
// never requests is not integrated).
//
//   npm run preview            # serves http://127.0.0.1:4173/ (vite preview)
//   node scripts/e2e/smoke.mjs [--url http://127.0.0.1:4173/] [--out dir]
//                              [--quality low] [--w 960 --h 540]
//
// Exit 0 when the title appears, play is entered, a WebGL canvas is present
// and no page errors fired; exit 1 otherwise. Writes smoke.json + two
// screenshots into --out (default scripts/e2e/smoke-out).
// Headless SwiftShader only: valid for load/errors/screenshots, never for
// frame time. On this VM the game needs ~1.5 GB free RAM for Chromium;
// if the target crashes on load, free memory (other agents' test runs) and
// retry — do not report a pass you did not see.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { arg, open } from "../lib/harness.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", join(HERE, "smoke-out"));
const quality = arg("quality", "low");
const w = Number(arg("w", "960"));
const h = Number(arg("h", "540"));

const TOOLKIT_MODELS = [
  "over_rock_boulder_namaqualand.glb",
  "over_rock_boulder_namaqualand3.glb",
  "over_tree_deadwood_a.glb",
];

mkdirSync(out, { recursive: true });
const report = { url, quality, viewport: [w, h], checks: {}, errors: [], toolkitModelsRequested: {}, screenshots: [] };
const fail = (why) => { report.errors.push(why); };
let browser = null;
try {
  const hsh = await open({ url, width: w, height: h, quality, seed: 1 });
  browser = hsh.browser;
  const { page, V } = hsh;
  const requested = new Set();
  page.on("request", (r) => { const u = r.url(); for (const m of TOOLKIT_MODELS) if (u.endsWith("/models/" + m)) requested.add(m); });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().includes("/models/")) fail(`model HTTP ${r.status()}: ${r.url()}`); });

  await page.goto(url);
  await page.waitForSelector(".vm-title", { timeout: 120000 });
  report.checks.title = true;
  await page.screenshot({ path: join(out, "01-title.png") });
  report.screenshots.push("01-title.png");

  await hsh.enter("Smoke");
  const st = await V("state");
  report.checks.inPlay = st.mode === "play";
  if (!report.checks.inPlay) fail(`never reached play (mode=${st.mode})`);
  report.checks.canvas = (await page.evaluate(() => !!document.querySelector("canvas"))) === true;
  // Let the world props load, then check what the game requested.
  await page.waitForTimeout(15000);
  for (const m of TOOLKIT_MODELS) report.toolkitModelsRequested[m] = requested.has(m);
  const missing = TOOLKIT_MODELS.filter((m) => !requested.has(m));
  if (missing.length) fail(`toolkit models never requested: ${missing.join(", ")}`);
  await page.screenshot({ path: join(out, "02-play.png") });
  report.screenshots.push("02-play.png");
  report.errors.push(...hsh.errors);
} catch (e) {
  fail(String(e?.message ?? e));
} finally {
  await browser?.close().catch(() => {});
}
report.pass = report.errors.length === 0 && report.checks.title === true && report.checks.inPlay === true && report.checks.canvas === true;
writeFileSync(join(out, "smoke.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(report.pass ? 0 : 1);
