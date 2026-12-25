// node --test xbox/validate/validate-package.test.mjs   (needs openssl for the throwaway certificate)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkReport, checkReportFile, checkShip, describe, EXPECT, versionAtLeast, zipEntries } from "./validate-package.mjs";

/** A stored (uncompressed) zip, plain or with a zip64 directory as makeappx writes. */
function zip(entries, zip64 = false) {
  const local = [], central = [];
  let at = 0;
  for (const [name, content] of Object.entries(entries)) {
    const n = Buffer.from(name), data = Buffer.from(content);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(n.length, 26);
    const x = Buffer.alloc(zip64 ? 28 : 0);
    if (zip64) { x.writeUInt16LE(1, 0); x.writeUInt16LE(24, 2); [data.length, data.length, at].forEach((v, i) => x.writeBigUInt64LE(BigInt(v), 4 + i * 8)); }
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(n.length, 28); c.writeUInt16LE(x.length, 30);
    for (const [off, v] of [[20, data.length], [24, data.length], [42, at]]) c.writeUInt32LE(zip64 ? 0xffffffff : v, off);
    local.push(l, n, data);
    central.push(c, n, x);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central), count = Object.keys(entries).length, tail = [];
  if (zip64) {
    const r = Buffer.alloc(56), loc = Buffer.alloc(20);
    r.writeUInt32LE(0x06064b50, 0); r.writeBigUInt64LE(BigInt(count), 32); r.writeBigUInt64LE(BigInt(at), 48);
    loc.writeUInt32LE(0x07064b50, 0); loc.writeBigUInt64LE(BigInt(at + dir.length), 8);
    tail.push(r, loc);
  }
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(zip64 ? 0xffff : count, 10); e.writeUInt32LE(zip64 ? 0xffffffff : at, 16);
  return Buffer.concat([...local, dir, ...tail, e]);
}

const root = mkdtempSync(join(tmpdir(), "veyr-xbox-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=Veyrmarch", "-days", "30", "-addext", "extendedKeyUsage=codeSigning",
  "-keyout", join(root, "throwaway.key"), "-outform", "DER", "-out", join(root, "v.cer")], { stdio: "ignore" });
const cer = readFileSync(join(root, "v.cer"));
const DEPS = EXPECT.dependencies;
const needs = (names) => names.map((d) => `<PackageDependency Name="${d}" MinVersion="14.0.30000.0" />`).join("");
const xml = ({ name = "Veyrmarch.Shell", arch = "x64", version = "0.1.7.0", caps = '<Capability Name="internetClient" />', deps = needs(DEPS) } = {}) =>
  `<Package><Identity Name="${name}" Publisher="CN=Veyrmarch" Version="${version}" ProcessorArchitecture="${arch}" /><Dependencies><TargetDeviceFamily Name="Windows.Universal" />${deps}</Dependencies><!-- <Capability Name="no" /> --><Capabilities>${caps}</Capabilities></Package>`;

let n = 0;
function ship({ app = {}, extra = {}, dep = "14.0.33519.0", loose = {} } = {}) {
  const dir = join(root, `ship${n++}`);
  mkdirSync(dir);
  const png = Buffer.from("\x89PNG....", "latin1");
  writeFileSync(join(dir, "Veyrmarch_0.1.7.0_x64.msix"), zip({
    "AppxManifest.xml": xml(app), "Veyrmarch.exe": "MZ", "resources.pri": "pri", "Bridge/bridge.js": "1", "Bridge/diag.js": "1",
    ...Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`Assets/a${i}.png`, png])),
    "AppxSignature.p7x": Buffer.concat([Buffer.from("PKCX"), cer]), ...extra,
  }, true));
  for (const d of DEPS) {
    const version = d === "Microsoft.VCLibs.140.00" ? dep : "14.0.33519.0";
    if (version) writeFileSync(join(dir, `${d}.appx`), zip({ "AppxManifest.xml": xml({ name: d, version, deps: "" }) }));
  }
  writeFileSync(join(dir, "v.cer"), cer);
  for (const [f, c] of Object.entries(loose)) writeFileSync(join(dir, f), c);
  return dir;
}
const failed = (dir) => checkShip(dir).filter((r) => !r.ok).map((r) => r.name);

