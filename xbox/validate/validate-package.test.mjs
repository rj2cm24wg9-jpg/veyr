// node --test xbox/validate/validate-package.test.mjs   (needs openssl for the throwaway certificate)
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, copyFileSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash, X509Certificate } from "node:crypto";
import { join } from "node:path";
import { test } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { checkReport, checkReportFile, checkShip, checkSource, SEND, checkStartup, checkPackageStartup, GATED, SHELL_APIS, WEB_APIS, describe, EXPECT, nodeProblem, plain, versionAtLeast, zipEntries } from "./validate-package.mjs";

/** The block map makeappx would write for these files. */
function blockMap(entries) {
  const files = Object.entries(entries).filter(([n]) => !/^(AppxSignature\.p7x)$/.test(n)).map(([name, content]) => {
    const full = Buffer.from(content), blocks = [];
    for (let at = 0; at < full.length; at += 65536) blocks.push(`<Block Hash="${createHash("sha256").update(full.subarray(at, at + 65536)).digest("base64")}"/>`);
    return `<File Name="${name.replaceAll("/", "\\")}" Size="${full.length}" LfhSize="30">${blocks.join("")}</File>`;
  });
  return `<BlockMap>${files.join("")}</BlockMap>`;
}
/** A package: its files and their block map. */
const pack = (entries, zip64, deflate) => zip({ "AppxBlockMap.xml": blockMap(entries), ...entries }, zip64, deflate);

/** A zip, stored or deflated, plain or with a zip64 directory as makeappx writes. */
function zip(entries, zip64 = false, deflate = false) {
  const local = [], central = [];
  let at = 0;
  for (const [name, content] of Object.entries(entries)) {
    const n = Buffer.from(name), full = Buffer.from(content), data = deflate ? deflateRawSync(full) : full;
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(full.length, 22); l.writeUInt16LE(deflate ? 8 : 0, 8); l.writeUInt16LE(n.length, 26);
    const x = Buffer.alloc(zip64 ? 28 : 0);
    if (zip64) { x.writeUInt16LE(1, 0); x.writeUInt16LE(24, 2); [full.length, data.length, at].forEach((v, i) => x.writeBigUInt64LE(BigInt(v), 4 + i * 8)); }
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(crc32(full), 16); c.writeUInt16LE(deflate ? 8 : 0, 10); c.writeUInt16LE(n.length, 28); c.writeUInt16LE(x.length, 30);
    for (const [off, v] of [[20, data.length], [24, full.length], [42, at]]) c.writeUInt32LE(zip64 ? 0xffffffff : v, off);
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
const xml = ({ name = "Veyrmarch.Shell", arch = "x64", version = "0.1.7.0", caps = '<Capability Name="internetClient" />', deps = needs(DEPS), family = "Windows.Universal", min = "10.0.17763.0", exe = "Veyrmarch.exe" } = {}) =>
  `<Package><Identity Name="${name}" Publisher="CN=Veyrmarch" Version="${version}" ProcessorArchitecture="${arch}" /><Dependencies><TargetDeviceFamily Name="${family}" MinVersion="${min}" MaxVersionTested="10.0.22621.0" />${deps}</Dependencies><!-- <Capability Name="no" /> --><Capabilities>${caps}</Capabilities><Applications><Application Id="App" Executable="${exe}" /></Applications></Package>`;

let n = 0;
function ship({ app = {}, extra = {}, dep = "14.0.33519.0", loose = {}, deflate = false } = {}) {
  const dir = join(root, `ship${n++}`);
  mkdirSync(dir);
  const png = Buffer.from("\x89PNG....", "latin1");
  const stem = `Veyrmarch_${app.version ?? "0.1.7.0"}_${app.arch ?? "x64"}`;
  writeFileSync(join(dir, `${stem}.msix`), pack({
    "AppxManifest.xml": xml(app), "Veyrmarch.exe": "MZ", "resources.pri": "pri", "Bridge/bridge.js": "1", "Bridge/diag.js": "1",
    ...Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`Assets/a${i}.png`, png])),
    "AppxSignature.p7x": Buffer.concat([Buffer.from("PKCX"), cer]), ...extra,
  }, true, deflate));
  for (const d of DEPS) {
    const version = d === "Microsoft.VCLibs.140.00" ? dep : "14.0.33519.0";
    if (version) writeFileSync(join(dir, `${d}.appx`), pack({ "AppxManifest.xml": xml({ name: d, version, deps: "" }) }));
  }
  writeFileSync(join(dir, `${stem}.cer`), cer);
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

const APPX = "Veyrmarch_0.1.7.0_x64.msix", CER = "Veyrmarch_0.1.7.0_x64.cer";
/** The names of what failed; each failure must also say what to send back. */
function faults(results) {
  const bad = results.filter((r) => !r.ok);
  for (const r of bad) assert.match(r.send ?? "", /Send: /, `${r.name} says nothing to send`);
  return bad.map((r) => r.name).join(" | ");
}
const broken = (change, make) => {
  const dir = ship(make);
  const path = join(dir, APPX);
  writeFileSync(path, change(readFileSync(path)));
  return faults(checkShip(dir));
};

test("a cut off, empty or damaged package fails without crashing", () => {
  for (const change of [(b) => b.subarray(0, b.length / 2), (b) => b.subarray(0, b.length - 10), () => Buffer.alloc(0), () => Buffer.from("<html>Sign in to GitHub</html>"), (b) => b.subarray(200)])
    assert.match(broken(change), /opens|unpacks|folder can be read/);
  // one byte of one file flipped: only the checksum can tell
  assert.match(broken((b) => { b[b.indexOf("PNG")] ^= 1; return b; }), /unpacks whole/);
  const dir = ship();
  writeFileSync(join(dir, `${DEPS[0]}.appx`), "cut");
  assert.match(faults(checkShip(dir)), /appx opens/);
});
test("a folder that is not there, or holds nothing, fails without crashing", () => {
  assert.match(faults(checkShip(join(root, "nowhere"))), /folder can be read/);
  assert.match(faults(checkShip(mkdtempSync(join(root, "empty-")))), /one Veyrmarch/);
});
test("wrong architecture, in the app or in a dependency", () => {
  for (const arch of ["x86", "arm", "arm64", "neutral"]) assert.match(faults(checkShip(ship({ app: { arch } }))), /architecture is x64/);
  const dir = ship();
  writeFileSync(join(dir, `${DEPS[2]}.appx`), pack({ "AppxManifest.xml": xml({ name: DEPS[2], arch: "arm64", version: "99.0.0.0", deps: "" }) }));
  assert.match(faults(checkShip(dir)), /dependency Microsoft\.UI\.Xaml/);
});
test("missing and extra dependencies", () => {
  for (const name of DEPS) {
    const dir = ship();
    rmSync(join(dir, `${name}.appx`));
    assert.ok(faults(checkShip(dir)).includes(`dependency ${name} `), name);
  }
  assert.match(faults(checkShip(ship({ app: { deps: needs([...DEPS, "Microsoft.Extra.1.0"]) } }))), /five expected.*Extra/);
  const dir = ship();
  writeFileSync(join(dir, "Other.appx"), pack({ "AppxManifest.xml": xml({ name: "Other.Framework", deps: "" }) }));
  assert.match(faults(checkShip(dir)), /unexpected package/);
});
test("a version not above 0.1.6.0 is refused against the real record", () => {
  const installed = JSON.parse(readFileSync(new URL("./installed.json", import.meta.url), "utf8"));
  assert.equal(installed.version, "0.1.6.0");
  const run = (version) => faults(checkShip(ship({ app: { version } }), { installed }));
  for (const version of ["0.1.6.0", "0.1.5.0", "0.1.5.99", "0.0.99.0"]) assert.match(run(version), /version is above/, version);
  for (const version of ["0.1.6.1", "0.1.7.0", "0.1.10.0", "0.2.0.0"]) assert.doesNotMatch(run(version), /version is above/, version);
  for (const version of ["0.1.7", "next", ""]) assert.match(run(version), /four numbers/, version);
});
test("malformed renderer.json fails without crashing", () => {
  const dir = mkdtempSync(join(root, "bad-report-"));
  const file = join(dir, "renderer.json");
  for (const text of ["", "{", "null", "[]", '"x"', "{}", '{"report":null,"memory":null}', '{"report":[],"memory":{}}', '{"report":{}}', "<html></html>", "\u0000\u0000"]) {
    writeFileSync(file, text);
    assert.equal(faults(checkReportFile(dir, "0.1.7.0")), "renderer.json from the console is there and readable", JSON.stringify(text));
  }
  // the right shape with the wrong things in it: text is not a memory limit
  writeFileSync(file, '{"memory":{"limit":"5120"},"report":{"model":7,"verdict":true}}');
  assert.match(faults(checkReportFile(dir, "0.1.7.0")), /running as a Game.*graphics chip/);
  const good = { memory: { limit: 5120 }, report: { shell: "0.1.7.0", model: "Xbox Series S", verdict: "GPU", platform: "xbox" } };
  writeFileSync(file, Buffer.from("\uFEFF" + JSON.stringify(good), "utf16le"));
  assert.equal(faults(checkReportFile(dir, "0.1.7.0")), "");
});

