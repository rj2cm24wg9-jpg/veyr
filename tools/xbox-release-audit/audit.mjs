#!/usr/bin/env node
// Read-only audit of a "Ready to Install" folder against its version record. It never touches Drive and writes nothing.
//   node audit.mjs --record Docs/xbox/versions/0.1.6.0.md --files <downloaded folder> --listing <listing.json>
//   --template <text of the Drive template> also says which fields it lacks (a note; it does not change the verdict)
// Exit code: 0 PASS, 1 FAIL, 2 INCOMPLETE (something could not be checked) or bad usage.
import { createHash, X509Certificate } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const KEY_FILE = /\.(pfx|p12|pvk|key|pem|snk)$|(^|\.)env$/i;
const TEMPLATE = /^Version info template(\.docx|\.txt)?$/i;
const NOISE = /^(\.DS_Store|desktop\.ini|Thumbs\.db)$/i;
const lf = (text) => text.replace(/\r\n/g, "\n");
const base = (path) => path.slice(path.lastIndexOf("/") + 1);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function parseRecord(raw) {
  const text = lf(raw);
  const version = /^# Version info (\d+\.\d+\.\d+\.\d+)\s*$/m.exec(text)?.[1];
  const files = [...text.matchAll(/^\| ([^|]+?) \| (\d+) \| ([0-9a-f]{64}) \|\s*$/gm)].map((m) => ({ name: m[1], size: Number(m[2]), sha256: m[3] }));
  const thumbprint = /Certificate SHA-1 thumbprint \| ([0-9A-F:]{59}) \|/.exec(text)?.[1];
  if (!version) throw new Error("the record has no '# Version info 0.1.N.0' heading");
  for (const [what, re] of [["the .msix", /\.msix$/i], ["the .cer", /\.cer$/i], ["any Microsoft. dependency", /^Microsoft\./]])
    if (!files.some((f) => re.test(f.name))) throw new Error(`the record's file table does not list ${what}`);
  if (new Set(files.map((f) => f.name)).size !== files.length) throw new Error("the record lists a file name twice");
  for (const f of files) if (/\.(msix|cer)$/i.test(f.name) && !f.name.includes(`_${version}_`)) throw new Error(`the record is for ${version} but lists ${f.name}`);
  const stated = /^\| (?:Package version|Version \([^|]*\)) \| *([^|]*?) *\|\s*$/m.exec(text)?.[1];
  if (stated && stated !== version) throw new Error(`the heading says ${version} but the version row says ${stated}`);
  const runResult = /^\| Run result[^|]*\| ([^|]*?) *\|\s*$/m.exec(text)?.[1];
  const expires = /^\| Certificate expires \| *([^|]*?) *\|\s*$/m.exec(text)?.[1];
  return { version, files, thumbprint, runResult, expires };
}

const ownerOnly = (permissions, owner) =>
  permissions.length === 1 && permissions[0].role === "owner" && permissions[0].type === "user" &&
  (!owner || permissions[0].emailAddress === owner);

/** Why a file that should not be there is there, as far as its name says. */
function strayAction(name, version) {
  if (KEY_FILE.test(name)) return "This looks like a key or secret file. Do not share it; report it now.";
  const other = /(?:Veyrmarch_|Version info )(\d+\.\d+\.\d+\.\d+)/.exec(name)?.[1];
  // the Godot game is another app (Veyrmarch.Game) and another session's upload: never advise moving it
  if (other && /^0\.1\./.test(version) && !/^0\.1\./.test(other))
    return `It belongs to Veyrmarch Godot ${other}, a different app. Leave it where it is; this record does not cover it.`;
  if (other && other !== version) {
    const newer = other.localeCompare(version, "en", { numeric: true }) > 0;
    return newer
      ? `It belongs to version ${other}, newer than this record: do not mix them. Check which version this folder should hold.`
      : `It belongs to version ${other}: it should be in Previous Versions. Do not mix versions in one install.`;
  }
  return "Do not install it. Find out where it came from.";
}

/** The labels in the first column of the template's tables. */
const fields = (template) =>
  [...lf(template).matchAll(/^\| ([^|]+?) \|/gm)].map((m) => m[1].replace(/[`*\\]/g, "").trim()).filter((c) => c && !/^(-+|Field|Check|File)$/.test(c) && !/^(Veyrmarch_|Microsoft\.|INSTALL)/.test(c));

export function templateGaps(repoTemplate, driveText) {
  const have = driveText.replace(/[`*\\]/g, "").toLowerCase();
  return fields(repoTemplate).filter((label) => !have.includes(label.toLowerCase()));
}

