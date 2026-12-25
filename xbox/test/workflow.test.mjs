// Rules of .github/workflows/xbox.yml that decide which package people are offered. Read as text: no YAML reader is installed here.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { START, explain } from "../tools/explain.mjs";

const yml = readFileSync(new URL("../../.github/workflows/xbox.yml", import.meta.url), "utf8").replace(/\r/g, "").replace(/^\s*#.*\n/gm, "");
const job = yml.slice(yml.indexOf("\n  package:"));
const steps = job.split(/\n(?=      - )/).slice(1);
const at = (text) => steps.findIndex((s) => s.includes(text));
const offer = at("name: Veyrmarch-Xbox-");

test("the package waits for the controller and tool tests", () => assert.match(job, /^    needs: bridge$/m));
test("a package is offered only after every check, and nothing after it can turn the run red", () => {
  assert.match(steps[offer], /if: success\(\) && env\.MAKE == 'package' && github\.event_name != 'pull_request'/);
  assert.match(steps[offer], /if-no-files-found: error/);
  for (const s of ["name: what is inside", "prove.ps1 -Step start", "prove.ps1 -Step update", "check.mjs ship"]) assert.ok(at(s) >= 0 && at(s) < offer, s);
  for (const s of steps.slice(offer + 1)) assert.match(s, /if: failure\(\)|continue-on-error: true/);
});
test("build tools, then NuGet packages, are compared with the lists after they are restored and before they are used", () => {
  const build = job, order = ["toolchain.mjs before", "/t:Restore", "tools/nuget.mjs", "GenerateAppxPackageOnBuild", "toolchain.mjs after"].map((s) => build.indexOf(s));
  assert.ok(order[0] > 0 && order.every((n, i) => !i || n > order[i - 1]), String(order));
  for (const s of ["nuget\\.mjs", "toolchain\\.mjs before", "toolchain\\.mjs after inside ship", "check\\.mjs ship"]) assert.match(build, new RegExp(`tools/${s}\\n\\s+if \\(\\$LASTEXITCODE\\) \\{ exit 1 \\}`));
});
test("a failed package says so in its name, and a pull request offers none", () => {
  const packages = steps.filter((s) => /path: ship$/m.test(s));
  assert.equal(packages.length, 2);
  for (const s of packages) assert.match(s, /github\.event_name != 'pull_request'/);
  assert.match(packages[1], /if: failure\(\)[^]*name: failed-do-not-install-/);
});
test("every step that runs something ends by itself, inside the job's own limit", () => {
  const limit = (s) => Number(/^\s+timeout-minutes: (\d+)$/m.exec(s)?.[1]);
  const runs = steps.filter((s) => /\brun: /.test(s));
  for (const s of runs) assert.ok(limit(s) > 0, s.split("\n")[0]);
  assert.ok(runs.reduce((n, s) => n + limit(s), 0) < limit(job.slice(0, job.indexOf("steps:"))));
});
test("nothing is taken from a cache, a secret, or an action that can change under its name", () => {
  assert.doesNotMatch(yml, /actions\/cache|^\s*cache:|secrets\.|pull_request_target|workflow_run/m);
  assert.match(yml, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(yml, /: write/);
  const uses = [...yml.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 6);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/);
  assert.equal(yml.match(/actions\/checkout@/g).length, yml.match(/persist-credentials: false/g).length);
});
test("every step that can stop the package has a name and a place to start, and no check fails with a bare throw", () => {
  const ids = [...job.matchAll(/^        id: (\w+)$/gm)].map((m) => m[1]);
  assert.deepEqual(ids.sort(), Object.keys(START).sort());
  for (const s of steps.slice(0, offer).filter((s) => /\brun: /.test(s) && !/if: env\.MAKE != 'package'/.test(s))) assert.match(s, /^        id: /m, s.split("\n")[0]);
  assert.doesNotMatch(yml, /\bthrow\b/);
  for (const [f, s] of Object.entries(scripts)) if (f !== "say.ps1") assert.doesNotMatch(s, /^[^#\n]*\bthrow\b/m, f);
  assert.match(steps[at("explain.mjs")], /if: failure\(\)/);
});
const scripts = Object.fromEntries(readdirSync(new URL("../tools/", import.meta.url)).filter((f) => f.endsWith(".ps1")).map((f) => [f, readFileSync(new URL(`../tools/${f}`, import.meta.url), "utf8")]));
test("no package is made unless run.json says so, and everything is rehearsed before the build", () => {
  assert.match(JSON.parse(readFileSync(new URL("../run.json", import.meta.url), "utf8")).make, /^(preflight|package)$/);
  const build = steps.findIndex((s) => /^        id: build$/m.test(s));
  for (const s of ["id: rehearse", "preflight.ps1 -Install", "toolchain.mjs before"]) assert.ok(at(s) > 0 && at(s) < build, s);
  for (const s of steps.slice(build, offer + 1).filter((s) => /^        id: /m.test(s))) assert.match(s, /^        if: .*env\.MAKE == 'package'/m, s.split("\n")[0]);
  assert.ok(steps.slice(build, offer).filter((s) => /\brun: /.test(s)).every((s) => /^        id: /m.test(s)));
});
test("one place signs, its key cannot be exported or left behind, and ship appears only when finished", () => {
  const all = yml + Object.values(scripts).join("\n");
  assert.equal(all.match(/New-SelfSignedCertificate -/g).length, 1);
  assert.match(scripts["package.ps1"], /-KeyExportPolicy NonExportable[^]*finally \{ if \(\$cert\) \{ Remove-Item [^\n]*-DeleteKey/);
  assert.doesNotMatch(all, /Export-PfxCertificate|\.pfx['"]? *-|signtool[^\n]*\/f /);
  const s = scripts["sign.ps1"];
  assert.ok(s.indexOf("Set-Trust") < s.indexOf("Rename-Item $making ship") && s.indexOf("SHA256SUMS.txt") < s.indexOf("Rename-Item $making ship"));
});
test("the scripts are plain ASCII: Windows PowerShell 5.1 reads anything else wrongly", () => {
  for (const [f, s] of Object.entries(scripts)) assert.match(s, /^[\x00-\x7F]*$/, f);
  for (const s of steps.filter((s) => /shell: powershell/.test(s))) assert.doesNotMatch(s, />> \$env:GITHUB/, "5.1 writes UTF-16 there");
});
test("the tools used are the held SDK's, never the newest on the machine", () => {
  const all = yml + Object.values(scripts).join("\n");
  assert.doesNotMatch(all, /Windows Kits/);
  assert.match(all, /\$env:KIT/);
});
test("the summary names the first step that failed, and a machine that never started", () => {
  assert.match(explain({ version: { outcome: "success" }, tools: { outcome: "failure" }, start: { outcome: "skipped" } }), /Stopped at: tools[^]*other build tools/);
  assert.match(explain({}), /before any of its own steps/);
});