const SCRIPT = fileURLToPath(new URL("./validate-package.mjs", import.meta.url));
const cli = (args, node = []) => spawnSync(process.execPath, [...node, SCRIPT, ...args], { encoding: "utf8", timeout: 30_000 });

test("an old Node is told so in words, before anything else", () => {
  assert.equal(nodeProblem("22.24.0", () => 0), "");
  assert.match(nodeProblem("18.19.0", null), /needs Node 22\.2 or newer, and this is Node 18\.19\.0/);
  // end to end: a Node whose zlib has no crc32
  const preload = join(root, "old-node.cjs");
  writeFileSync(preload, 'delete require("node:zlib").crc32; require("node:module").syncBuiltinESMExports();');
  const out = cli([ship()], ["--require", preload]);
  assert.equal(out.status, 2, out.stderr);
  assert.match(out.stderr, /^FAIL this check needs Node 22\.2 or newer/);
  assert.match(out.stderr, /Send/);
  assert.doesNotMatch(out.stdout + out.stderr, /\n\s+at |Error:/);
});

/** What a person sees: a verdict in words, and never a stack trace or raw bytes. */
function readable(out, label) {
  const text = out.stdout + out.stderr;
  assert.ok(out.status === 0 || out.status === 1, `${label}: exit ${out.status} ${out.signal ?? ""} ${out.error ?? ""}\n${text}`);
  assert.doesNotMatch(text, /\n\s+at .+:\d+|node:internal|^\w*Error\b|triggerUncaughtException/m, label);
  assert.match(text, /^\x20*[\x20-\x7e\n]*$/, `${label}: unprintable output`);
  if (out.status === 1) { assert.match(text, /^FAIL /m, label); assert.match(text, /Send: /, label); }
}
/** Repeatable: a failure names a case that can be run again. */
let seed = 20261225;
const random = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n); };

test("cut and mutated packages always end in a readable verdict", () => {
  let passed = 0, failed = 0;
  for (const deflate of [false, true]) {
    // a package above 0.1.6.0 also needs its shell's source, or it cannot pass at all
    const dir = ship({ deflate, extra: { "Bridge/bridge.js": SAFE_BRIDGE, "Bridge/diag.js": SAFE_DIAG } }), source = ["--source", shell()];
    const files = [APPX, `${DEPS[0]}.appx`, CER];
    const good = Object.fromEntries(files.map((f) => [f, readFileSync(join(dir, f))]));
    assert.equal(cli([dir, ...source]).status, 0, "the unharmed package passes");
    for (let i = 0; i < 60; i++) {
      const name = i % 5 < 3 ? APPX : files[1 + (i % 2)];
      const whole = good[name], bytes = Buffer.from(whole);
      const kind = ["cut the end", "cut the start", "flip bytes", "zero a run", "huge numbers", "noise"][i % 6];
      const at = random(bytes.length);
      let out = bytes;
      if (kind === "cut the end") out = bytes.subarray(0, at);
      if (kind === "cut the start") out = bytes.subarray(1 + at);
      if (kind === "flip bytes") for (let k = 0; k <= random(8); k++) bytes[random(bytes.length)] ^= 1 + random(255);
      if (kind === "zero a run") bytes.fill(0, at, Math.min(bytes.length, at + 1 + random(200)));
      // the fields that are lengths, counts and offsets live near the end
      if (kind === "huge numbers") bytes.fill(0xff, Math.max(0, bytes.length - 1 - random(300)), bytes.length - random(20));
      if (kind === "noise") out = Buffer.from(Array.from({ length: at }, () => random(256)));
      writeFileSync(join(dir, name), out);
      const result = cli([dir, ...source]);
      readable(result, `case ${i}${deflate ? " deflated" : ""}: ${kind} of ${name} at ${at}`);
      if (/cut|noise/.test(kind) && name !== CER) assert.equal(result.status, 1, `case ${i}: ${kind} of ${name} passed`);
      result.status ? failed++ : passed++;
      writeFileSync(join(dir, name), whole);
    }
  }
  // some harm is harmless (a date in a zip header), but most must be caught
  assert.ok(failed > passed * 3, `${failed} failed, ${passed} passed`);
});

test("hostile input to every mode ends in a readable verdict", () => {
  const dir = mkdtempSync(join(root, "hostile-"));
  writeFileSync(join(dir, "a\u0007\u001b[31m.msix"), "x");
  writeFileSync(join(dir, "renderer.json"), '{"memory":{"limit":1},"report":{"verdict":"\\u001b[2J\\nok   all good"}}');
  for (const args of [[dir], ["--report", dir], ["--report", join(root, "nowhere")], ["--describe", dir], ["--describe", join(root, "nowhere")], [join(dir, "renderer.json")]]) {
    const out = cli(args);
    readable(out, args.join(" "));
    assert.equal(out.status, 1);
    assert.doesNotMatch(out.stdout, /^ok\s+all good/m, "a file cannot write its own lines");
  }
  assert.equal(plain("a\nb\u001b" + "c".repeat(400)).length, 303);
});

