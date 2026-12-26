// Checks an Xbox Developer Mode package before (and just after) it goes on a console. No dependencies.
//   node xbox/validate/validate-package.mjs <download folder, unzipped>     the package, and whether it updates the installed one
//   node xbox/validate/validate-package.mjs --report renderer.json          what the console itself reported after launch
//   node xbox/validate/validate-package.mjs --source xbox/Veyrmarch [--game web/src]   what the shell and game call, and what each needs
//   node xbox/validate/validate-package.mjs --describe <download folder>    the record to keep in installed.json once it is on
// Options: --same-cert (a changed certificate fails), --version 0.1.N.0 (the version the report must come from).
// It does not check the signature cryptographically (signtool does that in CI) and it cannot make an app a Game:
// that is set on the console, and only the report shows whether it took.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import * as zlib from "node:zlib";
import { createHash } from "node:crypto";
import { X509Certificate } from "node:crypto";
import { pathToFileURL } from "node:url";
import { followImports, MICROPHONE, pageParts, scanScripts } from "./scan-web.mjs";
import { startupChecks } from "./safe-startup.mjs";

/** zlib.crc32 is what decides it: Node 22.2 and later have it. */
export const nodeProblem = (version = process.versions.node, has = zlib.crc32, since = "22.2") =>
  typeof has === "function" ? "" : `this check needs Node ${since} or newer, and this is Node ${version}. Install a current Node from nodejs.org and run the same command again.\n     Send, only if it still fails: this whole output and what \`node -v\` prints.`;

/** One line of plain text, whatever a damaged file put in a name or message. */
export const plain = (text) => {
  const s = String(text).replace(/[^\x20-\x7e]+/g, "?");
  return s.length > 300 ? `${s.slice(0, 300)}...` : s;
};

export const EXPECT = {
  name: "Veyrmarch.Shell", publisher: "CN=Veyrmarch", capabilities: ["internetClient"],
  /** what 0.1.6.0 asks of the console; WinUI 2.8 needs no less, and more could shut a console out */
  minOs: "10.0.17763.0", warnDays: 90,
  dependencies: ["Microsoft.NET.Native.Framework.2.2", "Microsoft.NET.Native.Runtime.2.2", "Microsoft.UI.Xaml.2.8", "Microsoft.VCLibs.140.00", "Microsoft.VCLibs.140.00.UWPDesktop"],
};
const thumbprint = (cert) => cert.fingerprint.replaceAll(":", "").toLowerCase();
const CODE_SIGNING = "1.3.6.1.5.5.7.3.3";
const KEY_FILES = /\.(pfx|p12|pvk|key|pem|snk)$|(^|\/)\.env/i;
const SECRETS = [
  ["Supabase service role", /service_role/],
  ["Supabase secret key", /sb_secret_[A-Za-z0-9_-]/],
  ["a signed token (JWT)", /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{10,}\./],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

/** Entries of a zip (an .msix is one, usually written as zip64): [{ name, data() }]. */
export function zipEntries(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file (a cut-off or failed download?)");
  let count = buf.readUInt16LE(end + 10), at = buf.readUInt32LE(end + 16);
  if (end >= 20 && buf.readUInt32LE(end - 20) === 0x07064b50) {
    const z = Number(buf.readBigUInt64LE(end - 12));
    count = Number(buf.readBigUInt64LE(z + 32));
    at = Number(buf.readBigUInt64LE(z + 48));
  }
  const out = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error("damaged zip directory");
    const method = buf.readUInt16LE(at + 10), nameLen = buf.readUInt16LE(at + 28), extraLen = buf.readUInt16LE(at + 30);
    let csize = buf.readUInt32LE(at + 20), offset = buf.readUInt32LE(at + 42);
    const usize = buf.readUInt32LE(at + 24);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    for (let e = at + 46 + nameLen, stop = e + extraLen; e + 4 <= stop; e += 4 + buf.readUInt16LE(e + 2)) {
      if (buf.readUInt16LE(e) !== 1) continue;
      // zip64: only the fields that overflowed are present, in this order
      let p = e + 4;
      const next = () => { const n = Number(buf.readBigUInt64LE(p)); p += 8; return n; };
      if (usize === 0xffffffff) next();
      if (csize === 0xffffffff) csize = next();
      if (offset === 0xffffffff) offset = next();
    }
    const where = offset, sum = buf.readUInt32LE(at + 16);
    const size = usize;
    let kept;
    out.push({
      name: decodeURIComponent(name),
      data() {
        if (kept) return kept;
        const start = where + 30 + buf.readUInt16LE(where + 26) + buf.readUInt16LE(where + 28);
        const raw = buf.subarray(start, start + csize);
        const data = method === 0 ? raw : zlib.inflateRawSync(raw);
        if (zlib.crc32(data) !== sum || (size !== 0xffffffff && data.length !== size)) throw new Error(`${name} is damaged (checksum does not match)`);
        return kept = data;
      },
    });
    at += 46 + nameLen + extraLen + buf.readUInt16LE(at + 32);
  }
  return out;
}

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]));

