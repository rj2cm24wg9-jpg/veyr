import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { failed } from "../tools/say.mjs";
import { madeBy, packages, versions } from "../tools/toolchain.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/^\uFEFF/, "");
const held = JSON.parse(read("../toolchain.json")), csproj = read("../Veyrmarch/Veyrmarch.csproj");
const want = { "MakePri.exe": { seen: "10.0.22621.5040", hold: 3 } };

test("the held tools are the ones the project and the NuGet list ask for", () => {
  assert.equal(held.sdk, /<TargetPlatformVersion>([^<]+)</.exec(csproj)[1]);
  assert.ok(held.after["MakePri.exe"].seen.startsWith(held.sdk.slice(0, -1)));
  const compiler = Object.keys(JSON.parse(read("../nuget.json"))).find((k) => k.startsWith("microsoft.net.native.compiler/"));
  assert.ok(compiler.includes(`-${held.after["ilc.exe"].seen.split(".")[2]}-`), compiler);
  for (const t of Object.values({ ...held.before, ...held.after })) assert.ok(t.hold >= 2 && t.hold <= t.seen.split(".").length);
  for (const h of Object.values(held.dependencies)) assert.match(h, /^[0-9a-f]{64}$/);
});
test("the same version passes, servicing is noted, another line or nothing is refused by name", () => {
  assert.deepEqual(versions(want, { "MakePri.exe": "10.0.22621.5040" }), { problems: [], notes: [] });
  assert.deepEqual(versions({ MSBuild: { seen: "17.14.60", hold: 2 } }, { MSBuild: "17.14.60.7913" }), { problems: [], notes: [] });
  const later = versions(want, { "MakePri.exe": "10.0.22621.6000" });
  assert.equal(later.problems.length, 0);
  assert.match(later.notes[0], /MakePri\.exe is 10\.0\.22621\.6000.*5040/);
  const [p] = versions(want, { "MakePri.exe": "10.0.26100.1" }).problems;
  assert.match(p.check, /MakePri/); assert.match(p.expected, /10\.0\.22621\.x/); assert.equal(p.actual, "10.0.26100.1"); assert.match(p.fix, /toolchain-seen\.json/);
  assert.equal(versions(want, {}).problems[0].actual, "not found");
});
test("a shipped dependency that is changed, missing or new is refused by name", () => {
  const got = packages({ "a.appx": "1", "b.appx": "2" }, { "a.appx": "9", "c.appx": "3" });
  assert.deepEqual(got.map((p) => [p.check.split(": ")[1], p.expected, p.actual]), [["a.appx", "1", "9"], ["b.appx", "2", "missing"], ["c.appx", "not shipped", "3"]]);
});
test("the versions are read from the manifest Visual Studio writes", () => {
  assert.deepEqual(madeBy('<build:Item Name="ilc.exe" Version="2.2.31116.00 built by: PROJECTNREL" /><build:Item Name="X" Value="1" />'), { "ilc.exe": "2.2.31116.00" });
});
test("a failure says what, expected, found and what to do: in the log, on the run, and on the summary", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "veyr-")), at = join(dir, "s"), out = [];
  t.after(() => rmSync(dir, { recursive: true }));
  failed([{ check: "a: b", expected: "1", actual: "2\n3 100%", fix: "do it" }], { GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: at }, (s) => out.push(s));
  assert.equal(out[0], "FAILED CHECK: a: b\n  expected: 1\n  found:    2\n3 100%\n  to do:    do it");
  assert.equal(out[1], "::error title=a%3A b::expected 1; found 2%0A3 100%25. do it");
  assert.match(readFileSync(at, "utf8"), /### Failed: a: b[^]*2\n3 100%[^]*\*\*To do:\*\* do it/);
});