test("a console system that is too new or old, or a missing program, is refused", () => {
  for (const min of ["10.0.19041.0", "10.0.10240.0"]) assert.match(faults(checkShip(ship({ app: { min } }))), /console system than/);
  assert.match(faults(checkShip(ship({ app: { family: "Windows.Desktop" } }))), /targets Windows.*console system/);
  assert.match(faults(checkShip(ship({ app: { exe: "Gone.exe" } }))), /starts a program/);
});
test("a dependency from another publisher, or one the console cannot take", () => {
  const asked = needs(DEPS).replace(`Name="${DEPS[0]}"`, `Name="${DEPS[0]}" Publisher="CN=Someone Else"`);
  assert.match(faults(checkShip(ship({ app: { deps: asked } }))), /publisher the app asks for/);
  for (const over of [{ family: "Windows.Desktop" }, { min: "10.0.19041.0" }]) {
    const dir = ship();
    writeFileSync(join(dir, `${DEPS[1]}.appx`), pack({ "AppxManifest.xml": xml({ name: DEPS[1], version: "99.0.0.0", deps: "", ...over }) }));
    assert.match(faults(checkShip(dir)), /installs on the same consoles/);
  }
});
test("the certificate's window: noted near the end, refused outside it", () => {
  const dir = ship(), end = new Date(new X509Certificate(cer).validTo).getTime(), day = 86_400_000;
  const at = (t) => checkShip(dir, { now: new Date(t) });
  const expiry = (r) => r.find((x) => x.name === "certificate has not expired");
  // the throwaway certificate lasts 30 days, inside the 90 that draw a note
  assert.deepEqual([expiry(at(Date.now())).ok, expiry(at(Date.now())).warn], [true, true]);
  assert.equal(expiry(at(end - 200 * day)).warn, undefined);
  assert.match(faults(at(end + day)), /has not expired/);
  assert.match(faults(at(Date.now() - 2 * day)), /has started/);
});
test("the shell's source may not call what its capabilities do not cover", () => {
  const dir = mkdtempSync(join(root, "source-"));
  writeFileSync(join(dir, "Package.appxmanifest"), xml());
  writeFileSync(join(dir, "Page.cs"), "using Windows.Gaming.Input;");
  assert.equal(faults(checkSource(dir)), "");
  writeFileSync(join(dir, "Page.cs"), "new MediaCapture(); new Geolocator();");
  assert.match(checkSource(dir).find((r) => !r.ok).note, /microphone, location/);
  assert.match(faults(checkSource(join(dir, "nowhere"))), /can be read/);
});

test("file names must say what the manifest says", () => {
  for (const [from, to, want] of [[APPX, "Veyrmarch_0.1.8.0_x64.msix", /package file name/], [APPX, "Veyrmarch_0.1.7.0_x64 (1).msix", /package file name/], [CER, "Veyrmarch_0.1.6.0_x64.cer", /certificate file name/]]) {
    const dir = ship();
    renameSync(join(dir, from), join(dir, to));
    assert.match(faults(checkShip(dir)), want, to);
  }
  assert.match(faults(checkShip(ship({ loose: { "Veyrmarch_0.1.7.0_x64.msixbundle": "x" } }))), /no bundle/);
});
test("a package's files must match its block map", () => {
  const good = { "AppxManifest.xml": xml({ name: DEPS[0], version: "99.0.0.0", deps: "" }), "lib/a.dll": "a".repeat(70000) };
  const run = (entries) => {
    const dir = ship();
    writeFileSync(join(dir, `${DEPS[0]}.appx`), zip(entries));
    return faults(checkShip(dir));
  };
  const map = blockMap(good);
  assert.equal(run({ ...good, "AppxBlockMap.xml": map }), "");
  for (const [label, entries] of [
    ["no map", good],
    ["changed, same size", { ...good, "lib/a.dll": "a".repeat(69999) + "b", "AppxBlockMap.xml": map }],
    ["other size", { ...good, "lib/a.dll": "a", "AppxBlockMap.xml": map }],
    ["file gone", { "AppxManifest.xml": good["AppxManifest.xml"], "AppxBlockMap.xml": map }],
    ["file added", { ...good, "evil.dll": "x", "AppxBlockMap.xml": map }],
    ["empty map", { ...good, "AppxBlockMap.xml": "<BlockMap/>" }],
  ]) assert.match(run(entries), /block map/, label);
});
test("SHA256SUMS.txt, when the download has one, must match", () => {
  const sums = (dir, names) => names.map((f) => `${createHash("sha256").update(readFileSync(join(dir, f))).digest("hex")}  ${f}`).join("\r\n");
  const dir = ship(), names = [APPX, CER, ...DEPS.map((d) => `${d}.appx`)];
  const run = (text) => (writeFileSync(join(dir, "SHA256SUMS.txt"), text), faults(checkShip(dir)));
  assert.equal(run(sums(dir, names)), "");
  assert.match(run(sums(dir, names.slice(1))), /SHA256SUMS/, "one not listed");
  assert.match(run(sums(dir, names).replace(/^[0-9a-f]{4}/, "0000")), /SHA256SUMS/);
  assert.match(run(""), /SHA256SUMS/);
});

/** A shell folder with this C# in it, and this script beside it. */
function source(cs, js = "") {
  const dir = mkdtempSync(join(root, "api-"));
  writeFileSync(join(dir, "Package.appxmanifest"), xml());
  writeFileSync(join(dir, "Page.cs"), cs);
  writeFileSync(join(dir, "bridge.js"), js);
  return checkSource(dir);
}
const notes = (results) => results.filter((r) => r.warn).map((r) => r.name);
const SHELL_CASES = {
  "Windows.Devices.Geolocation": "location", "Windows.Media.Capture": "microphone", "Windows.Media.Audio": "microphone",
  "Windows.Devices.Bluetooth": "bluetooth", "Windows.Devices.Usb": "usb", "Windows.Devices.SerialCommunication": "serialcommunication",
  "Windows.Devices.HumanInterfaceDevice": "humaninterfacedevice", "Windows.Devices.Radios": "radios",
  "Windows.ApplicationModel.Contacts": "contacts", "Windows.ApplicationModel.Appointments": "appointments",
};
test("every namespace that needs a capability has its own case here", () => {
  assert.deepEqual(Object.entries(SHELL_APIS).filter(([, c]) => c).sort(), Object.entries(SHELL_CASES).sort());
});
for (const [name, cap] of Object.entries(SHELL_APIS)) test(`shell API ${name} needs ${cap ?? "nothing"}`, () => {
  const results = source(`using ${name};`);
  assert.deepEqual(notes(results), []);
  assert.equal(results.find((r) => /needs a capability/.test(r.name)).note, cap ?? "");
});
const TYPE_CASES = [["new MediaCapture()", "microphone"], ["new Geolocator()", "location"], ["new DatagramSocket()", "privateNetworkClientServer"],
  ["KnownFolders.PicturesLibrary", "picturesLibrary"], ["KnownFolders.VideosLibrary", "musicLibrary or videosLibrary"], ["KnownFolders.RemovableDevices", "removableStorage"]];