/** results: [{ status: "pass" | "note" | "fail" | "unknown", text, action }] */
export function audit({ recordText: rawRecord, files, listing, owner, template, others = [], now = new Date() }) {
  const recordText = lf(rawRecord);
  const record = parseRecord(recordText);
  const results = [];
  const add = (status, text, action = "") => results.push({ status, text, action });
  const recordName = `Version info ${record.version}.txt`;
  const expected = [...record.files.map((f) => f.name), recordName];
  const extra = (name) => !expected.includes(name) && !TEMPLATE.test(name);

  // every build makes its own package and certificate, so a repeat means a row was carried over from an older record
  for (const text of others) {
    let old;
    try { old = parseRecord(text); } catch { continue; }
    if (old.version === record.version) continue;
    for (const f of record.files.filter((f) => /\.(msix|cer)$/i.test(f.name)))
      if (old.files.some((o) => o.sha256 === f.sha256)) add("fail", `The record gives ${f.name} the same SHA-256 as a file of ${old.version}.`, "Take the hashes again from the new build.");
  }

  if (record.runResult === undefined) add("unknown", "The record does not say whether the build run succeeded.", "Fill in its Run result row.");
  else if (!/^(success|green)\b/i.test(record.runResult)) add("fail", `The record's run result is "${record.runResult}", not success.`, "Do not install a package from a run that did not succeed.");

  // the build signs without a timestamp, so the package can only be installed while its certificate is in date
  const expires = Date.parse(record.expires ?? "");
  const days = Math.floor((expires - now) / 86400000);
  if (Number.isNaN(expires)) add("unknown", "The record does not give a readable certificate expiry date.", "Fill in its Certificate expires row, such as 25 Dec 2029 12:40 UTC.");
  else if (expires <= now) add("fail", `The signing certificate expired on ${record.expires}.`, "Do not install this package. A new build with a higher version is needed.");
  else if (days < 90) add("note", `The signing certificate expires on ${record.expires}, in ${days} days.`, "Plan a new build before then.");
  else add("pass", `The signing certificate is in date until ${record.expires}.`);

  if (!files) {
    add("unknown", "File contents were not checked (no downloaded folder given).", "Download the folder and run again with --files.");
  } else {
    // a file may sit in a subfolder (to pick them together on a phone); it is still judged by name and contents
    const paths = [...files.keys()];
    const used = new Set();
    const contentOf = new Map();
    for (const name of expected) {
      const hits = paths.filter((p) => base(p) === name);
      for (const p of hits) used.add(p);
      if (hits.length > 1) add("fail", `${name} is there ${hits.length} times (${hits.join(", ")}).`, "Do not install until only one copy is left.");
      else if (hits.length === 1) {
        contentOf.set(name, files.get(hits[0]));
        if (hits[0] !== name) add("note", `${name} is in a subfolder (${hits[0].slice(0, -name.length - 1)}), not at the top.`);
      }
    }
    for (const want of record.files) {
      const bytes = contentOf.get(want.name);
      if (!bytes) {
        if (paths.some((p) => base(p) === want.name)) continue;
        const renamed = paths.find((p) => !used.has(p) && sha256(files.get(p)) === want.sha256);
        if (renamed) { used.add(renamed); add("fail", `${want.name} has been renamed to ${renamed}.`, `Its contents are right. Rename it back to ${want.name}.`); }
        else add("fail", `${want.name} is missing from the download.`, "Do not install. Check the folder in Drive, then download it again.");
      } else if (bytes.length !== want.size) add("fail", `${want.name} is ${bytes.length} bytes; the record says ${want.size}.`, "Do not install. Download it again; if it still differs, report it.");
      else if (sha256(bytes) !== want.sha256) add("fail", `${want.name} is the right size but its contents differ from the record.`, "Do not install. Report it.");
      else add("pass", `${want.name}: size and SHA-256 match.`);
    }
    const copy = contentOf.get(recordName);
    if (!copy) { if (!paths.some((p) => base(p) === recordName)) add("fail", `${recordName} is missing from the download.`, "Download the whole folder."); }
    else if (lf(copy.toString("utf8")) !== recordText) add("fail", `${recordName} differs from the record in the repository.`, "Do not install. Find out which one is right.");
    else add("pass", `${recordName} is identical to the repository's record.`);
    const templates = paths.filter((p) => TEMPLATE.test(base(p)));
    if (templates.length > 1) add("fail", `There are ${templates.length} blank templates.`, "Keep one.");
    for (const p of paths) if (!used.has(p) && !TEMPLATE.test(base(p))) add("fail", `Unexpected file in the download: ${p}`, strayAction(base(p), record.version));
    const cer = contentOf.get(record.files.find((f) => /\.cer$/i.test(f.name)).name);
    if (!record.thumbprint) add("unknown", "The record has no certificate thumbprint.", "Add it to the record.");
    else if (cer) {
      let found = "";
      try { found = new X509Certificate(cer).fingerprint; } catch { /* not a certificate */ }
      if (found === record.thumbprint) add("pass", "Certificate thumbprint matches.");
      else add("fail", "Certificate thumbprint does not match the record.", "Do not install. Report it.");
    }
  }

  if (!listing) {
    add("unknown", "Sharing and the Drive file list were not checked (no listing given).", "In Drive, open Share on the folder and on every file: only you should be listed, with general access Restricted.");
  } else {
    const all = listing.files ?? [];
    const folders = all.filter((i) => i.type === "folder");
    const items = all.filter((i) => i.type !== "folder");
    if (listing.complete !== true) add("unknown", "The Drive listing is not marked complete (there may be more pages or unlisted subfolders).", "List every page of the folder and its subfolders, then set \"complete\": true.");
    for (const name of expected) {
      const hits = items.filter((i) => i.name === name);
      if (hits.length === 0) {
        const want = record.files.find((f) => f.name === name)?.size;
        const like = items.find((i) => extra(i.name) && Number(i.size) === want);
        add("fail", `${name} is not in the Drive listing.`, like ? `${like.name} is the same size: was it renamed?` : "Do not install. Check the folder.");
      } else if (hits.length > 1) add("fail", `Drive holds ${hits.length} files called ${name}.`, "Do not install until you know which is which.");
      else {
        const want = record.files.find((f) => f.name === name)?.size ?? Buffer.byteLength(recordText);
        if (Number(hits[0].size) !== want) add("fail", `Drive shows ${name} as ${hits[0].size} bytes; expected ${want}.`, "Do not install. Report it.");
        if (hits[0].in) add("note", `In Drive, ${name} is in the subfolder "${hits[0].in}".`);
      }
    }
    if (items.filter((i) => TEMPLATE.test(i.name)).length > 1) add("fail", "Drive holds more than one blank template.", "Keep one.");
    for (const i of items) if (extra(i.name)) add("fail", `Unexpected file in Drive: ${i.name}`, strayAction(i.name, record.version));
    let open = 0, unread = 0;
    for (const [name, permissions] of [["The folder", listing.folder?.permissions], ...all.map((i) => [i.name, i.permissions])]) {
      if (!permissions?.length) { unread++; add("unknown", `${name}: sharing is not known.`, "Read its permissions, or open Share in Drive, and run again."); }
      else if (!ownerOnly(permissions, owner)) { open++; add("fail", `${name} is shared with someone besides the owner, or by link.`, "In Drive, open Share and check who has access."); }
    }
    if (!open && !unread) add("pass", `Folder, ${folders.length} subfolder(s) and all ${items.length} files are owner-only.`);
  }

  if (template !== undefined) {
    const gaps = templateGaps(readFileSync(fileURLToPath(new URL("../../Docs/xbox/version-info-template.md", import.meta.url)), "utf8"), template);
    if (gaps.length) add("note", `The Drive template is out of date; it lacks: ${gaps.join("; ")}.`, "Fill in records from Docs/xbox/version-info-template.md in the repository instead.");
    else add("pass", "The Drive template has every field of the repository's template.");
  }

  const verdict = results.some((r) => r.status === "fail") ? "FAIL" : results.some((r) => r.status === "unknown") ? "INCOMPLETE" : "PASS";
  return { version: record.version, verdict, results };
}

