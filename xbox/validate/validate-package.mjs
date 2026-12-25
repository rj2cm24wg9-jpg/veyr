// Checks an Xbox Developer Mode package before (and just after) it goes on a console. No dependencies.
//   node xbox/validate/validate-package.mjs <download folder, unzipped>     the package, its dependencies, its certificate
//   node xbox/validate/validate-package.mjs --report renderer.json          what the console itself reported after launch
// It does not check the signature cryptographically (signtool does that in CI) and it cannot make an app a Game:
// that is set on the console, and only the report shows whether it took.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { X509Certificate } from "node:crypto";
import { pathToFileURL } from "node:url";

export const EXPECT = { name: "Veyrmarch.Shell", publisher: "CN=Veyrmarch", capabilities: ["internetClient"] };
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
    const where = offset;
    out.push({
      name: decodeURIComponent(name),
      data() {
        const start = where + 30 + buf.readUInt16LE(where + 26) + buf.readUInt16LE(where + 28);
        const raw = buf.subarray(start, start + csize);
        return method === 0 ? raw : inflateRawSync(raw);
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
    capabilities: [...block.matchAll(/<([\w:]+)\s+Name="([^"]*)"/g)].map((m) => (m[1] === "Capability" ? m[2] : `${m[1]} ${m[2]}`)),
  };
}

export function versionAtLeast(have, need) {
  const a = String(have).split(".").map(Number), b = String(need).split(".").map(Number);
  for (let i = 0; i < 4; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
}

const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));

function opened(path) {
  const entries = zipEntries(readFileSync(path));
  const m = entries.find((e) => e.name === "AppxManifest.xml");
  if (!m) throw new Error("no AppxManifest.xml inside");
  return { path, entries, ...manifest(m.data().toString("utf8")) };
}

export function checkShip(dir) {
  const results = [];
  const check = (name, ok, note = "") => { results.push({ name, ok: !!ok, note }); return !!ok; };
  const all = files(dir);
  const packages = [];
  for (const p of all.filter((f) => /\.(msix|appx)$/i.test(f))) {
    try { packages.push(opened(p)); } catch (e) { check(`${basename(p)} opens`, false, e.message); }
  }
  const mine = packages.filter((p) => p.identity.Name === EXPECT.name);
  if (!check("exactly one Veyrmarch package", mine.length === 1, `found ${mine.length}`)) return results;
  const app = mine[0], id = app.identity;
  const names = app.entries.map((e) => e.name);

  check("publisher is CN=Veyrmarch (updates keep saves)", id.Publisher === EXPECT.publisher, id.Publisher);
  check("version has four numbers", /^\d+\.\d+\.\d+\.\d+$/.test(id.Version ?? ""), id.Version);
  check("architecture is x64", id.ProcessorArchitecture === "x64", id.ProcessorArchitecture);
  check("targets Windows.Universal (or Xbox)", app.families.some((f) => /^Windows\.(Universal|Xbox)$/.test(f.Name)), app.families.map((f) => f.Name).join(", "));
  check("capabilities are internetClient only", app.capabilities.join() === EXPECT.capabilities.join(), app.capabilities.join(", ") || "none");
  for (const f of ["Veyrmarch.exe", "resources.pri", "Bridge/bridge.js", "Bridge/diag.js"]) check(`holds ${f}`, names.includes(f));
  const pngs = app.entries.filter((e) => /^Assets\/.*\.png$/i.test(e.name));
  check("pictures are real PNGs, not LFS pointers", pngs.length >= 5 && pngs.every((e) => e.data().subarray(1, 4).toString() === "PNG"), `${pngs.length} pictures`);

  for (const d of app.dependencies) {
    const hit = packages.find((p) => p.identity.Name === d.Name && /^(x64|neutral)$/i.test(p.identity.ProcessorArchitecture ?? "neutral") && versionAtLeast(p.identity.Version, d.MinVersion));
    check(`dependency ${d.Name} >= ${d.MinVersion} is in the folder, x64`, hit, hit ? basename(hit.path) : "missing, too old, or wrong architecture");
  }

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
      check("certificate is in date", new Date(cert.validFrom) <= new Date() && new Date() < new Date(cert.validTo), cert.validTo);
      check("certificate is the one that signed the package", sig && sig.data().includes(cert.raw));
    } catch (e) {
      check("certificate can be read", false, e.message);
    }
  }
  return results;
}

/** The report the app keeps in LocalState\renderer.json: the only proof of Game type and of real graphics. */
export function checkReport(json) {
  const { memory = {}, report = {} } = json;
  return [
    { name: "report is from a console", ok: /Xbox/i.test(report.model ?? ""), note: report.model ?? "" },
    { name: "running as a Game (memory limit over 3 GB)", ok: memory.limit >= 3072, note: `${memory.limit} MB` },
    { name: "WebGL2 is drawn by the graphics chip", ok: report.verdict === "GPU", note: `${report.verdict} ${report.renderer ?? ""}` },
    { name: "Xbox mode is on", ok: report.platform === "xbox", note: report.platform ?? "" },
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [a, b] = process.argv.slice(2);
  if (!a || (a === "--report" && !b)) {
    console.error("usage: validate-package.mjs <download folder> | --report renderer.json");
    process.exit(2);
  }
  const results = a === "--report" ? checkReport(JSON.parse(readFileSync(b, "utf8").replace(/^\uFEFF/, ""))) : checkShip(a.replace(/[\\/]+$/, ""));
  for (const r of results) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name}${r.note ? "  (" + r.note + ")" : ""}`);
  const bad = results.filter((r) => !r.ok).length;
  console.log(`${results.length - bad}/${results.length} checks passed`);
  process.exit(bad ? 1 : 0);
}