test("reads plain and zip64 archives", () => {
  for (const z64 of [false, true]) assert.equal(zipEntries(zip({ a: "one", "b%20c": "two" }, z64))[1].data().toString(), "two");
});
test("a good package passes every check", () => assert.deepEqual(failed(ship()), []));
test("catches each fault", () => {
  const cases = [
    [{ app: { arch: "arm64" } }, /x64$/],
    [{ app: { caps: '<Capability Name="internetClient" /><rescap:Capability Name="runFullTrust" />' } }, /capabilities/],
    [{ dep: null }, /VCLibs/],
    [{ dep: "14.0.20000.0" }, /VCLibs/],
    [{ extra: { "Veyrmarch.exe": Buffer.from("MZ sb_secret_abc123", "utf16le") } }, /secrets/],
    [{ loose: { "signing.pfx": "x" } }, /private key/],
    [{ extra: { "AppxSignature.p7x": "PKCXother" } }, /signed the package/],
    [{ extra: { "Assets/a1.png": "version https://git-lfs.github.com/spec/v1" } }, /PNG/],
    [{ app: { name: "Other.App" } }, /one Veyrmarch/],
    [{ app: { deps: needs(DEPS.slice(1)) } }, /five expected/],
  ];
  for (const [change, expected] of cases) assert.match(failed(ship(change)).join(), expected);
});
test("versions compare by number", () => { assert.ok(versionAtLeast("2.2.10.0", "2.2.9.0")); assert.ok(!versionAtLeast("2.2.9.0", "2.2.10.0")); });
test("console report: app type and software drawing fail", () => {
  const good = { memory: { limit: 5120 }, report: { model: "Xbox Series X", verdict: "GPU", platform: "xbox" } };
  assert.ok(checkReport(good).every((r) => r.ok));
  assert.equal(checkReport({ memory: { limit: 1024 }, report: { ...good.report, verdict: "SOFTWARE" } }).filter((r) => !r.ok).length, 2);
});

test("an update must keep name and publisher and go up in version", () => {
  const installed = describe(ship());
  const run = (change, other = installed, sameCert = false) => checkShip(ship(change), { installed: other, sameCert });
  const bad = (r) => r.filter((x) => !x.ok).map((x) => x.name).join();
  assert.equal(bad(run({})), "", "the installed build itself passes");
  assert.equal(bad(run({ app: { version: "0.1.10.0" } }, { ...installed, version: "0.1.9.0" })), "");
  assert.match(bad(run({ app: { version: "0.1.6.0" } })), /version is above/);
  assert.match(bad(run({}, { ...installed, thumbprint: "00" })), /version is above/, "same version, another build");
  assert.match(bad(run({}, { ...installed, publisher: "CN=Other" })), /name and publisher/);
});
test("a changed certificate is noted, and fails only when asked", () => {
  const installed = { ...describe(ship()), version: "0.1.1.0", thumbprint: "00" };
  const cert = (sameCert) => checkShip(ship(), { installed, sameCert }).find((r) => r.name === "signing certificate thumbprint");
  assert.deepEqual([cert(false).ok, cert(false).warn], [true, true]);
  assert.equal(cert(true).ok, false);
});
test("renderer.json must be there, whole, and from the new build", () => {
  const dir = mkdtempSync(join(root, "report-"));
  const bad = () => checkReportFile(dir, "0.1.7.0").filter((r) => !r.ok).map((r) => r.name).join();
  assert.match(bad(), /is there and readable/);
  writeFileSync(join(dir, "renderer.json"), '{"at":');
  assert.match(bad(), /is there and readable/);
  const report = { shell: "0.1.6.0", model: "Xbox Series X", verdict: "GPU", platform: "xbox" };
  writeFileSync(join(dir, "renderer.json"), "\uFEFF" + JSON.stringify({ memory: { limit: 5120 }, report }));
  assert.equal(bad(), "report is from the build just installed");
});
