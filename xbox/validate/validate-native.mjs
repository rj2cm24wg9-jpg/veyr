#!/usr/bin/env node
// Checks a package of the Godot game (xbox-native), alone and as an update over another one. Read only, no dependencies.
//   node xbox/validate/validate-native.mjs <folder with the .msix> [--over <folder of the package it replaces>]
//        [--presets native-godot/export_presets.cfg]   the recordings this file holds back must not be in the package
// Godot is the primary game and the Xbox comes first; validate-package.mjs is for the browser shell, the fallback.
import { createHash, verify, X509Certificate } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { blockMapProblem, manifest, nodeProblem, plain, versionAtLeast, zipEntries } from "./validate-package.mjs";

export const NATIVE = {
  name: "Veyrmarch.Game", publisher: "CN=Veyrmarch",
  capabilities: ["internetClient", "internetClientServer", "privateNetworkClientServer", "rescap:Capability expandedResources"],
  files: ["Veyrmarch.exe", "veyrmarch_engine.dll", "Veyrmarch.pck"], dependency: "Microsoft.VCLibs.140.00",
};
const sha = (data) => createHash("sha256").update(data).digest();

/** One DER value: its tag, its content, the whole of it, and what is inside when it is made of others. */
function der(buf, at = 0) {
  let head = at + 2, size = buf[at + 1];
  if (size & 0x80) { const n = size & 0x7f; size = buf.readUIntBE(head, n); head += n; }
  if (!(head + size <= buf.length)) throw new Error("the signature is cut off");
  const body = buf.subarray(head, head + size);
  return {
    tag: buf[at], body, whole: buf.subarray(at, head + size),
    get inside() { const out = []; for (let p = 0; p < body.length;) { const v = der(body, p); out.push(v); p += v.whole.length; } return out; },
  };
}
const MESSAGE_DIGEST = "2a864886f70d010904";

/** "" when the package's signature is by this certificate and is for these very files; otherwise what is wrong. */
export function signatureProblem(msix, entries, cert) {
  const file = entries.find((e) => e.name === "AppxSignature.p7x")?.data();
  if (!file || file.toString("latin1", 0, 4) !== "PKCX") return "the package is not signed";
  const signed = der(file.subarray(4)).inside[1].inside[0].inside;
  const said = signed[2].inside[1].inside[0];
  const signer = signed.at(-1).inside[0].inside, attributes = signer.find((v) => v.tag === 0xa0), signature = signer.findLast((v) => v.tag === 4).body;
  // what is signed is the set of attributes, and one of them is the hash of the list of hashes
  if (!verify("sha256", Buffer.concat([Buffer.from([0x31]), attributes.whole.subarray(1)]), cert.publicKey, signature)) return "the signature is not by the certificate beside it";
  const digest = attributes.inside.find((a) => a.inside[0].body.toString("hex") === MESSAGE_DIGEST).inside[1].inside[0].body;
  if (!digest.equals(sha(said.body))) return "the signature is for other hashes";
  const list = said.inside[1].inside[1].body, hash = (tag) => { const at = list.indexOf(tag, 0, "latin1"); return at < 0 ? null : list.subarray(at + 4, at + 36); };
  const own = { AXBM: "AppxBlockMap.xml", AXCT: "[Content_Types].xml", AXCI: "AppxMetadata/CodeIntegrity.cat" };
  for (const [tag, name] of Object.entries(own)) {
    const e = entries.find((x) => x.name === name), h = hash(tag);
    if (!e && !h) continue;
    if (!e || !h?.equals(sha(e.data()))) return `${name} is not the file that was signed`;
  }
  // everything before the signature's own record: "PK 3 4", 26 more bytes, then its name
  let start = -1;
  for (let at = msix.indexOf("AppxSignature.p7x"); at >= 30; at = msix.indexOf("AppxSignature.p7x", at + 1)) if (msix.readUInt32LE(at - 30) === 0x04034b50) start = at - 30;
  if (start < 0) return "the signature's own record is missing";
  return hash("AXPC")?.equals(sha(msix.subarray(0, start))) ? "" : "the packed files are not the ones that were signed";
}