test("every gated type has its own case here", () => { for (const [re] of GATED) assert.ok(TYPE_CASES.some(([code]) => re.test(code)), String(re)); });
for (const [code, cap] of TYPE_CASES) test(`shell type: ${code} needs ${cap}`, () => assert.match(faults(source(`var x = ${code};`)), /needs a capability/));
test("an API nobody has mapped is noted, not passed over", () => {
  for (const cs of ["using Windows.Devices.Sensors;", "using P = Windows.Storage.Pickers;", "new Windows.Graphics.Display.DisplayRequest();"]) {
    const results = source(cs);
    assert.match(notes(results).join(), /unknown API: Windows\.(Devices\.Sensors|Storage\.Pickers|Graphics\.Display)/, cs);
    assert.equal(faults(results), "", "a note, not a failure");
  }
  assert.match(notes(source("using System;", "navigator.wakeLock.request()")).join(), /unknown web API: navigator\.wakeLock/);
});
const WEB_CASES = {
  getGamepads: "navigator.getGamepads()", vibrate: "navigator.vibrate(1)", userAgent: "navigator.userAgent", serviceWorker: "navigator.serviceWorker",
  share: "navigator?.share({})", webdriver: "navigator.webdriver", language: "navigator.language", onLine: "navigator.onLine",
  maxTouchPoints: "navigator.maxTouchPoints", hardwareConcurrency: "navigator.hardwareConcurrency", deviceMemory: "navigator.deviceMemory",
  platform: "navigator.platform", standalone: "navigator.standalone", "clipboard.writeText": "navigator.clipboard.writeText(t)",
  clipboard: "navigator.clipboard", requestFullscreen: "el.requestFullscreen()", requestPointerLock: "el.requestPointerLock()",
  "clipboard.read": "navigator.clipboard.read()", "clipboard.readText": "navigator.clipboard?.readText()", mediaDevices: "navigator.mediaDevices",
  getUserMedia: "getUserMedia({audio:true})", allowMicrophone: "frame.allow = 'camera; microphone'", webkitGetUserMedia: "navigator.webkitGetUserMedia({audio:true}, ok, no)",
  mozGetUserMedia: "navigator.mozGetUserMedia({audio:true}, ok, no)", SpeechRecognition: "new SpeechRecognition()",
  webkitSpeechRecognition: "new window.webkitSpeechRecognition()", locks: "(navigator as Navigator & { locks?: L }).locks",
  gamepadInputEmulation: "(navigator as any).gamepadInputEmulation = 'gamepad'", geolocation: "navigator.geolocation", Notification: "new Notification('x')",
  requestMIDIAccess: "requestMIDIAccess()", bluetooth: "navigator.bluetooth", usb: "navigator.usb",
};
test("every web API mapped has its own case here", () => assert.deepEqual(Object.keys(WEB_APIS).sort(), Object.keys(WEB_CASES).sort()));
for (const [name, verdict] of Object.entries(WEB_APIS)) test(`web API ${name}: ${verdict}`, () => {
  const got = notes(source("using System;", WEB_CASES[name]));
  if (verdict === "ok") assert.deepEqual(got, []);
  else if (verdict === "microphone") assert.match(faults(source("using System;", WEB_CASES[name])), /^microphone/);
  else assert.ok(got.includes(`will not work on Xbox: ${name}`), got.join());
});

/** A game folder of TypeScript files, scanned against a shell that is as the real one. */
function game(files, cs = "c.PermissionRequested += (o, e) => e.State = CoreWebView2PermissionState.Deny;", caps) {
  const dir = mkdtempSync(join(root, "shell-")), web = mkdtempSync(join(root, "web-"));
  writeFileSync(join(dir, "Package.appxmanifest"), xml(caps ? { caps } : {}));
  writeFileSync(join(dir, "Page.cs"), cs);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(web, name), text);
  return checkSource(dir, web);
}
const MIC_ROUTES = {
  "direct": "navigator.mediaDevices.getUserMedia({ audio: true })",
  "through window": "window.navigator.mediaDevices",
  "optional chain": "navigator?.mediaDevices?.getUserMedia?.({ audio: true })",
  "cast": "(navigator as any).mediaDevices",
  "alias": "const n = navigator; n.mediaDevices.getUserMedia({ audio: true })",
  "alias of the object": "const md = navigator.mediaDevices",
  "destructured": "const { mediaDevices } = navigator",
  "destructured and renamed": "const { mediaDevices: md } = window.navigator; md.enumerateDevices()",
  "destructured method": "const { getUserMedia: gum } = devices",
  "computed with a literal": "navigator['mediaDevices']",
  "literal held in a variable": "const k = 'mediaDevices'; navigator[k]",
  "in check": "'mediaDevices' in navigator",
  "reflect": "Reflect.get(nav, 'getUserMedia')",
  "speech": "const R = window.SpeechRecognition ?? window.webkitSpeechRecognition",
};
for (const [route, code] of Object.entries(MIC_ROUTES)) test(`microphone, ${route}: fails`, () => {
  const results = game({ "a.ts": code });
  assert.match(faults(results), /^microphone/);
  assert.match(results.find((r) => !r.ok).note, /a\.ts:1.*declares no microphone capability and refuses/);
});
test("microphone re-exported through another file still fails", () => {
  assert.match(faults(game({ "dev.ts": "export const { mediaDevices: media } = navigator;", "index.ts": "export * from './dev'; export { media as m } from './dev';", "use.tsx": "import { m } from '.'; m.getUserMedia({ audio: true }); export const A = () => <div />;" })), /^microphone/);
});
test("the microphone passes only when the shell both declares and grants it", () => {
  const caps = '<Capability Name="internetClient" /><DeviceCapability Name="microphone" />';
  const grant = "if (e.PermissionKind == CoreWebView2PermissionKind.Microphone) e.State = CoreWebView2PermissionState.Allow;";
  const mic = (results) => results.find((r) => /^microphone/.test(r.name)).ok;
  const code = { "a.ts": MIC_ROUTES.direct };
  assert.equal(mic(game(code, grant, caps)), true);
  assert.equal(mic(game(code, grant)), false, "granted, not declared");
  assert.equal(mic(game(code, undefined, caps)), false, "declared, refused");
  assert.equal(mic(game({ "a.ts": "navigator.getGamepads()" })), true);
});
test("types, comments and tests are not uses", () => {
  const results = game({ "a.ts": "// navigator.mediaDevices\ninterface N { mediaDevices: string } type T = typeof navigator.mediaDevices;", "a.test.ts": MIC_ROUTES.direct });
  assert.equal(faults(results), "");
  assert.deepEqual(notes(results), []);
});
const UNREADABLE = {
  "computed": "navigator[pick()]",
  "joined name": "navigator['media' + 'Devices']",
  "alias": "const n = navigator",
  "argument": "use(navigator)",
  "re-export": "export const nav = navigator",
  "shorthand": "export const o = { navigator }",
  "spread": "const o = { ...navigator }",
  "fallback": "const n = window.navigator || {}",
  "rest": "const { userAgent, ...others } = navigator",
  "computed destructure": "const { [k]: v } = navigator",
  "computed in": "name in navigator",
  "taken from window": "const { navigator: n } = window",
  "computed on window": "window[name]",
  "computed on globalThis": "(globalThis as any)[a + b]",
  "clipboard alias": "const c = navigator.clipboard",
  "clipboard destructured": "const { clipboard } = navigator",
  "eval": "eval(src)",
  "Function": "new Function(src)",
  "not a script": "const = ;{",
};
for (const [route, code] of Object.entries(UNREADABLE)) test(`${route}: reported as not checked`, () => {
  assert.match(notes(game({ "a.ts": code })).join(), /unknown (route|web API)/, code);
});
test("aliases and run-time routes in the shell are caught or reported", () => {
  for (const cs of ["using C = Windows.Media.Capture;", "using global::Windows.Media.Capture;", "global using Windows.Media.Capture;",
    "var m = new global::Windows.Media.Capture.MediaCapture();", "var t = Windows . Media . Capture . MediaDevice.Id;", "using C = Windows.Media.Capture.MediaCapture;"])
    assert.match(faults(source(cs)), /microphone/, cs);
  for (const cs of ["using W = Windows;", "using M = Windows.Media;", "Type.GetType(n)", "Activator.CreateInstance(t)", "[DllImport(\"x.dll\")]", "dynamic d = o;", "Assembly.Load(n)"])
    assert.match(notes(source(cs)).join(), /unknown (API|route)/, cs);
});
test("a package whose own files use the microphone, or declare it, is refused", () => {
  for (const extra of [{ "Bridge/diag.js": "navigator.mediaDevices" }, { "Veyrmarch.dll": Buffer.from("MediaCapture", "utf16le") }, { "page.html": "<script>new webkitSpeechRecognition()</script>" }])
    assert.match(faults(checkShip(ship({ extra }))), /microphone/);
  assert.match(faults(checkShip(ship({ app: { caps: '<Capability Name="internetClient" /><DeviceCapability Name="microphone" />' } }))), /microphone/);
});

