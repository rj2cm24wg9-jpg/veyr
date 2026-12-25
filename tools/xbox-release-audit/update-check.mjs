// Dry run: could this package update the installed 0.1.6.0? Reads the manifest inside the .msix; builds and changes nothing.
//   node tools/xbox-release-audit/update-check.mjs <candidate.msix>
// Exit 0 nothing in the manifest or file name stands in the way, 1 something does. It cannot say what a console will do.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

export const INSTALLED = { name: "Veyrmarch.Shell", publisher: "CN=Veyrmarch", version: "0.1.6.0", arch: "x64" };

/** One file out of a zip, zip64 included (an .msix is a zip). */
export function zipEntry(buf, want) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file, so not a package");
  let count = buf.readUInt16LE(end + 10), at = buf.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) {
    const z = Number(buf.readBigUInt64LE(end - 20 + 8));
    count = Number(buf.readBigUInt64LE(z + 32));
    at = Number(buf.readBigUInt64LE(z + 48));
  }
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(at + 10), nameLen = buf.readUInt16LE(at + 28), extraLen = buf.readUInt16LE(at + 30);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    if (name === want) {
      let size = buf.readUInt32LE(at + 20), offset = buf.readUInt32LE(at + 42);
      const full = buf.readUInt32LE(at + 24);
      // zip64: the fields that did not fit are in extra block 1, in this order
      for (let e = at + 46 + nameLen; e < at + 46 + nameLen + extraLen; e += 4 + buf.readUInt16LE(e + 2)) {
        if (buf.readUInt16LE(e) !== 1) continue;
        let p = e + 4;
        const next = () => { const v = Number(buf.readBigUInt64LE(p)); p += 8; return v; };
        if (full === 0xffffffff) next();
        if (size === 0xffffffff) size = next();
        if (offset === 0xffffffff) offset = next();
      }
      const start = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
      const data = buf.subarray(start, start + size);
      return method === 0 ? data : inflateRawSync(data);
    }
    at += 46 + nameLen + extraLen + buf.readUInt16LE(at + 32);
  }
  throw new Error(`no ${want} inside`);
}

export function identity(manifest) {
  const tag = /<Identity\b[^>]*>/.exec(manifest)?.[0] ?? "";
  const get = (k) => new RegExp(`\\s${k}="([^"]*)"`).exec(tag)?.[1] ?? "";
  return { name: get("Name"), publisher: get("Publisher"), version: get("Version"), arch: get("ProcessorArchitecture") };
}

const parts = (v) => v.split(".").map(Number);
export const higher = (a, b) => {
  const x = parts(a), y = parts(b);
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};

/** What stands in the way of updating the installed package; empty when nothing in the manifest does. */
export function problems(found, fileName) {
  const out = [];
  if (found.name !== INSTALLED.name) out.push(`name is "${found.name}", not ${INSTALLED.name}: a second app, without the first one's saves`);
  if (found.publisher !== INSTALLED.publisher) out.push(`publisher is "${found.publisher}", not ${INSTALLED.publisher} (letter case counts): a second app, without the first one's saves`);
  if (found.arch !== INSTALLED.arch) out.push(`architecture is "${found.arch}", not ${INSTALLED.arch}`);
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(found.version)) out.push(`version "${found.version}" is not four numbers`);
  else if (!higher(found.version, INSTALLED.version)) out.push(`version ${found.version} is not higher than ${INSTALLED.version}: do not install it over the app`);
  if (fileName !== `Veyrmarch_${found.version}_x64.msix`) out.push(`file name ${fileName} does not match version ${found.version}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.error("usage: update-check.mjs <candidate.msix>"); process.exit(2); }
  const found = identity(zipEntry(readFileSync(file), "AppxManifest.xml").toString("utf8"));
  const bad = problems(found, basename(file));
  console.log(`${found.name} ${found.version} ${found.arch} ${found.publisher}`);
  for (const b of bad) console.log(`FAIL ${b}`);
  console.log(bad.length ? "Do not offer this as an update." : `Manifest allows an update over ${INSTALLED.version}. Not tried on a console.`);
  process.exit(bad.length ? 1 : 0);
}