/** The names in a Godot 4 .pck, with size and MD5, and a way to read one of them. */
export function pckFiles(buf) {
  if (buf.toString("latin1", 0, 4) !== "GDPC") throw new Error("not a Godot game file");
  const format = buf.readUInt32LE(4), engine = [8, 12, 16].map((at) => buf.readUInt32LE(at)).join(".");
  let at = format >= 3 ? Number(buf.readBigUInt64LE(32)) : 96;
  const start = buf.readUInt32LE(20) & 2 ? Number(buf.readBigUInt64LE(24)) : 0, places = new Map(), out = new Map(), count = buf.readUInt32LE(at);
  at += 4;
  for (let i = 0; i < count; i++) {
    const n = buf.readUInt32LE(at), name = buf.toString("utf8", at + 4, at + 4 + n).replace(/\0+$/, "").replace("res://", "");
    if (out.has(name)) throw new Error(`the game file lists ${name} twice`);
    at += 4 + n;
    out.set(name, `${buf.readBigUInt64LE(at + 8)} ${buf.toString("hex", at + 16, at + 32)}`);
    places.set(name, [start + Number(buf.readBigUInt64LE(at)), Number(buf.readBigUInt64LE(at + 8))]);
    at += 36;
  }
  return { engine, files: out, read: (name) => { const [from, size] = places.get(name) ?? [0, 0]; return buf.subarray(from, from + size); },
    /** The first file that has these bytes in it, or "". */
    holder: (bytes) => { for (let at = buf.indexOf(bytes); at >= 0; at = buf.indexOf(bytes, at + 1)) for (const [name, [from, size]] of places) if (at >= from && at + bytes.length <= from + size) return name; return ""; } };
}

/** Files that export_presets.cfg keeps out of the package. An imported one goes by its name and the MD5 of its path. */
export function heldIn(files, presets) {
  const held = (/^exclude_filter="([^"]*)"/m.exec(presets)?.[1] ?? "").split(",").map((s) => s.trim()).filter((s) => s && !s.includes("*"));
  const there = [...files.keys()];
  const imported = (h) => `.godot/imported/${basename(h)}-${createHash("md5").update(`res://${h}`).digest("hex")}.`;
  return { listed: held.length, found: held.filter((h) => there.some((f) => f === h || f.startsWith(imported(h)))) };
}

export function openNative(dir) {
  const names = readdirSync(dir), one = (re, what) => {
    const f = names.filter((n) => re.test(n));
    if (f.length !== 1) throw new Error(`${f.length} ${what} in ${basename(dir)}, there should be one`);
    return { file: f[0], data: readFileSync(join(dir, f[0])) };
  };
  const game = one(/^Veyrmarch.*\.msix$/i, "game packages"), cer = one(/\.cer$/i, "certificates"), dep = one(/^Microsoft\..*\.appx$/i, "dependencies");
  const entries = zipEntries(game.data), get = (n) => entries.find((e) => e.name === n)?.data(), again = entries.find((e, i) => entries.findIndex((x) => x.name.toLowerCase() === e.name.toLowerCase()) < i);
  if (again) throw new Error(`the package lists ${again.name} twice`);
  return { dir, game, dep, entries, get, cert: new X509Certificate(cer.data), app: manifest(get("AppxManifest.xml").toString("utf8")),
    depApp: manifest(zipEntries(dep.data).find((e) => e.name === "AppxManifest.xml").data().toString("utf8")), pck: pckFiles(get("Veyrmarch.pck")) };
}

