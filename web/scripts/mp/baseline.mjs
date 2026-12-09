// Turns an mp-report.json into the Markdown baseline (MP-T1). Nothing here is written by hand: every line comes from the run.
const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ISSUES = JSON.parse(readFileSync(new URL("./issues.json", import.meta.url), "utf8"));

/** Adds the issue filed for each failing scenario: a column in the results table and a line under the scenario's heading. Safe to run twice. */
export function linkIssues(md, { repo, issues } = ISSUES) {
  const link = (id) => (issues[id] ? `[#${issues[id]}](${repo}${issues[id]})` : "");
  if (md.includes("| Time | Issue |")) return md;
  return md.split("\n").map((l) => {
    if (l === "| ID | Scenario | Result | Checks passed | Time |") return l + " Issue |";
    if (l === "| --- | --- | --- | --- | --- |") return l + " --- |";
    const row = /^\| (MPT-\d+) \| .* \| \*\*(pass|fail|not run)\*\* \| .* \|$/.exec(l);
    if (row) return `${l} ${row[2] === "fail" ? link(row[1]) : ""} |`;
    const head = /^### (MPT-\d+) .*: fail$/.exec(l);
    if (head && issues[head[1]]) return `${l}\n\nIssue: ${link(head[1])}`;
    return l;
  }).join("\n");
}

// node scripts/mp/baseline.mjs --link <file.md>: adds the issue links to a baseline already filed
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--link") writeFileSync(process.argv[3], linkIssues(readFileSync(process.argv[3], "utf8")));

export function markdown(r) {
  const date = r.when.slice(0, 10);
  const L = [];
  L.push(`# Multiplayer baseline, ${date}`, "");
  L.push(`Task MP-T1. Scenarios MPT-01…MPT-22 of \`Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md\` §3, run by \`web/scripts/mp/run.mjs\` against commit \`${r.commit}\`${r.dirty ? " (with uncommitted changes)" : ""}. Generated from \`mp-report.json\` by \`web/scripts/mp/baseline.mjs\`; do not edit by hand, run it again.`, "");
  L.push(`- **Environment:** ${r.environment}. Four contexts, each with its own device key and character.`);
  L.push(`- **Run:** ${r.long ? "long (the specification's own durations: 5 min in three zones for MPT-11, 2 min away for MPT-22)" : "short (MPT-11 plays 10 s instead of 5 min, MPT-22 waits 5 s instead of 2 min, MPT-16's last player walks in at 22 s instead of 40 s, MPT-17 looks for the bleed-out after 6 s instead of 20 s and waits 8 s instead of 25 s for the wipe to reset the fight, and the waits for a late joiner to change n in MPT-07 and MPT-16 are 4 s instead of 8 s; both are marked failed for that reason alone if nothing else fails)"}; ${r.seconds} s in all.`);
  L.push(`- **Result:** ${r.passed.length} pass, ${r.failed.length} fail${r.notRun?.length ? `, ${r.notRun.length} not run (${r.notRun.join(", ")})` : ""}.`);
  L.push("- **How to read it.** Every pass criterion in the specification is one check, and a scenario passes only when all of its checks pass. A criterion today's code gives no way to observe (a server lease, `n_locked`, a revive pool) is a failed check that says so. Failures are recorded here, not fixed (MP-T1).");
  L.push("- **Evidence label: HEADLESS** (`Docs/perf/README.md` §1). The clients are software-rendered and share one machine, so the time limits here (join, takeover, convergence) are measured under more load than a player's device has; a time-limit failure is a reading to repeat at L4, not a frame-rate claim. Time limits carry 0.5 s of slack for the driver's own polling; the observed time is always printed.");
  L.push("- **Scene setting.** Positions are set with the local realm's `/dev/place` helper and bosses are felled for set-up with realm calls and a weapon from `/dev/give`; where a scenario does that, its notes say so.");
  L.push("- **Repeatability.** The time-limited checks move with the machine: a slower runner fails limits this one meets. The CI gate (`web/scripts/mp/expected.json`) therefore holds only scenarios without tight limits.");
  L.push("- **Layer.** L3 only. Scenarios the specification also lists for L1, L2 or L4 are not covered by this file for those layers.", "");
  L.push("## Results", "", "| ID | Scenario | Result | Checks passed | Time |", "| --- | --- | --- | --- | --- |");
  for (const s of r.scenarios) L.push(`| ${s.id} | ${esc(s.title)} | **${s.notRun ? "not run" : s.pass ? "pass" : "fail"}** | ${s.checks.filter((c) => c.ok).length} of ${s.checks.length} | ${(s.ms / 1000).toFixed(0)} s |`);
  L.push("", `**Failing list:** ${r.failed.join(", ") || "none"}.`, "", `**Passing list:** ${r.passed.join(", ") || "none"}.`, "");
  if (r.sec) {
    L.push("## Security assertions (MPT-20, §4)", "", "Recorded as they stand today. \"Today fails\" is the expected result before Stage A/B.", "", "| Forgery | Today | Observed |", "| --- | --- | --- |");
    for (const [k, v] of Object.entries(r.sec)) L.push(`| ${esc(k)} | ${v.valid === false ? "no reading" : v.rejected ? "rejected" : "**today fails**"} | ${esc(v.detail)} |`);
    L.push("", "Not exercised at L3 by this run: SEC-01 and SEC-15 (need Supabase Realtime: L4), SEC-08, SEC-10, SEC-11, SEC-12, SEC-14, SEC-16, SEC-18 (L1/L2 in the specification). SEC-13 is in MPT-10 and SEC-17 in MPT-16.", "");
  }
  L.push("## Every check", "");
  for (const s of r.scenarios) {
    L.push(`### ${s.id} ${s.title}: ${s.notRun ? "not run" : s.pass ? "pass" : "fail"}`, "");
    L.push("| | Criterion | Observed |", "| --- | --- | --- |");
    for (const c of s.checks) L.push(`| ${c.ok ? "pass" : "**fail**"} | ${esc(c.what)} | ${esc(c.detail)} |`);
    for (const n of s.notes) L.push("", `Note: ${esc(n)}`);
    const fails = Object.entries(s.clients).flatMap(([name, c]) => c.rpcFailures.map((f) => `${name}: ${f.fn} (${f.error})`));
    if (fails.length) L.push("", `Realm calls refused during the scenario: ${esc([...new Set(fails)].slice(0, 8).join("; "))}${fails.length > 8 ? "; …" : ""}`);
    L.push("");
  }
  L.push("## Clients", "", "| Client | Frames sent | Frames received | Realm calls refused | Runner changes | Console errors |", "| --- | --- | --- | --- | --- | --- |");
  for (const c of r.clients) L.push(`| ${c.name} | ${c.msgs.out} | ${c.msgs.in} | ${c.rpcFailures.length} | ${c.runnerChanges.length} | ${c.consoleErrors.length} |`);
  L.push("", "Frames are counted by the driver where each page hands them to its socket. `net()` reports `lease`, `q`, `stale` and `snapAge` as null: today's protocol has none of them.", "");
  return linkIssues(L.join("\n"));
}