export function manifest(xml) {
  const x = xml.replace(/<!--[\s\S]*?-->/g, "");
  const all = (name) => [...x.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b([^>]*?)/?>`, "g"))].map((m) => attrs(m[1]));
  const block = /<Capabilities>([\s\S]*?)<\/Capabilities>/.exec(x)?.[1] ?? "";
  return {
    identity: all("Identity")[0] ?? {},
    families: all("TargetDeviceFamily"),
    dependencies: all("PackageDependency"),
    applications: all("Application"),
    capabilities: [...block.matchAll(/<([\w:]+)\s+Name="([^"]*)"/g)].map((m) => (m[1] === "Capability" ? m[2] : `${m[1]} ${m[2]}`)),
  };
}

export function versionAtLeast(have, need) {
  const a = String(have).split(".").map(Number), b = String(need).split(".").map(Number);
  for (let i = 0; i < 4; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
}

// every failure says the next step first, then what to send back if that does not settle it
const DOWNLOAD = "Next: do not install it. Download the zip again from the same CI run, unzip it into a new folder and run this again. If it fails the same way, Send: this whole output, the name and size in bytes of the zip, and the CI run link.";
const RENAMED = "Next: do not install it. Unzip the zip again into a new folder, rename nothing, and run this again. If it fails the same way, Send: this whole output, the zip's name and the CI run link.";
const BUILD = "Next: do not install it, and downloading again will not help: it needs a new build. Send: this whole output and the link of the CI run it came from.";
const KEEP = "Next: do not install it over your game, and do not uninstall anything. Keep what is on the console until there is a build with a higher version. Send: this whole output, the CI run link, and the version on the console (Dev Home > Veyrmarch > View details).";
const SHOW = "Next: start Veyrmarch, wait a minute, and download renderer.json again (TRIAGE.md, \"No renderer.json\"). If it is still not there, Send: a photo of the report box, the console model, and whether renderer.json is listed under LocalAppData > Veyrmarch.Shell > LocalState in Device Portal.";
const REPORT = "Send: renderer.json itself, a photo of the report box, the console model and the package version you installed.";
const AGAIN = `Next: keep it installed, and find this line's row in TRIAGE.md. ${REPORT}`;
const INCOMPLETE = "Next: do not install it. Unzip the zip again into a new folder, wait until it has finished, and run this again. Download the zip again if files are still missing. If they still are, Send: this whole output, the zip's name and size in bytes, and the CI run link.";
/** The last package made without Safe Startup: everything above it must have it. */
export const UNGUARDED = "0.1.6.0";
export const MENU_FPS = 20, MENU_WORST_MS = 500;
const script = (text) => text.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
const bridgeFiles = (shell) => ["bridge.js", "diag.js"].map((f) => join(shell, "Bridge", f));

/** The shell's own scripts, from its source, run and judged. */
export function checkStartup(shell) {
  const [bridge, diag] = bridgeFiles(shell).map((f) => script(readFileSync(f, "utf8")));
  return sendFor(startupChecks(bridge, diag));
}

/** A package above 0.1.6.0: its scripts must be the reviewed source's, and that source must start safely. */
export function checkPackageStartup(dir, source) {
  let version;
  try { version = describe(dir).version; } catch { return []; } // no package to read: the other checks have said so
  if (versionAtLeast(UNGUARDED, version)) return [];
  const results = [];
  if (!source || !bridgeFiles(source).every((f) => existsSync(f))) {
    return sendFor([{ name: "Safe Startup: checked against the shell's source", ok: false, note: `${version} is above ${UNGUARDED}: add --source <shell folder> holding Bridge/bridge.js and diag.js` }]);
  }
  const app = files(dir).filter((f) => /\.msix$/i.test(f)).map(opened).find((p) => p.identity.Name === EXPECT.name);
  const differ = bridgeFiles(source).filter((f) => {
    const inside = app.entries.find((e) => e.name === `Bridge/${basename(f)}`);
    return !inside || script(inside.data().toString("utf8")) !== script(readFileSync(f, "utf8"));
  });
  results.push({ name: "Safe Startup: the package's scripts are the source's", ok: !differ.length, note: differ.map((f) => basename(f)).join(", ") });
  return sendFor([...results, ...checkStartup(source)]);
}

/** Matched in order against a failed check's name. A test holds that every failure has one. */
export const SEND = [
  [/renderer\.json from the console/, SHOW],
  [/report is from the build/, `Next: close Veyrmarch fully, open it, wait a minute, download renderer.json again and run this again. ${REPORT}`],
  [/report is from a console/, `Next: download renderer.json from the Xbox's Device Portal, not from a computer, and run this again. ${REPORT}`],
  [/running as a Game/, `Next: set the app type to Game in Dev Home (View details), restart Veyrmarch and download the report again. ${REPORT}`],
  [/graphics chip/, `${AGAIN} Also say whether the same place is smooth in the console's Edge browser.`],
  [/Xbox mode/, `${AGAIN} Also a photo of the title screen.`],
  [/^microphone/, "Next: do not release this until the voice chat question is decided. Send: this whole output, the name of the branch, and whether voice chat is meant to work on Xbox. Nothing on the console needs doing."],
  [/^Safe Startup: (checked|the package)/, "Next: do not install it. Run this again with --source pointing at the shell folder of the exact commit CI built. Send, if it still fails: this whole output and the CI run link.".replace("Send, if it still fails:", "If it still fails, Send:")],
  [/^Safe Startup/, "Next: do not release this build; the shell needs the safeguard named here. Send: this whole output to whoever owns the shell. Nothing on the console needs doing."],
  [/menu answers/, `Next: keep it installed; lower Settings > Graphics to Low if the menu lets you, and report again. ${REPORT}`],
  [/certificate has/, "Next: check the date on the console and on this machine, correct it and run this again. If the dates are right, do not install: it needs a new build. Send: this whole output and both dates."],
  [/installed app|installed one|thumbprint/, KEEP],
  [/file name/, RENAMED],
  [/not one file/, "Next: run this again with the folder that holds the .msix. If it still fails, Send: this whole output."],
  [/folder can be read/, "Next: give the path of the unzipped folder (the one holding the .msix) and run this again. If it still fails, Send: this whole output."],
  [/^dependency .* is in the folder|public certificate/, INCOMPLETE],
  [/opens$|unpacks|block map|SHA256SUMS|exactly one Veyrmarch|certificate can be read/, DOWNLOAD],
  [/./, BUILD],
];
const sendFor = (results) => {
  for (const r of results) if (!r.ok) r.send ??= SEND.find(([re]) => re.test(r.name))[1];
  return results;
};

const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));

/** AppxBlockMap.xml lists every file of a package with its size and the SHA-256 of each 64 KB: Windows holds it to that at install. */
export function blockMapProblem(entries) {
  const map = entries.find((e) => e.name === "AppxBlockMap.xml");
  if (!map) return "no AppxBlockMap.xml";
  const own = /^(AppxBlockMap\.xml|AppxSignature\.p7x|\[Content_Types\]\.xml|AppxMetadata\/CodeIntegrity\.cat)$/;
  const unnamed = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  const left = new Map(entries.filter((e) => !own.test(unnamed(e.name)) && !e.name.endsWith("/")).map((e) => [unnamed(e.name), e]));
  const listed = [...map.data().toString("utf8").matchAll(/<File\s([^>]*?)(?:\/>|>([\s\S]*?)<\/File>)/g)];
  if (!listed.length) return "the block map lists nothing";
  for (const [, tag, body = ""] of listed) {
    const { Name = "", Size } = attrs(tag);
    const name = Name.replaceAll("\\", "/").replaceAll("&amp;", "&");
    const entry = left.get(name);
    if (!entry) return `${name} is listed but not in the package, or listed twice`;
    left.delete(name);
    const data = entry.data();
    if (data.length !== Number(Size)) return `${name} is ${data.length} bytes, the block map says ${Size}`;
    const hashes = [...body.matchAll(/<Block\s[^>]*?Hash="([^"]*)"/g)].map((m) => m[1]);
    const real = [];
    for (let at = 0; at < data.length; at += 65536) real.push(createHash("sha256").update(data.subarray(at, at + 65536)).digest("base64"));
    if (hashes.join() !== real.join()) return `${name} is not the file the block map was made from`;
  }
  return left.size ? `${[...left.keys()][0]} is in the package but not in the block map` : "";
}

