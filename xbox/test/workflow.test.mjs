// Rules of .github/workflows/xbox.yml that decide which package people are offered. Read as text: no YAML reader is installed here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const yml = readFileSync(new URL("../../.github/workflows/xbox.yml", import.meta.url), "utf8").replace(/\r/g, "").replace(/^\s*#.*\n/gm, "");
const job = yml.slice(yml.indexOf("\n  package:"));
const steps = job.split(/\n(?=      - )/).slice(1);
const at = (text) => steps.findIndex((s) => s.includes(text));
const offer = at("name: Veyrmarch-Xbox-");

test("the package waits for the controller and tool tests", () => assert.match(job, /^    needs: bridge$/m));
test("a package is offered only after every check, and nothing after it can turn the run red", () => {
  assert.match(steps[offer], /if: success\(\) && github\.event_name != 'pull_request'/);
  assert.match(steps[offer], /if-no-files-found: error/);
  for (const s of ["name: what is inside", "prove.ps1 -Step start", "prove.ps1 -Step update", "check.mjs ship"]) assert.ok(at(s) >= 0 && at(s) < offer, s);
  for (const s of steps.slice(offer + 1)) assert.match(s, /if: failure\(\)|continue-on-error: true/);
});
test("NuGet packages are compared with the list after they are restored and before they are used", () => {
  const build = steps[at("name: build")], order = ["/t:Restore", "tools/nuget.mjs", "GenerateAppxPackageOnBuild"].map((s) => build.indexOf(s));
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2]);
  assert.match(build, /tools\/nuget\.mjs\n\s+if \(\$LASTEXITCODE\) \{ exit 1 \}/);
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
