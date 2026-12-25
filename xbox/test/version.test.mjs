import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { counted, newer, next } from "../tools/version.mjs";

const real = readFileSync(new URL("../Veyrmarch/Package.appxmanifest", import.meta.url), "utf8");
const record = JSON.parse(readFileSync(new URL("../released.json", import.meta.url), "utf8"));
const released = ["0.1.6.0"];
const at = (v) => real.replace(/(<Identity\b[^>]*\bVersion=")[^"]+/, `$1${v}`);
const manifest = at("0.1.0.0");

test("the next run is above every version handed out, and only the Identity's version changes", () => {
  const out = next(manifest, 7, 1, released);
  assert.equal(out.version, "0.1.7.0");
  assert.equal(out.manifest, manifest.replace('Version="0.1.0.0"', 'Version="0.1.7.0"'));
  assert.match(out.manifest, /MinVersion="10\.0\.17763\.0"/);
});
test("repeating a run makes a new version, below the next run's", () => {
  const again = next(manifest, 7, 2, released).version;
  assert.equal(again, "0.1.7.1");
  assert.ok(newer(again, "0.1.7.0") && newer("0.1.8.0", again));
});
test("a run count that started again is refused, until the minor number is raised", () => {
  assert.throws(() => next(manifest, 1, 1, released), (e) => /0\.1\.6\.0.*0x80073CFB/.test(e.message) && /Raise the minor/.test(e.fix));
  assert.throws(() => next(manifest, 6, 1, released), /not above/);
  assert.equal(next(at("0.2.0.0"), 1, 1, released).version, "0.2.1.0");
});
test("numbers are compared as numbers", () => { assert.ok(newer("0.1.10.0", "0.1.9.0")); assert.ok(!newer("0.1.9.0", "0.1.9.0")); });
test("a manifest or count that cannot make a version is refused", () => {
  for (const f of [() => next("<Package/>", 7, 1, []), () => next(at("0.1.5.0"), 7, 1, []), () => next(manifest, 70000, 1, []), () => next(manifest, NaN, 1, [])]) assert.throws(f);
});
test("each number that is used up is refused with the way out that works for it", () => {
  const says = (f, why, fix) => assert.throws(f, (e) => why.test(e.message) && fix.test(e.fix));
  assert.equal(next(manifest, 65535, 1, released).version, "0.1.65535.0");
  says(() => next(manifest, 65536, 1, released), /run number 65536 is used up/, /Rename .*xbox\.yml.*same commit raise the minor/);
  // renaming alone starts the count below what was handed out; raising the minor alone leaves the run number too high
  says(() => next(manifest, 1, 1, ["0.1.65535.0"]), /not above/, /Raise the minor/);
  says(() => next(at("0.2.0.0"), 65536, 1, ["0.1.65535.0"]), /used up/, /Rename/);
  assert.equal(next(at("0.2.0.0"), 1, 1, ["0.1.65535.0"]).version, "0.2.1.0");
  assert.equal(next(manifest, 7, 65535, released).version, "0.1.7.65534");
  says(() => next(manifest, 7, 65536, released), /update test/, /new run/);
  says(() => next(at("0.65536.0.0"), 7, 1, released), /minor/, /Raise the major/);
  says(() => next(at("0.65535.0.0"), 1, 1, ["0.65535.1.0"]), /not above/, /Raise the major/);
  assert.equal(next(at("1.0.0.0"), 1, 1, ["0.65535.65535.0"]).version, "1.0.1.0");
});
const counts = JSON.parse(readFileSync(new URL("../counts.json", import.meta.url), "utf8"));
test("the workflow that counts this major.minor is the one that always has", () => {
  const dir = new URL("../../.github/workflows/", import.meta.url);
  const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f) && readFileSync(new URL(f, dir), "utf8").includes("tools/version.mjs"));
  const wrong = counted(real, files, counts);
  assert.equal(wrong, null, wrong);
  // history, not a setting: runs 1 to 6 were counted there, and only 0.1.6.0 of them is in released.json
  assert.equal(counts["0.1"], "xbox.yml", "0.1 was counted by xbox.yml: put the line back and raise the minor number instead");
  for (const r of record) assert.ok(counts[r.version.split(".").slice(0, 2).join(".")], `${r.version}: its line in counts.json is gone`);
});
test("a renamed or second workflow is refused until the minor number is raised", () => {
  const was = { 0.1: "xbox.yml" }, raised = at("0.2.0.0");
  // the gap this closes: the version alone looks fine once the new count has passed the last recorded one
  assert.equal(next(manifest, 7, 1, released).version, "0.1.7.0");
  assert.match(counted(manifest, ["console.yml"], was), /reuse numbers.*raise the minor/);
  assert.match(counted(raised, ["console.yml"], was), /add "0\.2": "console\.yml"/);
  assert.equal(counted(raised, ["console.yml"], { ...was, 0.2: "console.yml" }), null);
  assert.equal(counted(manifest, ["xbox.yml"], was), null);
  assert.match(counted(manifest, ["console.yml", "xbox.yml"], was), /Keep one/);
  assert.match(counted(manifest, [], was), /^0 workflows/);
});
test("the name and publisher that installed consoles match updates and saves on are unchanged", () => {
  assert.match(real, /<Identity Name="Veyrmarch\.Shell" Publisher="CN=Veyrmarch" /);
});
test("the record of versions handed out is whole, in order, and one the next build can be checked against", () => {
  record.forEach((r, i) => {
    assert.match(r.version, /^\d+\.\d+\.\d+\.\d+$/);
    assert.match(r.zipSha256, /^[0-9a-f]{64}$/);
    assert.ok(new Date(r.installableUntil) > new Date(r.date), r.version);
    assert.ok(r.commit && r.run && r.date && r.console, r.version);
    assert.ok(r.files[`Veyrmarch_${r.version}_x64.msix`] && Object.values(r.files).every((h) => /^[0-9a-f]{64}$/.test(h)), r.version);
    if (i) assert.ok(newer(r.version, record[i - 1].version), r.version);
  });
  assert.ok(next(real, 65535, 1, record.map((r) => r.version)).version);
});