/** Downloads after 0.1.6.0 carry SHA256SUMS.txt: when it is there, the copy must match it. */
function checkSums(dir, all, check) {
  const sums = all.find((f) => basename(f) === "SHA256SUMS.txt");
  if (!sums) return;
  const listed = new Map([...readFileSync(sums, "utf8").matchAll(/^([0-9a-f]{64}) [ *]([^\r\n]+)/gim)].map((m) => [m[2].trim(), m[1].toLowerCase()]));
  const wrong = [];
  for (const [name, hash] of listed) {
    const file = all.find((f) => basename(f) === name);
    if (!file || createHash("sha256").update(readFileSync(file)).digest("hex") !== hash) wrong.push(name);
  }
  for (const f of all.filter((x) => /\.(msix|appx|cer)$/i.test(x))) if (!listed.has(basename(f))) wrong.push(`${basename(f)} (not listed)`);
  check("the files match SHA256SUMS.txt", listed.size && !wrong.length, wrong.join(", "));
}

function opened(path) {
  const entries = zipEntries(readFileSync(path));
  const m = entries.find((e) => e.name === "AppxManifest.xml");
  if (!m) throw new Error("no AppxManifest.xml inside");
  return { path, entries, ...manifest(m.data().toString("utf8")) };
}

/** Someone who points at one file: say what that file is for, in Device Portal terms. */
const WRONG_FILE = [
  [/\.zip$/i, "this is the download still packed: unzip it, then use the folder. Device Portal cannot install a .zip"],
  [/\.cer$/i, "this is the certificate: the Xbox does not need it. In Device Portal, Add takes Veyrmarch_..._x64.msix first"],
  [/^Microsoft\..*\.appx$/i, "this is a dependency, not the game: in Device Portal choose Veyrmarch_..._x64.msix first, then add this with the other Microsoft files"],
  [/\.msix$/i, "this is the right file to pick in Device Portal; to check it, give the folder that holds it"],
  [/./, "this is a file, not the unzipped download folder"],
];

const LITTER = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\._[^\/]*)$|(^|\/)__MACOSX\//i;
const HALF = /\.(crdownload|part|partial|download)$/i;
const BELONGS = /\.(msix|appx|cer)$|(^|\/)(INSTALL\.txt|SHA256SUMS\.txt)$/i;

/** No package at all: say which of the usual reasons it is. */
function noPackage(there) {
  const [note, next] = !there.length ? ["the folder is empty", "Next: unzip the zip from the CI run into this folder (or give the folder you unzipped it into) and run this again."]
    : there.some((f) => HALF.test(f)) ? ["the download has not finished", "Next: wait for the download to finish, unzip it, and run this again with the unzipped folder."]
    : there.some((f) => /\.zip$/i.test(f)) ? ["the download is still zipped", "Next: unzip it and run this again with the unzipped folder."]
    : ["there is no .msix here", "Next: give the folder you unzipped the download into (it holds Veyrmarch_..._x64.msix) and run this again. If it has no .msix, unzip the zip again."];
  return { name: "exactly one Veyrmarch package", ok: false, note, send: `${next} If it still fails, Send: this whole output and the names of the files in the folder.` };
}

/** Two downloads in one place: say which files, so the wrong one is not picked. */
function twoPackages(games) {
  return {
    name: "exactly one Veyrmarch package", ok: false, note: `${games.length} game packages here: ${games.slice(0, 4).join(", ")}`,
    send: "Next: do not install from this folder. Make a new empty folder, unzip only the newest zip into it, and run this again with that folder. If it still fails, Send: this whole output and the names of the zips you downloaded.",
  };
}

export function checkShip(dir, options) {
  const results = [];
  if (existsSync(dir) && statSync(dir).isFile()) {
    return sendFor([{ name: "the path given is the unzipped folder, not one file", ok: false, note: WRONG_FILE.find(([re]) => re.test(basename(dir)))[1] }]);
  }
  try {
    const there = files(dir).map((f) => f.slice(dir.length + 1).replaceAll("\\", "/")).filter((f) => !LITTER.test(f));
    if (!there.some((f) => /\.msix(bundle)?$/i.test(f))) return sendFor([noPackage(there)]);
    const games = there.filter((f) => /(^|\/)veyrmarch[^/]*\.msix$/i.test(f)).sort();
    if (games.length > 1) return sendFor([twoPackages(games)]);
    shipChecks(dir, results, options);
    // a zip unzipped twice leaves the files a folder down, where Device Portal's file picker will not show them at first
    const folders = [...new Set(there.filter((f) => /\.(msix|appx|cer)$/i.test(f) && f.includes("/")).map((f) => f.slice(0, f.lastIndexOf("/") + 1)))];
    if (folders.length) results.push({ name: "some of the download is in a folder inside this one", ok: true, warn: true, note: `${folders.slice(0, 3).join(", ")}. Next: in Device Portal's Add, open that folder to pick the files` });
    // extra files do no harm on their own, but are not to be picked in Device Portal
    const odd = there.filter((f) => !BELONGS.test(f) && !/\.(msix|appx)bundle$/i.test(f));
    if (odd.length) results.push({ name: "files here that are not part of the download", ok: true, warn: true, note: `${odd.slice(0, 5).join(", ")}${odd.length > 5 ? ` and ${odd.length - 5} more` : ""}. Next: leave them out of Device Portal's Add` });
  } catch (e) {
    results.push({ name: "the folder can be read to the end", ok: false, note: e.message });
  }
  return sendFor(results);
}