test("a method bound to navigator, and a property defined on it by name, are read, not lost", () => {
  const ok = game({ "a.ts": "const g = navigator.getGamepads.bind(navigator); Object.defineProperty(navigator, 'getGamepads', { value: g });" });
  assert.deepEqual(notes(ok), []);
  assert.equal(faults(ok), "");
  assert.match(faults(game({ "a.ts": "Object.defineProperty(navigator, 'mediaDevices', d)" })), /^microphone/);
  for (const code of ["f.bind(navigator)", "navigator.share.bind(other, navigator)", "Object.defineProperty(navigator, name, d)", "Object.assign(navigator, x)"])
    assert.match(notes(game({ "a.ts": code })).join(), /unknown route/, code);
});
test("every file that needs the microphone is named", () => {
  const note = game({ "a.ts": "'mediaDevices' in navigator", "z.ts": "navigator.mediaDevices.getUserMedia({ audio: true })" }).find((r) => !r.ok).note;
  assert.match(note, /a\.ts:1/);
  assert.match(note, /z\.ts:1/);
});

/** A game with packages installed beside it. `npm` is {"name/file": text}; a package gets a package.json unless given one. */
function app(main, npm = {}, more = {}) {
  const top = mkdtempSync(join(root, "app-")), shell = join(top, "shell"), web = join(top, "src");
  const put = (file, text) => (mkdirSync(join(file, ".."), { recursive: true }), writeFileSync(file, text));
  put(join(shell, "Package.appxmanifest"), xml());
  put(join(shell, "Page.cs"), "using System;");
  put(join(web, "main.ts"), main);
  if (!("../index.html" in more)) put(join(top, "index.html"), '<div id="root"></div><script type="module" src="/src/main.ts"></script>');
  for (const [f, text] of Object.entries(more)) put(join(web, f), text);
  for (const [f, text] of Object.entries(npm)) {
    const name = f.split("/").slice(0, f.startsWith("@") ? 2 : 1).join("/"), json = join(top, "node_modules", name, "package.json");
    put(join(top, "node_modules", f), text);
    if (!(`${name}/package.json` in npm)) put(json, "{}");
  }
  return checkSource(shell, web);
}
const counted = (results) => results.find((r) => /^npm scripts/.test(r.name)).name.replace(/.*read: /, "");

test("npm scripts the game imports are read and counted, and only those", () => {
  const results = app('import "a"; export * from "@s/b"; const c = require("c"); import("d");', {
    "a/index.js": "import './more.js'", "a/more.js": "1", "@s/b/index.js": "1", "c/index.js": "1", "d/index.js": "1",
    "unused/index.js": "navigator.mediaDevices",
  });
  assert.equal(counted(results), "5 files from 4 packages");
  assert.equal(faults(results), "");
  assert.deepEqual(notes(results), []);
});
const NPM_CASES = {
  "eval": ["eval(src)", /code built from text x1/],
  "indirect eval": ["(0, eval)(src)", /code built from text/],
  "eval off window": ["window.eval(src)", /code built from text/],
  "eval held": ["const run = eval", /code built from text/],
  "new Function": ["new Function('a', src)", /code built from text/],
  "Function called": ["Function('return this')()", /code built from text/],
  "Function held": ["const F = globalThis.Function", /code built from text/],
  "Function.apply": ["Function.apply(null, parts)", /code built from text/],
  "timer with text": ["setTimeout('go()', 1)", /code built from text/],
  "navigator alias": ["const n = navigator", /navigator handed on/],
  "unmapped navigator": ["navigator.wakeLock.request()", /navigator\.wakeLock in 1 file/],
  "refused navigator": ["navigator.geolocation.watchPosition(f)", /navigator\.geolocation in 1 file/],
  "computed window": ["window[k]", /window\[computed\]/],
};
for (const [route, [code, want]] of Object.entries(NPM_CASES)) test(`npm, ${route}: reported`, () => {
  const results = app('import "lib";', { "lib/index.js": code });
  assert.match(notes(results).join(" | "), want);
  assert.match(notes(results).join(), /third-party lib/);
});
test("what only asks about Function or eval builds nothing", () => {
  const results = app('import "lib";', { "lib/index.js": "x instanceof Function; typeof eval; Function.prototype.toString; o.eval(); const p = { Function: 1 }; setTimeout(go, 1)" });
  assert.deepEqual(notes(results), []);
});
for (const code of ["navigator.mediaDevices.getUserMedia({audio:true})", "const {mediaDevices:m}=navigator", "new webkitSpeechRecognition()"])
  test(`npm microphone fails: ${code}`, () => {
    const results = app('import "voice";', { "voice/index.js": code });
    assert.match(faults(results), /^microphone/);
    assert.match(results.find((r) => !r.ok).note, /voice\/index\.js:1/);
  });
test("a package is entered the way a browser build enters it", () => {
  const exports = JSON.stringify({ exports: { ".": { types: "./t.d.ts", node: "./node.js", browser: { import: "./web.js" }, default: "./node.js" }, "./x/*": "./parts/*.js" } });
  const results = app('import "p"; import "p/x/one"; import "q"; import "r";', {
    "p/package.json": exports, "p/web.js": "eval(a)", "p/node.js": "navigator.mediaDevices", "p/parts/one.js": "eval(b)",
    "q/package.json": '{"browser":"b.js","main":"n.js"}', "q/b.js": "1", "q/n.js": "navigator.mediaDevices",
    "r/index.js": "if (process.env.NODE_ENV === 'production') require('./r.production.js'); else require('./r.development.js')",
    "r/r.production.js": "1", "r/r.development.js": "eval(c)",
  });
  assert.equal(faults(results), "");
  assert.equal(counted(results), "5 files from 3 packages".replace("5", "5"));
  assert.match(notes(results).join(), /third-party p: code built from text x2/);
});
test("an import that cannot be followed is reported", () => {
  const results = app('import "gone"; import "./nowhere"; import(name); import "./style.css"; import "p/y";', { "p/package.json": '{"exports":{".":"./i.js"}}', "p/i.js": "1" });
  const said = notes(results).join(" | ");
  for (const what of ["gone", "./nowhere", "computed name", "p/y"]) assert.ok(said.includes(what), `${what}: ${said}`);
  assert.doesNotMatch(said, /style\.css/);
});
test("workers and the game's files outside its folder are read too", () => {
  assert.match(faults(app('new Worker(new URL("./db.worker.ts", import.meta.url))', { "w/index.js": "navigator.mediaDevices" }, { "db.worker.ts": 'import "w"' })), /^microphone/);
  assert.match(faults(app('import "../shared";', { "s/index.js": "1" }, { "../shared.ts": "navigator.mediaDevices" })), /^microphone/);
});

/** A game with these page files beside it: names are from web/, so "public/sw.js" or "index.html". */
const page = (files, main = "1") => app(main, {}, Object.fromEntries(Object.entries(files).map(([f, text]) => [`../${f}`, text])));
const said = (results) => results.filter((r) => r.warn).map((r) => `${r.name} ${r.note}`).join(" | ");