export function report({ version, verdict, results }) {
  const mark = { pass: "ok  ", note: "note", fail: "FAIL", unknown: "??  " };
  const lines = results.map((r) => `${mark[r.status]} ${r.text}${r.action ? `\n       What to do: ${r.action}` : ""}`);
  const summary = {
    PASS: `PASS: the Ready to Install folder matches the ${version} record and is private. (This does not show that it works on an Xbox.)`,
    FAIL: `FAIL: do not install from this folder until the FAIL lines above are sorted out.`,
    INCOMPLETE: `INCOMPLETE: nothing failed, but not everything was checked (the ?? lines). This is not a pass.`,
  }[verdict];
  return `Release audit, version ${version}\n\n${lines.join("\n")}\n\n${summary}`;
}

/** The other version records beside this one. */
function siblings(recordPath) {
  const dir = dirname(resolve(recordPath));
  return readdirSync(dir).filter((n) => /^\d+(\.\d+){3}\.md$/.test(n)).map((n) => readFileSync(join(dir, n), "utf8"));
}

/** Every file under the folder, named by its path from it, so that nothing in a download goes unseen. */
export function readFolder(dir) {
  const out = new Map();
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isDirectory() || NOISE.test(e.name)) continue;
    const path = join(e.parentPath, e.name);
    out.set(relative(resolve(dir), resolve(path)).replaceAll("\\", "/"), readFileSync(path));
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, "");
    if (!["record", "files", "listing", "owner", "template"].includes(key) || argv[i + 1] === undefined) args.bad = true;
    else args[key] = argv[i + 1];
  }
  if (args.bad || !args.record) {
    console.error("usage: audit.mjs --record <version record .md> [--files <downloaded folder>] [--listing <listing.json>] [--owner <email>] [--template <text file>]");
    process.exit(2);
  }
  try {
    const result = audit({
      recordText: readFileSync(args.record, "utf8"),
      others: siblings(args.record),
      files: args.files && readFolder(args.files),
      listing: args.listing && JSON.parse(readFileSync(args.listing, "utf8")),
      owner: args.owner,
      template: args.template && readFileSync(args.template, "utf8"),
    });
    console.log(report(result));
    process.exit({ PASS: 0, FAIL: 1, INCOMPLETE: 2 }[result.verdict]);
  } catch (e) {
    console.log(`INCOMPLETE: the audit could not run (${e.message}). This is not a pass.`);
    process.exit(2);
  }
}