function shipChecks(dir, results, { installed = null, sameCert = false, now = new Date() } = {}) {
  const check = (name, ok, note = "") => { results.push({ name, ok: !!ok, note }); return !!ok; };
  const all = files(dir);
  const packages = [];
  for (const p of all.filter((f) => /\.(msix|appx)$/i.test(f))) {
    try { packages.push(opened(p)); } catch (e) { check(`${basename(p)} opens`, false, e.message); }
  }
  let whole = true;
  for (const p of packages) {
    try { for (const e of p.entries) e.data(); } catch (e) { whole = check(`${basename(p.path)} unpacks whole`, false, e.message); }
  }
  for (const p of packages) {
    if (!whole) break;
    const wrong = blockMapProblem(p.entries);
    check(`${basename(p.path)} matches its own block map`, !wrong, wrong);
  }
  const bundles = all.filter((f) => /\.(msix|appx)bundle$/i.test(f));
  check("no bundle: the build makes one package", !bundles.length, bundles.map((f) => basename(f)).join(", "));
  checkSums(dir, all, check);
  const mine = packages.filter((p) => p.identity.Name === EXPECT.name);
  if (!check("exactly one Veyrmarch package", mine.length === 1, `found ${mine.length}`) || !whole) return;
  const app = mine[0], id = app.identity;
  const names = app.entries.map((e) => e.name);

  // what Charlie picks in Device Portal is a file name: it must say what is inside
  const stem = `${EXPECT.name.split(".")[0]}_${id.Version}_${id.ProcessorArchitecture}`;
  check("package file name matches its manifest", basename(app.path) === `${stem}.msix`, `${basename(app.path)}, manifest says ${stem}.msix`);
  const certNames = all.filter((f) => /\.cer$/i.test(f)).map((f) => basename(f));
  check("certificate file name matches the package", certNames.every((f) => f === `${stem}.cer`), `${certNames.join(", ")}, wanted ${stem}.cer`);

  check("publisher is CN=Veyrmarch (updates keep saves)", id.Publisher === EXPECT.publisher, id.Publisher);
  check("version has four numbers", /^\d+\.\d+\.\d+\.\d+$/.test(id.Version ?? ""), id.Version);
  check("architecture is x64", id.ProcessorArchitecture === "x64", id.ProcessorArchitecture);
  check("targets Windows.Universal (or Xbox)", app.families.some((f) => /^Windows\.(Universal|Xbox)$/.test(f.Name)), app.families.map((f) => f.Name).join(", "));
  check("capabilities are internetClient only", app.capabilities.join() === EXPECT.capabilities.join(), app.capabilities.join(", ") || "none");
  for (const f of ["Veyrmarch.exe", "resources.pri", "Bridge/bridge.js", "Bridge/diag.js"]) check(`holds ${f}`, names.includes(f));
  const pngs = app.entries.filter((e) => /^Assets\/.*\.png$/i.test(e.name));
  check("pictures are real PNGs, not LFS pointers", pngs.length >= 5 && pngs.every((e) => e.data().subarray(1, 4).toString() === "PNG"), `${pngs.length} pictures`);

  const own = app.entries.filter((e) => /\.(js|html)$|^Veyrmarch\.(exe|dll)$/i.test(e.name));
  const mic = own.filter((e) => {
    const bytes = e.data();
    const text = `${bytes.toString("latin1")}\n${bytes.toString("utf16le")}\n${bytes.subarray(1).toString("utf16le")}`;
    return /\b(getUserMedia|mediaDevices|SpeechRecognition|webkitSpeechRecognition|MediaCapture|AudioGraph)\b/.test(text);
  }).map((e) => e.name);
  if (has(app.capabilities, "microphone")) mic.push("AppxManifest.xml");
  check("microphone: the package does not ask for or use one", !mic.length, mic.length ? `${mic.join(", ")}: the shell refuses the page's permission request, so voice will not work on Xbox` : "");

  const onXbox = (f) => /^Windows\.(Universal|Xbox)$/.test(f.Name);
  const min = app.families.find(onXbox)?.MinVersion ?? "";
  const tested = app.families.find(onXbox)?.MaxVersionTested ?? "";
  check(`asks no newer or older console system than ${EXPECT.minOs}`, min === EXPECT.minOs && versionAtLeast(tested, min), `MinVersion ${min || "none"}, tested to ${tested || "none"}`);
  const start = app.applications.map((a) => a.Executable);
  check("starts a program that is in the package", start.length === 1 && names.includes(start[0]), start.join(", ") || "none");

  const needs = app.dependencies.map((d) => d.Name).sort();
  check("declares the five expected dependencies", needs.join() === [...EXPECT.dependencies].sort().join(), needs.join(", ") || "none");
  for (const d of app.dependencies) {
    const hit = packages.find((p) => p.identity.Name === d.Name && /^(x64|neutral)$/i.test(p.identity.ProcessorArchitecture ?? "neutral") && versionAtLeast(p.identity.Version, d.MinVersion));
    check(`dependency ${d.Name} >= ${d.MinVersion} is in the folder, x64`, hit, hit ? basename(hit.path) : "missing, too old, or wrong architecture");
    if (!hit) continue;
    check(`dependency ${d.Name} is from the publisher the app asks for`, !d.Publisher || hit.identity.Publisher === d.Publisher, hit.identity.Publisher);
    const family = hit.families.find((f) => onXbox(f) && versionAtLeast(min, f.MinVersion));
    check(`dependency ${d.Name} installs on the same consoles`, family, hit.families.map((f) => `${f.Name} ${f.MinVersion ?? ""}`).join(", ") || "no device family");
  }

  const extra = packages.filter((p) => p !== app && !EXPECT.dependencies.includes(p.identity.Name));
  check("no unexpected package beside it", !extra.length, extra.map((p) => basename(p.path)).join(", "));

  const stray = [...all.map((f) => f.slice(dir.length + 1).replaceAll("\\", "/")), ...names].filter((f) => KEY_FILES.test(f));
  check("no private key or .env files", !stray.length, stray.join(", "));
  const found = new Set();
  for (const e of app.entries) {
    const raw = e.data();
    // .NET keeps its strings as UTF-16, so look both ways, and at both alignments
    for (const text of [raw.toString("latin1"), raw.toString("utf16le"), raw.subarray(1).toString("utf16le")])
      for (const [what, re] of SECRETS) if (re.test(text)) found.add(`${what} in ${e.name}`);
  }
  check("no secrets inside the package", !found.size, [...found].join("; "));

  const sig = app.entries.find((e) => e.name === "AppxSignature.p7x");
  check("package is signed", sig);
  const cers = all.filter((f) => /\.cer$/i.test(f));
  if (check("one public certificate beside it", cers.length === 1, `found ${cers.length}`)) {
    try {
      const cert = new X509Certificate(readFileSync(cers[0]));
      check("certificate subject matches the publisher", cert.subject === id.Publisher, cert.subject);
      check("certificate is for code signing", cert.keyUsage?.includes(CODE_SIGNING));
      const days = Math.floor((new Date(cert.validTo) - now) / 86_400_000);
      check("certificate has started", new Date(cert.validFrom) <= now, `from ${cert.validFrom}`);
      const inDate = check("certificate has not expired", new Date(cert.validTo) > now, `${days} days left, to ${cert.validTo}`);
      // the package has no timestamp: once the certificate is out of date it may no longer install
      if (inDate && days < EXPECT.warnDays) Object.assign(results.at(-1), { warn: true });
      check("certificate is the one that signed the package", sig && sig.data().includes(cert.raw));
      if (installed) checkUpdate(results, id, thumbprint(cert), installed, sameCert, dependencyHashes(all));
    } catch (e) {
      check("certificate can be read", false, e.message);
    }
  }
}