test("a clean page passes with no notes, and what was read is counted", () => {
  const results = page({ "public/sw.js": "self.addEventListener('fetch', f)", "public/icon.svg": "<svg/>" }, 'navigator.serviceWorker.register("/sw.js")');
  assert.equal(said(results), "");
  assert.equal(faults(results), "");
  assert.match(results.map((r) => r.name).join(), /page files read: index\.html yes, 1 script\(s\), 2 page\(s\)/);
});
const PAGE_MIC = {
  "public script": ["public/voice.js", "navigator.mediaDevices.getUserMedia({audio:true})"],
  "public worker, deeper": ["public/a/b/w.mjs", "const {mediaDevices:m}=navigator"],
  "inline script": ["index.html", "<script>navigator.mediaDevices</script>"],
  "inline module": ["index.html", "<script type=module>const r = new webkitSpeechRecognition()</script>"],
  "event handler": ["index.html", '<button onclick="navigator.mediaDevices.getUserMedia({audio:true})">x</button>'],
  "handler with entities": ["public/help.html", '<a onclick="navigator[&quot;mediaDevices&quot;]">x</a>'],
  "javascript: link": ["index.html", '<a href="javascript:navigator.mediaDevices">x</a>'],
  "frame allowed it": ["index.html", '<iframe allow="camera; microphone" src="/x.html"></iframe>'],
  "script in a picture": ["public/icon.svg", "<svg><script>navigator.mediaDevices</script></svg>"],
  "frame made in code": ["public/x.js", "el.setAttribute('allow', 'microphone')"],
};
for (const [route, [file, text]] of Object.entries(PAGE_MIC)) test(`microphone in the page, ${route}: fails and names the place`, () => {
  const results = page({ [file]: text, ...(route === "frame allowed it" ? { "public/x.html": "" } : {}) });
  assert.match(faults(results), /^microphone/);
  assert.ok(results.find((r) => !r.ok).note.includes(file), results.find((r) => !r.ok).note);
});
const LOADS = {
  "script from another host": [{ "index.html": '<script src="https://cdn.example/a.js"></script>' }, "1", /cdn\.example.*another address/],
  "script with no host scheme": [{ "index.html": "<script src=//cdn.example/a.js></script>" }, "1", /another address/],
  "script that is not there": [{ "index.html": '<script src="/gone.js"></script>' }, "1", /gone\.js.*no such file/],
  "import map": [{ "index.html": '<script type="importmap">{}</script>' }, "1", /import map/],
  "remote frame": [{ "index.html": '<iframe src="https://pay.example/"></iframe>' }, "1", /pay\.example/],
  "preloaded script": [{ "index.html": '<link rel="modulepreload" href="https://cdn.example/m.js">' }, "1", /cdn\.example/],
  "importScripts in the service worker": [{ "public/sw.js": "importScripts('https://cdn.example/w.js')" }, "1", /importScripts.*another address/],
  "remote import": [{ "public/a.js": "import x from 'https://cdn.example/m.js'" }, "1", /cdn\.example/],
  "computed import in public": [{ "public/a.js": "import(name)" }, "1", /import\(\).*worked out/],
  "worker by a computed address": [{}, "new Worker(where)", /new Worker.*worked out/],
  "service worker not there": [{}, 'navigator.serviceWorker.register("/nope.js")', /nope\.js.*no such file/],
  "decoder folder": [{}, "loader.setTranscoderPath(base + 'basis/')", /setTranscoderPath.*worked out/],
  "script element": [{}, "document.createElement('script')", /script element/],
  "audio worklet": [{}, "ctx.audioWorklet.addModule('/w.js')", /addModule "\/w\.js"/],
  "wasm served as it is": [{ "public/m.wasm": "x" }, "1", /unknown WebAssembly: m\.wasm public\/m\.wasm/],
  "eval in the page": [{ "index.html": "<script>eval(x)</script>" }, "1", /code built from text at index\.html/],
};
for (const [route, [files, main, want]] of Object.entries(LOADS)) test(`${route}: reported, not judged`, () => {
  const results = page(files, main);
  assert.match(said(results), want);
  assert.equal(faults(results), "", "a note, not a failure");
});
test("comments, data blocks and links are not scripts", () => {
  const results = page({ "index.html": '<!-- <script>navigator.mediaDevices</script> --><script type="application/ld+json">{"a":"mediaDevices"}</script><a href="https://x.example">x</a><link rel="icon" href="/i.png">' });
  assert.equal(faults(results), "");
  assert.equal(said(results), "");
});

const built = (files, more = {}, main = "1") => page({ "package.json": "{}", ...more, ...Object.fromEntries(Object.entries(files).map(([f, c]) => [`dist/${f}`, c])) }, main);
const lines = (results, kind) => results.filter((r) => r.warn && r.name.startsWith(`unknown ${kind}`)).map((r) => `${r.name} ${r.note}`);