export function checkNative(p, { over = null, presets = "", now = new Date() } = {}) {
  const out = [], check = (name, ok, note = "") => out.push({ name, ok: !!ok, note: plain(note) }), tell = (name, note) => out.push({ name, ok: true, info: true, note: plain(note) });
  const id = p.app.identity, need = p.app.dependencies[0] ?? {}, has = p.depApp.identity;
  check("app identity", id.Name === NATIVE.name && id.Publisher === NATIVE.publisher && id.ProcessorArchitecture === "x64", `${id.Name} ${id.Publisher} ${id.ProcessorArchitecture}`);
  check("file name has the version", p.game.file === `Veyrmarch_${id.Version}_x64.msix`, p.game.file);
  check("capabilities", [...p.app.capabilities].sort().join() === [...NATIVE.capabilities].sort().join(), p.app.capabilities.join(", "));
  const missing = NATIVE.files.filter((f) => !p.get(f)?.length);
  check("app, engine and game are in it", !missing.length, missing.join(", "));
  const map = blockMapProblem(p.entries);
  check("block map", !map, map);
  const signature = signatureProblem(p.game.data, p.entries, p.cert);
  check("signature", !signature, signature || p.cert.fingerprint.replaceAll(":", ""));
  check("certificate is the publisher's and in date", p.cert.subject === id.Publisher && now >= new Date(p.cert.validFrom) && now <= new Date(p.cert.validTo), `${p.cert.subject}, to ${p.cert.validTo}`);
  check("the one dependency is beside it", p.app.dependencies.length === 1 && need.Name === NATIVE.dependency && has.Name === need.Name && has.ProcessorArchitecture === "x64" && versionAtLeast(has.Version, need.MinVersion), `${has.Name} ${has.Version}, needs ${need.MinVersion}`);
  if (presets) {
    const { listed, found } = heldIn(p.pck.files, presets);
    check("no recording whose licence is held", listed && !found.length, found.length ? `${found.length} of ${listed}: ${found.slice(0, 4).join(", ")}...` : `none of ${listed}`);
  }
  if (!over) return out;
  const old = over.app.identity;
  check("updates the same app", old.Name === id.Name && old.Publisher === id.Publisher, `${old.Name} ${old.Publisher}`);
  check("version goes up", !versionAtLeast(old.Version, id.Version), `${old.Version} -> ${id.Version}`);
  tell("certificate", p.cert.fingerprint === over.cert.fingerprint ? "the same" : `changed from ${over.cert.fingerprint.replaceAll(":", "")}`);
  tell("dependency", sha(p.dep.data).equals(sha(over.dep.data)) ? "the same file" : "another file: add it with the .msix");
  const same = (n) => { const a = p.get(n), b = over.get(n); return a && b && sha(a).equals(sha(b)); };
  const names = new Set([...p.entries, ...over.entries].map((e) => e.name));
  tell("changed in the package", [...names].filter((n) => !same(n) && !/^Appx(BlockMap|Signature|Metadata)/.test(n)).join(", ") || "nothing");
  const a = p.pck.files, b = over.pck.files, scripts = (m, n) => [...m.keys()].filter((f) => /\.gd[ce]?$/.test(f) && !n.has(f));
  tell("game files", `${b.size} -> ${a.size}: ${[...a.keys()].filter((f) => !b.has(f)).length} new, ${[...b.keys()].filter((f) => !a.has(f)).length} gone, ${[...a].filter(([f, v]) => b.has(f) && b.get(f) !== v).length} changed`);
  const gone = scripts(b, a);
  // a script that is gone is a part of the game the player had: renamed on purpose, or built from the wrong branch
  check("no part of the game is lost", !gone.length, gone.length ? `${gone.length} scripts are gone: ${gone.slice(0, 6).join(", ")}...` : "");
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), option = (n) => { const at = args.indexOf(n); return at < 0 ? "" : args.splice(at, 2)[1] ?? ""; };
  const over = option("--over"), presets = option("--presets");
  let failed = 1;
  try {
    if (nodeProblem()) throw new Error(nodeProblem());
    if (args.length !== 1) throw new Error("give one folder: validate-native.mjs <folder with the .msix> [--over <folder>] [--presets <export_presets.cfg>]");
    const results = checkNative(openNative(args[0]), { over: over ? openNative(over) : null, presets: presets ? readFileSync(presets, "utf8") : "" });
    for (const r of results) console.log(`${r.info ? "note" : r.ok ? "ok  " : "FAIL"} ${r.name}${r.note ? `: ${r.note}` : ""}`);
    failed = results.filter((r) => !r.ok).length;
    console.log(failed ? `${failed} FAILED. Do not install it. Send: this whole output and the CI run's link.` : "all checks passed");
  } catch (e) {
    console.log(`FAIL the package can be read: ${plain(e.message)}\nDo not install it. Download it again into a new folder; if it fails the same way, Send: this whole output and the CI run's link.`);
  }
  process.exitCode = failed ? 1 : 0;
}