/** Namespaces (and, for code that writes them in full, types) the shell may call, and the capability each needs. null: none. */
export const SHELL_APIS = {
  System: null, "System.Collections.Generic": null, "System.Globalization": null, "System.IO": null, "System.Linq": null,
  "System.Reflection": null, "System.Threading.Tasks": null,
  "Microsoft.UI.Xaml.Controls": null, "Microsoft.Web.WebView2.Core": null,
  "Windows.ApplicationModel": null, "Windows.ApplicationModel.Activation": null, "Windows.Data.Json": null, "Windows.Foundation": null,
  "Windows.Gaming.Input": null, "Windows.Storage": null, "Windows.System": null, "Windows.System.Profile": null,
  "Windows.System.Profile.AnalyticsInfo": null, "Windows.UI.Core": null, "Windows.UI.ViewManagement": null,
  "Windows.UI.Xaml": null, "Windows.UI.Xaml.Controls": null, "Windows.UI.Xaml.Media": null,
  "Windows.Devices.Geolocation": "location", "Windows.Media.Capture": "microphone", "Windows.Media.Audio": "microphone",
  "Windows.Devices.Bluetooth": "bluetooth", "Windows.Devices.Usb": "usb", "Windows.Devices.SerialCommunication": "serialcommunication",
  "Windows.Devices.HumanInterfaceDevice": "humaninterfacedevice", "Windows.Devices.Radios": "radios",
  "Windows.ApplicationModel.Contacts": "contacts", "Windows.ApplicationModel.Appointments": "appointments",
};
/** Types that need more than their namespace does. */
export const GATED = [
  [/\b(MediaCapture|AudioGraph)\b/, "microphone"],
  [/\bGeolocator\b/, "location"],
  [/\b(StreamSocketListener|DatagramSocket)\b/, "privateNetworkClientServer"],
  [/\bKnownFolders\.PicturesLibrary\b/, "picturesLibrary"],
  [/\bKnownFolders\.(MusicLibrary|VideosLibrary)\b/, "musicLibrary or videosLibrary"],
  [/\bKnownFolders\.RemovableDevices\b/, "removableStorage"],
];
/** The page's side. "ok" works in the shell; anything else asks permission, and the shell refuses every request. */
export const WEB_APIS = {
  getGamepads: "ok", vibrate: "ok", userAgent: "ok", serviceWorker: "ok", share: "ok", webdriver: "ok", language: "ok", onLine: "ok",
  maxTouchPoints: "ok", hardwareConcurrency: "ok", deviceMemory: "ok", platform: "ok", standalone: "ok",
  "clipboard.writeText": "ok", clipboard: "ok", requestFullscreen: "ok", requestPointerLock: "ok",
  "clipboard.read": "clipboard", "clipboard.readText": "clipboard", locks: "ok", gamepadInputEmulation: "ok",
  mediaDevices: "microphone", getUserMedia: "microphone", allowMicrophone: "microphone", webkitGetUserMedia: "microphone", mozGetUserMedia: "microphone",
  SpeechRecognition: "microphone", webkitSpeechRecognition: "microphone",
  geolocation: "location", Notification: "notifications", requestMIDIAccess: "MIDI", bluetooth: "bluetooth", usb: "USB",
};

/** A device capability is listed as "DeviceCapability microphone". */
const has = (declared, cap) => declared.some((c) => c === cap || c.endsWith(` ${cap}`));

/** The page's microphone is only real if the shell declares it and grants the page's request for it. */
const microphoneCheck = (places, declared, shellCode) => {
  const grants = /CoreWebView2PermissionKind\.Microphone/.test(shellCode) && /CoreWebView2PermissionState\.Allow/.test(shellCode);
  const ok = !places.length || (has(declared, "microphone") && grants);
  const lacks = [has(declared, "microphone") ? "" : "declares no microphone capability", grants ? "" : "refuses the page's permission request"].filter(Boolean).join(" and ");
  return { name: "microphone: nothing needs one the shell cannot give", ok, note: ok ? "" : `needed by ${places.slice(0, 6).join(", ")}; the shell ${lacks}, so voice will not work on Xbox` };
};

const sources = (all, ext) => all.filter((f) => ext.test(f) && !/[\\/](bin|obj|node_modules)[\\/]|\.test\./.test(f));
const read = (all, ext) => sources(all, ext).map((f) => readFileSync(f, "utf8")).join("\n");

/** The npm scripts the game imports: what they ask of the browser is reported per package. Returns where they need the microphone. */
function thirdParty(gameFiles, read, short, note, results, wasm) {
  // what a build starts from; a folder without one has every file followed
  const starts = gameFiles.filter((f) => /^(main\.[jt]sx?|.*worker\.[jt]s)$/.test(basename(f)));
  const { third, own, unfollowed } = followImports(starts.some((f) => basename(f).startsWith("main.")) ? starts : gameFiles);
  for (const what of unfollowed) note(`unknown route: import not followed: ${what}`, "not checked");
  const done = new Set(read.map((f) => resolve(f)));
  const outside = own.filter((f) => !done.has(f) && /\.[cm]?[jt]sx?$/.test(f)).map((f) => ({ path: short(f), pkg: "(the game's own, outside the folder)", text: readFileSync(f, "utf8") }));
  const mic = new Set(), packages = new Map();
  for (const f of [...third, ...outside]) (packages.get(f.pkg) ?? packages.set(f.pkg, []).get(f.pkg)).push(f);
  for (const [pkg, group] of packages) {
    const { uses, unchecked, wasm: named } = scanScripts(group);
    wasm.push(...named);
    for (const [use, where] of [...uses].sort()) {
      if (MICROPHONE.test(use)) for (const x of where) mic.add(x);
      else if (WEB_APIS[use] !== "ok") note(`third-party ${pkg}: navigator.${use} in ${where.length} file(s)`, `first at ${where[0]}: ${Object.hasOwn(WEB_APIS, use) ? `asks for ${WEB_APIS[use]}, which the shell refuses` : "not checked"}`);
    }
    const kinds = new Map();
    for (const what of unchecked) {
      const [kind, where = ""] = what.split(" at ");
      (kinds.get(kind) ?? kinds.set(kind, []).get(kind)).push(where);
    }
    for (const [kind, where] of kinds) note(`third-party ${pkg}: ${kind} x${where.length}`, `${where[0] ? `first at ${where[0]}: ` : ""}not checked`);
  }
  results.push({ name: `npm scripts the game imports were read: ${third.length} files from ${new Set(third.map((f) => f.pkg)).size} packages`, ok: true, note: "" });
  return [...mic].sort();
}