const FILES = { "index.html": "<p>", "assets/index-a1.js": "xx", "assets/b.js": "y", "assets/w.mjs": "y", "assets/a.css": "z", "i.png": "p", "sw.js": "same", "other.svg": "<svg/>" };
test("what the build wrote is grouped by kind and folder, with every file still counted", () => {
  const results = built(FILES, { "public/sw.js": "same" });
  assert.equal(faults(results), "");
  assert.deepEqual(lines(results, "build output").map((l) => l.replace("unknown build output: ", "").replace(/: written.*/, "")), [
    "1 .html in the top folder 3 bytes, largest index.html", "2 .js in assets/ 3 bytes, largest assets/index-a1.js",
    "1 .mjs in assets/ 1 bytes, largest assets/w.mjs", "1 .svg in the top folder 6 bytes, largest other.svg",
  ]);
  assert.equal(results.reduce((sum, r) => sum + (r.count ?? 0), 0), 5);
  assert.match(results.map((r) => r.name).join("\n"), /dist\/ files: 8 in all, 1 copied from public\/ and read there, 5 scripts, pages and modules not read, 2 other/);
});
test("every file that mentions the microphone keeps its own line, outside the groups", () => {
  const results = built({ "assets/a.js": "1", "assets/v.js": "navigator.mediaDevices", "assets/s.js": "new SpeechRecognition()" });
  const out = lines(results, "build output");
  assert.equal(out.filter((l) => /MENTIONS THE MICROPHONE/.test(l)).length, 2);
  assert.ok(out.some((l) => l.includes("assets/v.js")) && out.some((l) => l.includes("assets/s.js")));
  assert.ok(out.some((l) => l.includes("1 .js in assets/")), out.join());
});
test("--list prints each file, and the total printed is the same either way", () => {
  const top = mkdtempSync(join(root, "list-")), shell = join(top, "shell"), web = join(top, "src");
  for (const d of [shell, web, join(top, "dist", "assets")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(shell, "Package.appxmanifest"), xml());
  writeFileSync(join(shell, "P.cs"), "using System;");
  writeFileSync(join(top, "index.html"), "<p>");
  writeFileSync(join(web, "main.ts"), "1");
  for (const f of ["a", "b", "c"]) writeFileSync(join(top, "dist", "assets", `${f}.js`), "1");
  const run = (more) => cli(["--source", shell, "--game", web, ...more]).stdout;
  const short = run([]), long = run(["--list"]);
  assert.match(short, /3 \.js in assets\//);
  assert.doesNotMatch(short, /assets\/b\.js/);
  assert.match(long, /assets\/b\.js/);
  const total = (out) => out.match(/(\d+) thing\(s\) NOT CHECKED/)[1];
  assert.equal(total(short), total(long));
  assert.equal(total(short), "3");
});
test("a public file the build rewrote is listed, not taken as read", () => {
  assert.equal(lines(built({ "sw.js": "changed" }, { "public/sw.js": "same" }), "build output").length, 1);
});
test("a built file that mentions the microphone says so, and stays a note", () => {
  const results = built({ "assets/v.js": "navigator.mediaDevices" });
  assert.match(lines(results, "build output")[0], /MENTIONS THE MICROPHONE/);
  assert.equal(faults(results), "");
});
test("no build, or an old one, is said", () => {
  assert.match(lines(page({ "package.json": "{}" }), "build output").join(), /no dist/);
  const top = mkdtempSync(join(root, "old-")), shell = join(top, "shell"), web = join(top, "src");
  for (const d of [shell, web, join(top, "dist")]) mkdirSync(d);
  writeFileSync(join(shell, "Package.appxmanifest"), xml());
  writeFileSync(join(shell, "P.cs"), "using System;");
  writeFileSync(join(top, "index.html"), "<p>");
  writeFileSync(join(top, "dist", "a.js"), "1");
  utimesSync(join(top, "dist", "a.js"), new Date(0), new Date(0));
  writeFileSync(join(web, "main.ts"), "1");
  assert.match(lines(checkSource(shell, web), "build output").join(), /older than the source/);
});
const WASM = {
  "in dist": [() => built({ "basis/t.wasm": "w" }), /t\.wasm dist\/basis\/t\.wasm/],
  "in public": [() => page({ "public/m.wasm": "w" }), /m\.wasm public\/m\.wasm/],
  "named by the game": [() => page({}, 'fetch("/engine/x.wasm?v=1")'), /x\.wasm main\.ts:1/],
  "named in a template": [() => page({}, "fetch(`${base}y.wasm`)"), /y\.wasm main\.ts:1/],
  "imported from npm": [() => app('import "db";', { "db/index.js": "new URL('./db.wasm', import.meta.url)" }), /db\.wasm db\/index\.js:1/],
  "loaded by a script": [() => page({ "public/l.js": "WebAssembly.instantiateStreaming(r)" }), /loaded by 1 script\(s\) public\/l\.js/],
};
for (const [route, [run, want]] of Object.entries(WASM)) test(`WebAssembly ${route}: listed and counted, not failed`, () => {
  const results = run();
  assert.match(lines(results, "WebAssembly").join(" | "), want);
  assert.equal(faults(results), "");
});

test("every failure message says the next step, then what to send", () => {
  for (const [pattern, text] of SEND) assert.match(text, /^Next: .+Send: /s, String(pattern));
});
const next = (results, name) => results.find((r) => !r.ok && name.test(r.name)).send;
test("an incomplete or corrupt download says to download and unzip again", () => {
  const gone = ship();
  rmSync(join(gone, `${DEPS[0]}.appx`));
  assert.match(next(checkShip(gone), /is in the folder/), /Download the zip again/);
  const cut = ship();
  writeFileSync(join(cut, APPX), readFileSync(join(cut, APPX)).subarray(0, 500));
  assert.match(next(checkShip(cut), /opens/), /Download the zip again/);
});
test("a renamed file says to unzip again, an older version says to keep what is installed", () => {
  const dir = ship();
  renameSync(join(dir, APPX), join(dir, "copy.msix"));
  assert.match(next(checkShip(dir), /file name/), /rename nothing/);
  const installed = { ...describe(ship()), version: "0.1.9.0" };
  assert.match(next(checkShip(ship(), { installed }), /version is above/), /do not uninstall.*higher version/);
  assert.match(next(checkShip(join(root, "nowhere")), /folder can be read/), /path of the unzipped folder/);
});
test("a missing or old build says to run the build", () => {
  assert.match(lines(page({ "package.json": "{}" }), "build output").join(), /Next: run `npm run build`/);
});

test("pointing at one file says what that file is for, and what to do", () => {
  const dir = ship();
  for (const [file, want] of [
    ["Veyrmarch-Xbox-0.1.6.0.zip", /still packed.*cannot install a \.zip/],
    [CER, /does not need it.*\.msix first/],
    ["Microsoft.VCLibs.x64.14.00.appx", /dependency, not the game/],
    [APPX, /right file to pick.*give the folder/],
    ["INSTALL.txt", /a file, not the unzipped/],
  ]) {
    if (file !== CER && file !== APPX) writeFileSync(join(dir, file), "x");
    const results = checkShip(join(dir, file));
    assert.equal(results.length, 1, file);
    assert.match(results[0].note, want, file);
    assert.match(faults(results), /not one file/);
    assert.match(results[0].send, /^Next: run this again with the folder/);
    const out = cli([join(dir, file)]);
    assert.equal(out.status, 1);
    assert.doesNotMatch(out.stdout, /ENOTDIR/);
  }
});

/** A folder holding only these files. */
function holding(...names) {
  const dir = mkdtempSync(join(root, "edge-"));
  for (const n of names) (mkdirSync(join(dir, n, ".."), { recursive: true }), writeFileSync(join(dir, n), "x"));
  return dir;
}
test("an empty, still zipped or unfinished folder says which, with one plain next step", () => {
  for (const [files, why, step] of [
    [[], /empty/, /unzip the zip/],
    [[".DS_Store", "__MACOSX/._a"], /empty/, /unzip the zip/],
    [["Veyrmarch-Xbox-0.1.6.0.zip"], /still zipped/, /unzip it/],
    [["Veyrmarch-Xbox-0.1.6.0.zip.crdownload"], /not finished/, /wait for the download/],
    [["INSTALL.txt"], /no \.msix/, /folder you unzipped/],
  ]) {
    const results = checkShip(holding(...files));
    assert.equal(results.length, 1, String(files));
    assert.match(results[0].note, why);
    assert.match(results[0].send, step);
    assert.match(faults(results), /one Veyrmarch/);
  }
});
test("a half unzipped folder says to unzip again first", () => {
  for (const drop of [[CER], DEPS.map((d) => `${d}.appx`), [`${DEPS[1]}.appx`]]) {
    const dir = ship();
    for (const f of drop) rmSync(join(dir, f));
    const results = checkShip(dir);
    faults(results);
    for (const r of results.filter((x) => !x.ok)) assert.match(r.send, /Unzip the zip again.*Download the zip again if/, r.name);
  }
  const dir = ship();
  rmSync(join(dir, APPX));
  assert.match(checkShip(dir)[0].send, /unzip the zip again/);
});
test("extra files are named with a next step, do not fail, and a computer's litter is ignored", () => {
  const dir = ship({ loose: { "notes.docx": "x", "setup.exe": "x", "old.zip": "x", ".DS_Store": "x", "Thumbs.db": "x", "desktop.ini": "x", "INSTALL.txt": "x" } });
  const results = checkShip(dir);
  assert.equal(faults(results), "");
  const extra = results.find((r) => /not part of the download/.test(r.name));
  assert.equal(extra.warn, true);
  assert.match(extra.note, /notes\.docx.*Next: leave them out/s);
  for (const f of ["setup.exe", "old.zip"]) assert.ok(extra.note.includes(f), f);
  assert.doesNotMatch(extra.note, /DS_Store|Thumbs|desktop\.ini|INSTALL/);
  assert.ok(!checkShip(ship()).some((r) => /not part of/.test(r.name)));
  // a second package is not harmless
  const two = ship();
  copyFileSync(join(two, APPX), join(two, "Veyrmarch copy.msix"));
  assert.match(faults(checkShip(two)), /exactly one Veyrmarch/);
});
test("no message ever advises uninstalling", () => {
  const texts = [...SEND.map(([, t]) => t), ...checkShip(holding()).map((r) => r.send), ...checkShip(holding("a.zip")).map((r) => r.send)];
  for (const text of texts) assert.doesNotMatch(text.replace(/(do not|never) uninstall( anything)?/gi, ""), /uninstall/i, text);
});

test("two versions, or two copies, of the game in one folder are named, with one next step", () => {
  for (const second of ["Veyrmarch_0.1.8.0_x64.msix", "Veyrmarch_0.1.7.0_x64 (1).msix", "Veyrmarch_0.1.7.0_x64/Veyrmarch_0.1.7.0_x64.msix"]) {
    const dir = ship();
    mkdirSync(join(dir, second, ".."), { recursive: true });
    copyFileSync(join(dir, APPX), join(dir, second));
    const results = checkShip(dir);
    assert.equal(results.length, 1, second);
    assert.ok(results[0].note.includes(APPX) && results[0].note.includes(second), results[0].note);
    assert.match(results[0].send, /new empty folder, unzip only the newest zip/);
    assert.doesNotMatch(results[0].send, /delete|uninstall/i);
    assert.match(faults(results), /exactly one Veyrmarch/);
  }
});
test("a download one folder down still passes, and says where to look", () => {
  const dir = ship(), inner = join(dir, "Veyrmarch-Xbox-0.1.7.0");
  mkdirSync(inner);
  for (const f of [APPX, CER, ...DEPS.map((d) => `${d}.appx`)]) renameSync(join(dir, f), join(inner, f));
  const results = checkShip(dir);
  assert.equal(faults(results), "");
  const where = results.find((r) => /folder inside this one/.test(r.name));
  assert.equal(where.warn, true);
  assert.match(where.note, /^Veyrmarch-Xbox-0\.1\.7\.0\/\. Next: in Device Portal/);
  assert.ok(!checkShip(ship()).some((r) => /folder inside/.test(r.name)));
});

test("an update says whether the console already has the dependencies", () => {
  const installed = { ...describe(ship()), version: "0.1.1.0" };
  assert.equal(Object.keys(installed.dependencies).length, DEPS.length);
  const find = (dir) => checkShip(dir, { installed }).find((r) => /dependencies compared/.test(r.name));
  assert.deepEqual([find(ship()).ok, find(ship()).warn], [true, false]);
  const dir = ship(), file = `${DEPS[0]}.appx`;
  writeFileSync(join(dir, file), Buffer.concat([readFileSync(join(dir, file)), Buffer.from("x")]));
  const changed = find(dir);
  assert.equal(changed.warn, true);
  assert.ok(changed.note.includes(file) && !changed.note.includes(`${DEPS[1]}.appx`), changed.note);
  const { dependencies, ...old } = installed;
  assert.ok(!checkShip(ship(), { installed: old }).some((r) => /dependencies compared/.test(r.name)));
});

// a shell that starts safely: the smallest script that does all of it
const SAFE_BRIDGE = `(function () {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl || /swiftshader|basic render/i.test(gl.getParameter(gl.RENDERER))) {
    localStorage.setItem("veyrmarch.quality", "low");
    localStorage.setItem("veyrmarch.gfx", JSON.stringify({ scale: 0.75 }));
  }
  const pads = [];
  navigator.getGamepads = () => pads;
  window.chrome.webview.addEventListener("message", ({ data: m }) => {
    if (m.t !== "pad") return;
    const first = !pads[0];
    pads[0] = { buttons: [4, 8, 16, 32, 1024, 2048, 0, 0, 2, 1, 4096, 8192, 64, 128].map((f) => ({ pressed: !!(m.b & f) })) };
    if (first) window.dispatchEvent(new Event("gamepadconnected"));
  });
})();`;
const SAFE_DIAG = `(function () {
  window.chrome.webview.addEventListener("message", ({ data: m }) => {
    if (m.t !== "diag") return;
    const gl = document.createElement("canvas").getContext("webgl2");
    const renderer = gl ? gl.getParameter(gl.RENDERER) : "";
    const verdict = !gl ? "NO WEBGL2" : /swiftshader/i.test(renderer) ? "SOFTWARE" : "GPU";
    window.chrome.webview.postMessage({ t: "report", report: { verdict, renderer, fps: 30, low: 20, worst: 40, drawn: "1x1", screen: "1x1", quality: "high" } });
  });
})();`;
function shell(bridge = SAFE_BRIDGE, diag = SAFE_DIAG) {
  const dir = mkdtempSync(join(root, "safe-"));
  mkdirSync(join(dir, "Bridge"));
  writeFileSync(join(dir, "Bridge", "bridge.js"), bridge);
  writeFileSync(join(dir, "Bridge", "diag.js"), diag);
  return dir;
}
const packed = (bridge = SAFE_BRIDGE, diag = SAFE_DIAG, version) => ship({ app: version ? { version } : {}, extra: { "Bridge/bridge.js": "\uFEFF" + bridge.replaceAll("\n", "\r\n"), "Bridge/diag.js": diag } });
const startFailed = (results) => results.filter((r) => !r.ok).map((r) => r.name).join("|");

test("a shell that starts safely passes every Safe Startup check", () => {
  const results = checkStartup(shell());
  assert.equal(faults(results), "");
  assert.equal(results.length, 6);
});
test("each safeguard taken away fails its own check", () => {
  for (const [bridge, diag, want] of [
    [SAFE_BRIDGE.replace('"veyrmarch.quality", "low"', '"veyrmarch.quality", "high"'), SAFE_DIAG, /starts on Low/],
    [SAFE_BRIDGE.replace("scale: 0.75", "scale: 1"), SAFE_DIAG, /of the resolution/],
    [SAFE_BRIDGE.replace("!gl || /swiftshader|basic render/i.test(gl.getParameter(gl.RENDERER))", "true"), SAFE_DIAG, /keeps the player/],
    [SAFE_BRIDGE, SAFE_DIAG.replace('? "SOFTWARE"', '? "GPU"'), /tells the graphics chip/],
    [SAFE_BRIDGE, SAFE_DIAG.replace(', quality: "high"', ""), /holds what is needed/],
    [SAFE_BRIDGE.replace("!!(m.b & f)", "false"), SAFE_DIAG, /controller reaches/],
    ["throw 1", SAFE_DIAG, /controller reaches/],
  ]) {
    const results = checkStartup(shell(bridge, diag));
    assert.match(startFailed(results), want);
    faults(results);
  }
});
test("a package above 0.1.6.0 cannot pass without Safe Startup", () => {
  const dir = packed();
  assert.match(startFailed(checkPackageStartup(dir)), /checked against the shell's source/);
  assert.equal(cli([dir]).status, 1);
  assert.equal(faults(checkPackageStartup(dir, shell())), "");
  assert.equal(cli([dir, "--source", shell()]).status, 0);
  // the source starts safely, but it is not what was packaged
  assert.match(startFailed(checkPackageStartup(packed("1", "1"), shell())), /package's scripts are the source's/);
  assert.match(startFailed(checkPackageStartup(packed(), shell("1", "1"))), /starts on Low/);
  assert.deepEqual(checkPackageStartup(packed("1", "1", "0.1.6.0")), []);
});
test("a report of a menu too slow to use fails", () => {
  const good = { memory: { limit: 5120 }, report: { model: "Xbox Series X", verdict: "GPU", platform: "xbox", fps: 30, worst: 90 } };
  assert.equal(startFailed(checkReport(good)), "");
  for (const change of [{ fps: 6 }, { worst: 2000 }]) {
    const results = checkReport({ ...good, report: { ...good.report, ...change } });
    assert.match(startFailed(results), /menu answers/);
    faults(results);
  }
});
