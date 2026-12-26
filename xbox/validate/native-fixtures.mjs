// Small signed packages for the tests of the Godot package's checks. Needs openssl for the throwaway certificates.
import { execFileSync } from "node:child_process";
import { createHash, sign } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { crc32 } from "node:zlib";

export const root = mkdtempSync(join(tmpdir(), "veyr-native-"));
after(() => rmSync(root, { recursive: true }));
const certificate = (name) => {
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=Veyrmarch", "-days", "30", "-keyout", join(root, `${name}.key`), "-outform", "DER", "-out", join(root, `${name}.cer`)], { stdio: "ignore" });
  return { key: readFileSync(join(root, `${name}.key`)), cer: readFileSync(join(root, `${name}.cer`)) };
};
export const ours = certificate("ours"), other = certificate("other");
const sha = (d) => createHash("sha256").update(d).digest();
export const md5 = (d) => createHash("md5").update(d).digest();

export function zip(files) {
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

/** A game file of small files: a name, which is then its own content, or [name, content, the MD5 the list gives]. */
export function pck(list) {
  const files = list.map((x) => { const [name, content = name, hash = md5(content)] = [x].flat(); return { name, data: Buffer.from(content), hash }; });
  const head = Buffer.alloc(40), all = Buffer.concat(files.map((f) => f.data)), count = Buffer.alloc(4); let from = 0;
  head.write("GDPC"); [4, 4, 8, 0, 2].forEach((v, i) => head.writeUInt32LE(v, 4 + 4 * i)); head.writeBigUInt64LE(40n, 24); head.writeBigUInt64LE(BigInt(40 + all.length), 32);
  count.writeUInt32LE(files.length);
  return Buffer.concat([head, all, count, ...files.map(({ name, data, hash }) => {
    const n = Buffer.byteLength(name), b = Buffer.alloc(4 + n + 36);
    b.writeUInt32LE(n, 0); b.write(name, 4); b.writeBigUInt64LE(BigInt(from), 4 + n); b.writeBigUInt64LE(BigInt(data.length), 12 + n); hash.copy(b, 20 + n);
    from += data.length;
    return b;
  })]);
}
export const SCRIPTS = ["scripts/main.gdc", "scripts/net/net.gdc"];
export const CAPS = '<Capability Name="internetClient"/><Capability Name="internetClientServer"/><Capability Name="privateNetworkClientServer"/><rescap:Capability Name="expandedResources"/>';
const blockMap = (files) => `<BlockMap>${Object.entries(files).map(([name, d]) => {
  const data = Buffer.from(d), blocks = [];
  for (let at = 0; at < data.length; at += 65536) blocks.push(`<Block Hash="${sha(data.subarray(at, at + 65536)).toString("base64")}"/>`);
  return `<File Name="${name}" Size="${data.length}">${blocks.join("")}</File>`;
}).join("")}</BlockMap>`;
let n = 0;
export function ship({ version = "0.2.18.0", caps = CAPS, game = SCRIPTS, by = ours, beside = ours, dep = "14.0.33519.0", unsigned = false, spoil = (x) => x,
  app = '<Application Id="App" Executable="Veyrmarch.exe" EntryPoint="Veyrmarch.App"/>', min = "10.0.17763.0", parts = {}, depParts = {} } = {}) {
  const dir = join(root, `s${n++}`); mkdirSync(dir);
  const files = {
    "AppxManifest.xml": `<Package><Identity Name="Veyrmarch.Game" Publisher="CN=Veyrmarch" Version="${version}" ProcessorArchitecture="x64"/><Dependencies><TargetDeviceFamily Name="Windows.Universal" MinVersion="${min}" MaxVersionTested="10.0.22621.0"/><PackageDependency Name="Microsoft.VCLibs.140.00" MinVersion="14.0.30704.0"/></Dependencies><Applications>${app}</Applications><Capabilities>${caps}</Capabilities></Package>`,
    "Veyrmarch.exe": "MZ", "veyrmarch_engine.dll": "MZ engine", "Veyrmarch.pck": pck(game), ...parts,
  };
  files["AppxBlockMap.xml"] = blockMap(files);
  files["[Content_Types].xml"] = "<Types/>";
  const sig = signature(files, by.key);
  writeFileSync(join(dir, `Veyrmarch_${version}_x64.msix`), zip({ ...spoil({ ...files }), ...(unsigned ? {} : { "AppxSignature.p7x": sig }) }));
  writeFileSync(join(dir, `Veyrmarch_${version}_x64.cer`), beside.cer);
  const lib = { "AppxManifest.xml": `<Package><Identity Name="Microsoft.VCLibs.140.00" Version="${dep}" ProcessorArchitecture="x64"/></Package>`, "vcruntime140_app.dll": "MZ" };
  writeFileSync(join(dir, "Microsoft.VCLibs.x64.14.00.appx"), zip({ ...lib, "AppxBlockMap.xml": blockMap(lib), ...depParts }));
  return dir;
}