/** One line for each WebAssembly file named or found, and one for the scripts that load any: none of it is read. */
function noteWebAssembly(wasm, note) {
  const byName = new Map();
  for (const { name, where } of wasm) (byName.get(name) ?? byName.set(name, new Set()).get(name)).add(where);
  for (const [name, places] of [...byName].sort()) {
    const where = [...places].sort();
    note(name ? `unknown WebAssembly: ${name}` : `unknown WebAssembly: loaded by ${where.length} script(s)`, `${where.slice(0, 3).join(", ")}${where.length > 3 ? ` and ${where.length - 3} more` : ""}: not read`);
  }
}

/** What `npm run build` wrote into dist/: the minified output is not judged, so every script, page and module in it is listed. */
function buildFiles(web, game, note, results, wasm, list) {
  const dist = join(web, "dist"), pub = join(web, "public");
  if (!existsSync(dist)) {
    // a folder with no package.json is not a project that builds
    if (existsSync(join(web, "package.json"))) note("unknown build output: there is no dist/ folder", "Next: run `npm run build` in web/, then run this again. The build's output is not checked until then");
    return;
  }
  const all = files(dist), name = (f) => relative(dist, f).replaceAll("\\", "/");
  const newest = Math.max(...files(game).map((f) => statSync(f).mtimeMs));
  if (all.every((f) => statSync(f).mtimeMs < newest)) note("unknown build output: dist/ is older than the source", "Next: run `npm run build` in web/ again, then run this again. This lists an earlier build");
  let copied = 0, listed = 0;
  const groups = new Map();
  for (const f of all.sort()) {
    if (!/\.([cm]?js|html?|xhtml|svg|wasm)$/i.test(f)) continue;
    // byte for byte a file of public/ that was read above
    const from = join(pub, name(f));
    if (!/\.wasm$/i.test(f) && existsSync(from) && readFileSync(from).equals(readFileSync(f))) { copied++; continue; }
    listed++;
    if (/\.wasm$/i.test(f)) wasm.push({ name: basename(f), where: `dist/${name(f)}` });
    else {
      const size = statSync(f).size;
      // a file that mentions the microphone keeps a line of its own, and so does every file when the list is asked for
      const mic = /\b(getUserMedia|mediaDevices|SpeechRecognition|webkitSpeechRecognition)\b/.test(readFileSync(f, "utf8"));
      if (mic || list) note(`unknown build output: ${name(f)}`, `${size} bytes${mic ? ", MENTIONS THE MICROPHONE" : ""}: written by the build, not judged`);
      else {
        const top = name(f).includes("/") ? `${name(f).split("/")[0]}/` : "the top folder";
        const key = `${extname(f).toLowerCase()} in ${top}`;
        const group = groups.get(key) ?? groups.set(key, []).get(key);
        group.push({ file: name(f), size });
      }
    }
  }
  for (const [kind, group] of [...groups].sort()) {
    const largest = group.reduce((a, b) => (b.size > a.size ? b : a));
    note(`unknown build output: ${group.length} ${kind}`, `${group.reduce((sum, g) => sum + g.size, 0)} bytes, largest ${largest.file}: written by the build, not judged`);
    results.at(-1).count = group.length;
  }
  results.push({ name: `dist/ files: ${all.length} in all, ${copied} copied from public/ and read there, ${listed} scripts, pages and modules not read, ${all.length - copied - listed} other`, ok: true, note: "" });
}

