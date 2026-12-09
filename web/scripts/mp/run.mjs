// Runs MPT-01..22 with four game clients against the local realm and writes mp-report.json.
//   npm run mp:build && npm run mp -- [--out dir] [--only MPT-05,MPT-06] [--long] [--baseline file.md] [--expect scripts/mp/expected.json]
// --long     the specification's own durations (5 min in three zones, 2 min away); the default is a short run for CI
// --baseline writes the Markdown baseline (Docs/perf/MP_BASELINE_<date>.md) from this run
// --expect   exits 1 if a scenario the file lists as passing did not pass (a regression); without it the exit code
//            only says whether the harness itself ran
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { cpus } from "node:os";
import { join } from "node:path";
import { arg } from "../lib/harness.mjs";
import { launch, startStack, waits, WEB } from "./driver.mjs";
import { SCENARIOS } from "./scenarios.mjs";

const out = arg("out", join(WEB, "scripts", "mp", "out"));
mkdirSync(out, { recursive: true });
const only = arg("only", "").split(",").filter(Boolean);
const long = process.argv.includes("--long");
// --deadline <minutes>: scenarios not started by then are reported as not run, so a slow runner cannot overrun the CI limit
const deadline = Number(arg("deadline", 0)) * 60000;
const t0 = Date.now();
const git = (c) => { try { return execSync(c, { cwd: WEB, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; } };
// read before the run: the clients play the build made from this tree
const commit = git("git rev-parse --short HEAD"), dirty = !!git("git status --porcelain -- src server scripts/mp");
const T = () => ((Date.now() - t0) / 1000).toFixed(0).padStart(4) + "s";
const stack = await startStack({ realmPort: Number(arg("realm-port", 8787)), webPort: Number(arg("web-port", 4174)) });
const browser = await launch();
const session = { browser, stack, players: [], renderEvery: Number(arg("render-every", 12)) };
const S = { session, stack, long, extra: [], P: [] };
const results = [];
const SETUP = ["MPT-01", "MPT-02", "MPT-03"];
const counters = () => Object.fromEntries(session.players.map((p) => [p.name, { ...p.msgs, rpcFails: p.rpcFails.length, errors: p.errors.length, runner: p.runnerLog.length }]));

for (const [id, title, fn] of SCENARIOS) {
  if (only.length && !only.includes(id) && !SETUP.includes(id)) continue;
  const r = { id, title, pass: false, checks: [], notes: [], ms: 0, clients: {} };
  if (deadline && Date.now() - t0 > deadline) {
    r.notRun = true;
    r.notes.push(`not run: the ${deadline / 60000} minute deadline had passed`);
    results.push(r);
    console.log(`${T()} ${id} NOT RUN (deadline)`);
    continue;
  }
  S.check = (what, ok, detail = "") => { r.checks.push({ what, ok: !!ok, detail: String(detail) }); console.log(`${T()}   ${ok ? "ok  " : "FAIL"} ${what}${detail ? " — " + detail : ""}`); };
  S.dump = (name, data) => writeFileSync(join(out, name + ".json"), JSON.stringify(data));
  S.note = (text) => { r.notes.push(text); console.log(`${T()}   note ${text}`); };
  console.log(`${T()} ${id} ${title}`);
  await Promise.all(S.P.map((p) => p.clearModals()));
  const c0 = counters(), s0 = Date.now();
  waits.slept = 0; waits.timedOut = [];
  const limit = (long ? 600 : 240) * 1000;
  let timer;
  try {
    await Promise.race([fn(S), new Promise((_, rej) => (timer = setTimeout(() => rej(new Error(`scenario exceeded ${limit / 1000} s`)), limit)))]);
  } catch (e) {
    r.error = String(e?.message ?? e).split("\n")[0];
    S.check("the scenario ran to its end", false, r.error);
  }
  clearTimeout(timer);
  r.ms = Date.now() - s0;
  r.waits = { sleptMs: waits.slept, timedOut: waits.timedOut };
  console.log(`${T()}   waits: slept ${(waits.slept / 1000).toFixed(1)} s; polls that ran out: ${waits.timedOut.map((w) => `${w.at} ${(w.ms / 1000).toFixed(1)} s`).join(", ") || "none"}`);
  const c1 = counters();
  for (const p of session.players) {
    const a = c0[p.name] ?? { out: 0, in: 0, rpcFails: 0, errors: 0, runner: 0 }, b = c1[p.name];
    r.clients[p.name] = { sent: b.out - a.out, received: b.in - a.in, rpcFailures: p.rpcFails.slice(a.rpcFails), runnerChanges: p.runnerLog.slice(a.runner), consoleErrors: p.errors.slice(a.errors) };
  }
  r.pass = r.checks.length > 0 && r.checks.every((c) => c.ok);
  results.push(r);
  console.log(`${T()} ${id} ${r.pass ? "PASS" : "FAIL"} (${(r.ms / 1000).toFixed(1)} s)`);
  if (r.error && SETUP.includes(id)) { console.log("setup failed: stopping"); break; }
}
results.sort((a, b) => a.id.localeCompare(b.id));
const report = {
  when: new Date().toISOString(), commit, dirty, long, seconds: Math.round((Date.now() - t0) / 1000), contexts: 4,
  environment: "L3: local realm (PGlite + relay), one headless Chromium (SwiftShader), render-light mode 1 frame in " + session.renderEvery + `, on a machine with ${cpus().length} CPU cores`,
  passed: results.filter((r) => r.pass).map((r) => r.id), failed: results.filter((r) => !r.pass && !r.notRun).map((r) => r.id), notRun: results.filter((r) => r.notRun).map((r) => r.id),
  sec: S.sec ? Object.fromEntries(Object.entries(S.sec).map(([k, [ok, d, valid = true]]) => [k, { rejected: ok, valid, detail: d }])) : null,
  scenarios: results, clients: session.players.map((p) => p.summary()).concat(S.extra),
};
writeFileSync(join(out, "mp-report.json"), JSON.stringify(report, null, 2));
console.log(`\n${report.passed.length} passed, ${report.failed.length} failed, ${report.notRun.length} not run of ${results.length} in ${report.seconds} s → ${join(out, "mp-report.json")}`);
console.log("passed: " + report.passed.join(" "));
console.log("failed: " + report.failed.join(" "));
if (report.notRun.length) console.log("not run: " + report.notRun.join(" "));

const baseline = arg("baseline", "");
if (baseline) {
  const { markdown } = await import("./baseline.mjs");
  writeFileSync(baseline, markdown(report));
  console.log("baseline written to " + baseline);
}
let code = 0;
const expect = arg("expect", "");
if (expect) {
  const want = JSON.parse(readFileSync(expect, "utf8")).pass;
  const lost = want.filter((id) => results.some((r) => r.id === id && !r.notRun) && !report.passed.includes(id));
  const gained = report.passed.filter((id) => !want.includes(id));
  if (gained.length) console.log("now passing (add to " + expect + "): " + gained.join(" "));
  if (lost.length) { console.log("REGRESSION: expected to pass and did not: " + lost.join(" ")); code = 1; }
}
if (results.length < (only.length ? 1 : SCENARIOS.length)) code = 1;
await browser.close().catch(() => {});
stack.stop();
process.exit(code);
