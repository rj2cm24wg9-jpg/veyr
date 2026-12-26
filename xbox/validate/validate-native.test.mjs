// node --test xbox/validate/validate-native.test.mjs   (needs openssl for the throwaway certificate)
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, sign } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";
import { checkNative, openNative } from "./validate-native.mjs";

const root = mkdtempSync(join(tmpdir(), "veyr-native-"));
after(() => rmSync(root, { recursive: true }));
const certificate = (name) => {
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=Veyrmarch", "-days", "30", "-keyout", join(root, `${name}.key`), "-outform", "DER", "-out", join(root, `${name}.cer`)], { stdio: "ignore" });
  return { key: readFileSync(join(root, `${name}.key`)), cer: readFileSync(join(root, `${name}.cer`)) };
};
const ours = certificate("ours"), other = certificate("other");
const sha = (d) => createHash("sha256").update(d).digest();
const md5 = (d) => createHash("md5").update(d).digest();

function zip(files) {
  const local = [], central = []; let at = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content), n = Buffer.from(name), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(l, n, data); central.push(c, n); at += 30 + n.length + data.length;
  }
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(at, 16);
  return Buffer.concat([...local, ...central, e]);
}
const der = (tag, ...parts) => {
  const body = Buffer.concat(parts.map((p) => Buffer.from(p))), n = body.length;
  return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : [tag, 0x82, n >> 8, n & 255]), body]);
};
/** What signtool makes, as far as it is read: hashes, their hash among the signed attributes, the signature over those. */
function signature(files, key) {
  const list = Buffer.concat(["APPX", "AXPC", sha(zip(files).subarray(0, lengthOf(files))), "AXCT", sha(files["[Content_Types].xml"]), "AXBM", sha(files["AppxBlockMap.xml"])].map((x) => Buffer.from(x)));
  const said = der(0x30, der(0x30), der(0x30, der(0x30), der(4, list)));
  const inner = Buffer.concat([der(0x30, der(6, Buffer.from("2a864886f70d010904", "hex")), der(0x31, der(4, sha(said.subarray(said[1] & 0x80 ? 4 : 2)))))]);
  const signer = der(0x30, der(2, [1]), der(0x30), der(0x30), der(0xa0, inner), der(0x30), der(4, sign("sha256", der(0x31, inner), key)));
  return Buffer.concat([Buffer.from("PKCX"), der(0x30, der(6, [1]), der(0xa0, der(0x30, der(2, [1]), der(0x31), der(0x30, der(6, [1]), der(0xa0, said)), der(0xa0), der(0x31, signer))))]);
}
const lengthOf = (files) => Object.entries(files).reduce((n, [name, d]) => n + 30 + Buffer.byteLength(name) + Buffer.from(d).length, 0);

function pck(names) {
  const head = Buffer.alloc(40); head.write("GDPC"); head.writeUInt32LE(4, 4); head.writeUInt32LE(4, 8); head.writeUInt32LE(8, 12); head.writeBigUInt64LE(40n, 32);
  const count = Buffer.alloc(4); count.writeUInt32LE(names.length);
  return Buffer.concat([head, count, ...names.map((n) => { const b = Buffer.alloc(4 + n.length + 36); b.writeUInt32LE(n.length, 0); b.write(n, 4); md5(n).copy(b, 4 + n.length + 16); return b; })]);
}
const SCRIPTS = ["scripts/main.gdc", "scripts/net/net.gdc"];
const CAPS = '<Capability Name="internetClient"/><Capability Name="internetClientServer"/><Capability Name="privateNetworkClientServer"/><rescap:Capability Name="expandedResources"/>';
let n = 0;
function ship({ version = "0.2.18.0", caps = CAPS, game = SCRIPTS, by = ours, beside = ours, dep = "14.0.33519.0", unsigned = false, spoil = (x) => x } = {}) {
  const dir = join(root, `s${n++}`); mkdirSync(dir);
  const files = {
    "AppxManifest.xml": `<Package><Identity Name="Veyrmarch.Game" Publisher="CN=Veyrmarch" Version="${version}" ProcessorArchitecture="x64"/><Dependencies><PackageDependency Name="Microsoft.VCLibs.140.00" MinVersion="14.0.30704.0"/></Dependencies><Capabilities>${caps}</Capabilities></Package>`,
    "Veyrmarch.exe": "MZ", "veyrmarch_engine.dll": "MZ engine", "Veyrmarch.pck": pck(game),
  };
  files["AppxBlockMap.xml"] = `<BlockMap>${Object.entries(files).map(([name, d]) => `<File Name="${name}" Size="${Buffer.from(d).length}"><Block Hash="${sha(d).toString("base64")}"/></File>`).join("")}</BlockMap>`;
  files["[Content_Types].xml"] = "<Types/>";
  const sig = signature(files, by.key);
  writeFileSync(join(dir, `Veyrmarch_${version}_x64.msix`), zip({ ...spoil({ ...files }), ...(unsigned ? {} : { "AppxSignature.p7x": sig }) }));
  writeFileSync(join(dir, `Veyrmarch_${version}_x64.cer`), beside.cer);
  writeFileSync(join(dir, "Microsoft.VCLibs.x64.14.00.appx"), zip({ "AppxManifest.xml": `<Package><Identity Name="Microsoft.VCLibs.140.00" Version="${dep}" ProcessorArchitecture="x64"/></Package>` }));
  return dir;
}
const failures = (dir, options = {}) => checkNative(openNative(dir), { ...options, over: options.over && openNative(options.over) }).filter((r) => !r.ok).map((r) => `${r.name}: ${r.note}`);

