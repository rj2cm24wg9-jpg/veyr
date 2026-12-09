// Runs the cold matrix (views x tiers x viewports, README §4) as separate bench.mjs processes, a few at a time,
// one view per process so that a slow or failed cell costs only itself. Cells already in <out>/raw are skipped.
//   node scripts/bench/matrix.mjs --out dir [--jobs 4] [--tiers low,medium,high] [--viewports 390x844,...] [--views 1-12] [--timeout minutes]
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { arg } from "../lib/harness.mjs";
import { SPEC, writeSummary } from "./summary.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const out = arg("out", "bench-out");
const jobs = Number(arg("jobs", "4")), limit = Number(arg("timeout", "20")) * 60000;
const tiers = arg("tiers", SPEC.tiers.join(",")).split(","), vps = arg("viewports", SPEC.viewports.join(",")).split(",");
const views = arg("views", "1-12").split(",").flatMap((p) => { const [a, b = a] = p.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
const cells = [];
// cheapest first, so that a run cut short has whole tiers rather than a scatter
for (const t of tiers) for (const vp of vps) for (const v of views) if (!existsSync(join(out, "raw", `cold_${t}_${vp}_v${v}.json`))) cells.push([t, vp, v]);
console.error(`${cells.length} cells to run, ${jobs} at a time`);
const failed = [];
const one = ([t, vp, v]) => new Promise((done) => {
  const t0 = Date.now();
  const p = spawn(process.execPath, [join(HERE, "..", "bench.mjs"), "--run", "cold", "--tier", t, "--viewport", vp, "--views", String(v), "--out", out, "--url", arg("url", "http://127.0.0.1:4173/")], { stdio: ["ignore", "ignore", "pipe"] });
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  const timer = setTimeout(() => p.kill("SIGKILL"), limit);
  p.on("exit", (code) => {
    clearTimeout(timer);
    if (code !== 0) failed.push(`${v} / ${t} / ${vp}: ${code === null ? "timed out" : "exit " + code} ${err.trim().split("\n").pop()?.slice(0, 200) ?? ""}`);
    console.error(`${code === 0 ? "ok  " : "FAIL"} view ${v} ${t} ${vp} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    done();
  });
});
const work = async () => { for (let c; (c = cells.shift()); ) await one(c); };
await Promise.all(Array.from({ length: jobs }, work));
const s = writeSummary(out);
console.log(JSON.stringify({ measured: s.cells, missing: s.missing.length, failed }, null, 1));
process.exit(failed.length ? 1 : 0);