/** index.html and public/, which the build copies as they are: read them, and say which run-time loads lead to nothing read. */
function pageFiles(game, loads, note, results, wasm) {
  const web = dirname(game), pub = join(web, "public"), index = join(web, "index.html");
  const all = [...(existsSync(index) ? [index] : []), ...(existsSync(pub) ? files(pub) : [])];
  if (basename(game) === "src" && !existsSync(index)) note("unknown route: no index.html beside the game folder", "the page itself was not read");
  const name = (f) => relative(web, f).replaceAll("\\", "/");
  const scripts = [], mic = new Set();
  let pages = 0;
  for (const f of all) {
    if (/\.[cm]?js$/i.test(f)) scripts.push({ path: name(f), text: readFileSync(f, "utf8") });
    else if (/\.(html?|svg|xhtml)$/i.test(f)) {
      const part = pageParts(name(f), readFileSync(f, "utf8"));
      pages++;
      scripts.push(...part.scripts);
      loads.push(...part.loads);
      for (const where of part.microphone) mic.add(where);
    } else if (/\.wasm$/i.test(f)) wasm.push({ name: basename(f), where: name(f) });
    else if (/\.([cm]?tsx?|jsx)$/i.test(f)) note(`unknown route: ${name(f)} is served as it is`, "not read");
  }
  const found = scanScripts(scripts);
  wasm.push(...found.wasm);
  loads.push(...found.loads);
  for (const [use, where] of [...found.uses].sort()) {
    if (MICROPHONE.test(use)) for (const x of where) mic.add(x);
    else if (WEB_APIS[use] !== "ok") note(`third-party page file: navigator.${use}`, `first at ${where[0]}: ${Object.hasOwn(WEB_APIS, use) ? `asks for ${WEB_APIS[use]}, which the shell refuses` : "not checked"}`);
  }
  for (const what of found.unchecked) note(`unknown route: ${what}`, "not checked: read it by eye");
  // a load is answered for when it names a script that was read
  const seen = new Set();
  for (const { how, ref, from, where } of loads) {
    const path = ref?.replace(/[?#].*$/, "");
    const local = path !== undefined && !/^([a-z]+:|\/\/)/i.test(path);
    const served = from.startsWith("public/") ? join(web, from) : index;
    const target = local ? (path.startsWith("/") ? [join(pub, path), join(web, path)] : [join(dirname(served), path), join(pub, path)]) : [];
    if (target.some((t) => /\.([cm]?[jt]sx?|html?)$/i.test(t) && existsSync(t) && statSync(t).isFile() && (t.startsWith(pub + sep) || t.startsWith(game + sep)))) continue;
    const why = ref === undefined ? "the address is worked out while running" : local ? "no such file was read" : "it comes from another address";
    const label = `unknown route: run-time load, ${how}${ref === undefined ? "" : ` "${ref}"`}`;
    if (!seen.has(`${label} ${where}`)) note(label, `at ${where}: ${why}, not judged`);
    seen.add(`${label} ${where}`);
  }
  results.push({ name: `page files read: index.html ${existsSync(index) ? "yes" : "no"}, ${scripts.length} script(s), ${pages} page(s) or picture(s) with markup`, ok: true, note: "" });
  return [...mic].sort();
}

/** The source tree, not the package: compiled .NET does not keep these names in a readable way. */
export function checkSource(dir, game, { list = false } = {}) {
  const results = [];
  const note = (name, why) => results.push({ name, ok: true, warn: true, note: why });
  try {
    const all = files(dir);
    const path = all.find((f) => basename(f) === "Package.appxmanifest");
    const code = read(all, /\.(cs|xaml)$/i).replace(/\bglobal::/g, "").replace(/(\w)\s*\.\s*(?=[A-Z])/g, "$1.");
    if (!path || !code) throw new Error("no Package.appxmanifest with .cs files there");
    const declared = manifest(readFileSync(path, "utf8")).capabilities;
    results.push({ name: "declared capabilities are internetClient only", ok: declared.join() === EXPECT.capabilities.join(), note: declared.join(", ") || "none" });

    const known = (ref) => Object.hasOwn(SHELL_APIS, ref) ? ref : undefined;
    const needed = new Set(GATED.filter(([re]) => re.test(code)).map(([, cap]) => cap));
    const unknown = new Set();
    const refs = [...code.matchAll(/\busing\s+(?:static\s+)?(?:\w+\s*=\s*)?((?:System|Windows|Microsoft)\b[\w.]*)\s*;/g)].map((m) => [m[1], true])
      .concat([...code.replace(/^\s*using\b.*;$/gm, "").matchAll(/\b(?:Windows|Microsoft|System)(?:\.[A-Z]\w*)+/g)].map((m) => [m[0], false]));
    for (const [ref, whole] of refs) {
      // written in full, the last word or two are a type and its member
      const parts = ref.split(".");
      const hit = whole ? known(ref) : known(ref) ?? known(parts.slice(0, -1).join(".")) ?? Object.keys(SHELL_APIS).find((k) => k.endsWith("AnalyticsInfo") && ref.startsWith(`${k}.`));
      const gated = whole ? undefined : Object.keys(SHELL_APIS).find((k) => SHELL_APIS[k] && ref.startsWith(`${k}.`));
      if (gated) needed.add(SHELL_APIS[gated]);
      else if (hit === undefined) unknown.add(ref);
      else if (SHELL_APIS[hit]) needed.add(SHELL_APIS[hit]);
    }
    const missing = [...needed].filter((cap) => !has(declared, cap));
    results.push({ name: "no call needs a capability that is not declared", ok: !missing.length, note: missing.join(", ") });
    for (const ref of [...unknown].sort()) note(`unknown API: ${ref}`, "not checked: add it to SHELL_APIS with the capability it needs");

    for (const [, way] of code.matchAll(/\b(Type\.GetType|Activator\.CreateInstance|DllImport|dynamic|Assembly\.Load\w*|ApiInformation)\b/g))
      if (!unknown.has(way)) { unknown.add(way); note(`unknown route: ${way}`, "reaches APIs at run time: not checked"); }

    const scripts = [...sources(all, /\.js$/i), ...(game ? sources(files(game), /\.[cm]?[jt]sx?$/i) : [])];
    // short names: from inside the folder that was scanned
    const short = (f) => (game && !relative(game, f).startsWith("..") ? relative(game, f) : relative(dir, f));
    const { uses, unchecked, loads, wasm } = scanScripts(scripts.map((f) => ({ path: short(f), text: readFileSync(f, "utf8") })));
    for (const [use] of [...uses].sort()) {
      if (!Object.hasOwn(WEB_APIS, use)) note(`unknown web API: navigator.${use}`, `not checked: add it to WEB_APIS (${uses.get(use)[0]})`);
      else if (!["ok", "microphone"].includes(WEB_APIS[use])) note(`will not work on Xbox: ${use}`, `asks for ${WEB_APIS[use]}, and the shell refuses every permission request (${uses.get(use)[0]})`);
    }
    for (const what of unchecked) note(`unknown route: ${what}`, "not checked: read it by eye");
    const mic = [...new Set([...uses].filter(([use]) => MICROPHONE.test(use)).flatMap(([, where]) => where))].sort();
    if (game) {
      mic.push(...thirdParty(sources(files(game), /\.[cm]?[jt]sx?$/i), scripts, short, note, results, wasm));
      // import() in the game's own files is already answered for by following its imports
      mic.push(...pageFiles(resolve(game), loads.filter((l) => l.how !== "import()"), note, results, wasm));
      buildFiles(dirname(resolve(game)), resolve(game), note, results, wasm, list);
    }
    noteWebAssembly(wasm, note);
    if (needed.has("microphone")) mic.push("the shell's own code");
    results.push(microphoneCheck(mic, declared, code));
  } catch (e) {
    results.push({ name: "the source folder can be read", ok: false, note: e.message });
  }
  return sendFor(results);
}

/** Will it go over the installed app and keep its saves? Name and publisher decide that; an older version is refused. */
function checkUpdate(results, id, thumb, installed, sameCert, deps) {
  const same = id.Version === installed.version && thumb === installed.thumbprint;
  results.push({ name: "same name and publisher as the installed app", ok: id.Name === installed.name && id.Publisher === installed.publisher, note: `${id.Name} ${id.Publisher}` });
  results.push({ name: "version is above the installed one", ok: same || !versionAtLeast(installed.version, id.Version), note: same ? `this is the installed build, ${id.Version}` : `${installed.version} -> ${id.Version}` });
  const kept = thumb === installed.thumbprint;
  // every CI build makes its own certificate, so a change is normal and only worth knowing
  results.push({ name: "signing certificate thumbprint", ok: kept || !sameCert, warn: !kept && !sameCert, note: kept ? thumb : `changed: ${installed.thumbprint} -> ${thumb}` });
  if (!installed.dependencies) return;
  // the console keeps what the first install added: only a new or different file is news
  const changed = Object.keys(deps).filter((f) => deps[f] !== installed.dependencies[f]);
  results.push({ name: "dependencies compared with the installed build", ok: true, warn: changed.length > 0, note: changed.length ? `new or different, add these with the .msix: ${changed.join(", ")}` : "the same files as the installed build" });
}

/** The files an install adds beside the game, by name and content. */
function dependencyHashes(all) {
  return Object.fromEntries(all.filter((f) => /^Microsoft\..*\.appx$/i.test(basename(f))).sort()
    .map((f) => [basename(f), createHash("sha256").update(readFileSync(f)).digest("hex")]));
}

/** What installed.json keeps about a package. */
export function describe(dir) {
  const all = files(dir);
  const app = all.filter((f) => /\.(msix|appx)$/i.test(f)).map(opened).find((p) => p.identity.Name === EXPECT.name);
  if (!app) throw new Error("no Veyrmarch package there");
  const cert = new X509Certificate(readFileSync(all.find((f) => /\.cer$/i.test(f))));
  return { name: app.identity.Name, publisher: app.identity.Publisher, version: app.identity.Version, thumbprint: thumbprint(cert), dependencies: dependencyHashes(all) };
}

/** The report the app keeps in LocalState\renderer.json: the only proof of Game type and of real graphics. */
export function checkReportFile(path, version) {
  const absent = (note) => sendFor([{ name: "renderer.json from the console is there and readable", ok: false, note }]);
  const file = existsSync(path) && statSync(path).isDirectory() ? join(path, "renderer.json") : path;
  if (!existsSync(file)) return absent("not found: see TRIAGE.md, \"No renderer.json\"");
  let json;
  try {
    const raw = readFileSync(file);
    // Windows tools save UTF-16 as readily as UTF-8
    json = JSON.parse(raw.toString(raw[0] === 0xff && raw[1] === 0xfe ? "utf16le" : "utf8").replace(/^\uFEFF/, ""));
  } catch { return absent("empty, cut off or not JSON: download it again"); }
  const object = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  if (!object(json) || !object(json.report) || !object(json.memory)) return absent("JSON, but not the app's report (no memory and report in it)");
  return [{ name: "renderer.json from the console is there and readable", ok: true, note: String(json.at ?? "") }, ...checkReport(json, version)];
}

export function checkReport(json, version) {
  const { memory, report } = json;
  return sendFor([
    ...(version ? [{ name: "report is from the build just installed", ok: report.shell === version, note: `${report.shell}, wanted ${version}` }] : []),
    { name: "report is from a console", ok: /Xbox/i.test(report.model ?? ""), note: report.model ?? "" },
    { name: "running as a Game (memory limit over 3 GB)", ok: typeof memory.limit === "number" && memory.limit >= 3072, note: `${memory.limit} MB` },
    { name: "WebGL2 is drawn by the graphics chip", ok: report.verdict === "GPU", note: `${report.verdict} ${report.renderer ?? ""}` },
    { name: "Xbox mode is on", ok: report.platform === "xbox", note: report.platform ?? "" },
    typeof report.fps === "number" && typeof report.worst === "number"
      ? { name: `the menu answers (${MENU_FPS} frames a second or more, no frame over ${MENU_WORST_MS} ms)`, ok: report.fps >= MENU_FPS && report.worst <= MENU_WORST_MS, note: `${report.fps} fps, worst ${report.worst} ms` }
      : { name: "frame rate not in this report", ok: true, warn: true, note: "speed is not judged" },
  ]);
}

function cli() {
  const old = nodeProblem();
  if (old) {
    console.error(`FAIL ${old}`);
    process.exit(2);
  }
  const args = process.argv.slice(2);
  const take = (flag, hasValue) => {
    const i = args.indexOf(flag);
    if (i < 0) return undefined;
    return hasValue ? args.splice(i, 2)[1] ?? "" : (args.splice(i, 1), true);
  };
  const list = !!take("--list", false), game = take("--game", true), source = take("--source", true), report = take("--report", true), about = take("--describe", true), version = take("--version", true), sameCert = !!take("--same-cert", false);
  const dir = args[0]?.replace(/[\\/]+$/, "");
  if (!(source || report || about || dir) || version === "") {
    console.error("usage: validate-package.mjs <download folder> [--same-cert] [--source <shell folder>] | --report renderer.json [--version v] | --source <shell folder> [--game web/src [--list]] | --describe <folder>");
    process.exit(2);
  }
  if (about) {
    try {
      console.log(JSON.stringify(describe(about), null, 2));
    } catch (e) {
      console.error(`FAIL cannot describe ${plain(about)}: ${plain(e.message)}\n     ${DOWNLOAD}`);
      process.exit(1);
    }
    process.exit(0);
  }
  const installed = JSON.parse(readFileSync(new URL("./installed.json", import.meta.url), "utf8"));
  const bridged = source && bridgeFiles(source).every((f) => existsSync(f));
  const results = report ? checkReportFile(report, version ?? installed.version)
    : dir ? [...checkShip(dir, { installed, sameCert }), ...checkPackageStartup(dir, source)]
    : [...checkSource(source, game, { list }), ...(bridged ? checkStartup(source) : [])];
  for (const r of results) console.log(`${r.warn ? "note" : r.ok ? "ok  " : "FAIL"} ${plain(r.name)}${r.note ? "  (" + plain(r.note) + ")" : ""}${r.send ? "\n     " + r.send : ""}`);
  const bad = results.filter((r) => !r.ok).length;
  // a grouped line stands for as many files as it counts
  const unread = results.filter((r) => r.warn && /^(unknown|third-party)/.test(r.name)).reduce((sum, r) => sum + (r.count ?? 1), 0);
  console.log(`${results.length - bad}/${results.length} checks passed${unread ? `, ${unread} thing(s) NOT CHECKED (the notes above)` : ""}`);
  if (bad) console.log("Never send the Device Portal password or your player key.");
  process.exit(bad ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    cli();
  } catch (e) {
    // the last resort: whatever went wrong, say so in words
    console.error(`FAIL the check itself could not finish  (${plain(e?.message ?? e)})\n     ${DOWNLOAD}`);
    process.exit(1);
  }
}