test("a good package passes, alone and over the one before", () => {
  assert.deepEqual(failures(ship()), []);
  assert.deepEqual(failures(ship({ version: "0.2.21.0", game: [...SCRIPTS, "scripts/new.gdc"] }), { over: ship() }), []);
});
test("the signature is for these files and by this certificate", () => {
  assert.match(failures(ship({ unsigned: true }))[0], /not signed/);
  assert.match(failures(ship({ beside: other }))[0], /not by the certificate/);
  assert.match(failures(ship({ spoil: (f) => ({ ...f, "[Content_Types].xml": "<Types />" }) }))[0], /Content_Types.* is not the file/);
  const swapped = failures(ship({ spoil: (f) => ({ ...f, "Veyrmarch.exe": "ZM" }) }));
  assert.match(swapped.join("\n"), /block map: Veyrmarch.exe[\s\S]*signature: the packed files/);
});
test("a package that goes back, or asks for more, or loses its dependency", () => {
  for (const version of ["0.2.18.0", "0.2.9.0"]) assert.match(failures(ship({ version }), { over: ship() }).join(), /version goes up/);
  assert.match(failures(ship({ caps: `${CAPS}<DeviceCapability Name="microphone"/>` })).join(), /capabilities/);
  assert.match(failures(ship({ dep: "14.0.30000.0" })).join(), /dependency/);
});
test("a build from a branch without part of the game is caught, whatever its number", () => {
  assert.match(failures(ship({ version: "0.2.20.0", game: ["scripts/main.gdc"] }), { over: ship() }).join(), /no part of the game is lost: 1 scripts are gone: scripts\/net\/net.gdc/);
});
test("held recordings are found by their path, not by their name alone", () => {
  const presets = 'exclude_filter="tests/*, audio/sfx/gate_1.ogg, audio/music/a.ogg"', imported = (p) => `.godot/imported/${p.split("/").at(-1)}-${md5(`res://${p}`).toString("hex")}.oggvorbisstr`;
  assert.deepEqual(failures(ship({ game: [...SCRIPTS, imported("audio/synth/gate_1.ogg")] }), { presets }), []);
  assert.match(failures(ship({ game: [...SCRIPTS, imported("audio/sfx/gate_1.ogg")] }), { presets }).join(), /held: 1 of 2: audio\/sfx\/gate_1.ogg/);
  assert.match(failures(ship(), { presets: "nothing here" }).join(), /licence is held/);
});
test("a damaged or wrong folder is said in words, with a failing exit code", () => {
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL("./validate-native.mjs", import.meta.url)), ...a], { encoding: "utf8" });
  const empty = join(root, "empty"), cut = ship(); mkdirSync(empty);
  const file = join(cut, "Veyrmarch_0.2.18.0_x64.msix"); writeFileSync(file, readFileSync(file).subarray(0, 400));
  for (const args of [[], [empty], [cut], [join(root, "nowhere")]]) {
    const r = run(...args);
    assert.equal(r.status, 1); assert.match(r.stdout, /^FAIL .+\n.*Send: /); assert.equal(r.stderr, "");
  }
  assert.equal(run(ship()).status, 0);
});
