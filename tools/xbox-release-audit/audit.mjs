#!/usr/bin/env node
// Read-only audit of a "Ready to Install" folder against its version record. It never touches Drive and writes nothing.
//   node audit.mjs --record Docs/xbox/versions/0.1.6.0.md --files <downloaded folder> --listing <listing.json>
// Exit code: 0 PASS, 1 FAIL, 2 INCOMPLETE (something could not be checked) or bad usage.
import { createHash, X509Certificate } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

const KEY_FILE = /\.(pfx|p12|pvk|key|pem|snk)$|(^|\.)env$/i;
const TEMPLATE = /^Version info template(\.\w+)?$/i;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function parseRecord(text) {
  const version = /^# Version info (\d+\.\d+\.\d+\.\d+)\s*$/m.exec(text)?.[1];
  const files = [...text.matchAll(/^\| ([^|]+?) \| (\d+) \| ([0-9a-f]{64}) \|\s*$/gm)].map((m) => ({ name: m[1], size: Number(m[2]), sha256: m[3] }));
  const thumbprint = /Certificate SHA-1 thumbprint \| ([0-9A-F:]{59}) \|/.exec(text)?.[1];
  if (!version) throw new Error("the record has no '# Version info 0.1.N.0' heading");
  for (const [what, re] of [["the .msix", /\.msix$/i], ["the .cer", /\.cer$/i], ["any Microsoft. dependency", /^Microsoft\./]])
    if (!files.some((f) => re.test(f.name))) throw new Error(`the record's file table does not list ${what}`);
  if (new Set(files.map((f) => f.name)).size !== files.length) throw new Error("the record lists a file name twice");
  return { version, files, thumbprint };
}

const ownerOnly = (permissions, owner) =>
  Array.isArray(permissions) && permissions.length === 1 && permissions[0].role === "owner" && permissions[0].type === "user" &&
  (!owner || permissions[0].emailAddress === owner);

/** results: [{ status: "pass" | "fail" | "unknown", text, action }] */
export function audit({ recordText, files, listing, owner }) {
  const record = parseRecord(recordText);
  const results = [];
  const add = (status, text, action = "") => results.push({ status, text, action });
  const recordName = `Version info ${record.version}.txt`;
  const expected = [...record.files.map((f) => f.name), recordName];
  const extra = (name) => !expected.includes(name) && !TEMPLATE.test(name);

  if (!files) {
    add("unknown", "File contents were not checked (no downloaded folder given).", "Download the folder and run again with --files.");
  } else {
    for (const want of record.files) {
      const bytes = files.get(want.name);
      if (!bytes) add("fail", `${want.name} is missing from the download.`, "Do not install. Check the folder in Drive, then download it again.");
      else if (bytes.length !== want.size) add("fail", `${want.name} is ${bytes.length} bytes; the record says ${want.size}.`, "Do not install. Download it again; if it still differs, report it.");
      else if (sha256(bytes) !== want.sha256) add("fail", `${want.name} is the right size but its contents differ from the record.`, "Do not install. Report it.");
      else add("pass", `${want.name}: size and SHA-256 match.`);
    }
    const copy = files.get(recordName);
    if (!copy) add("fail", `${recordName} is missing from the download.`, "Download the whole folder.");
    else if (sha256(copy) !== sha256(Buffer.from(recordText))) add("fail", `${recordName} differs from the record in the repository.`, "Do not install. Find out which one is right.");
    else add("pass", `${recordName} is identical to the repository's record.`);
    for (const name of files.keys()) if (extra(name)) add("fail", `Unexpected file in the download: ${name}`, KEY_FILE.test(name) ? "This looks like a key or secret file. Do not share it; report it now." : "Do not install it. Find out where it came from.");
    const cer = record.files.find((f) => /\.cer$/i.test(f.name));
    if (record.thumbprint && files.get(cer.name)) {
      let found = "";
      try { found = new X509Certificate(files.get(cer.name)).fingerprint; } catch { /* not a certificate */ }
      add(found === record.thumbprint ? "pass" : "fail", found === record.thumbprint ? "Certificate thumbprint matches." : "Certificate thumbprint does not match the record.", found === record.thumbprint ? "" : "Do not install. Report it.");
    } else if (!record.thumbprint) add("unknown", "The record has no certificate thumbprint.", "Add it to the record.");
  }

  if (!listing) {
    add("unknown", "Sharing and the Drive file list were not checked (no listing given).", "In Drive, open Share on the folder and on every file: only you should be listed, with general access Restricted.");
  } else {
    const items = listing.files ?? [];
    if (listing.complete !== true) add("unknown", "The Drive listing is not marked complete (there may be more pages).", "List every page, then set \"complete\": true.");
    for (const name of expected) {
      const hits = items.filter((i) => i.name === name);
      if (hits.length === 0) add("fail", `${name} is not in the Drive listing.`, "Do not install. Check the folder.");
      else if (hits.length > 1) add("fail", `Drive holds ${hits.length} files called ${name}.`, "Do not install until you know which is which.");
      else {
        const want = record.files.find((f) => f.name === name)?.size ?? Buffer.byteLength(recordText);
        if (Number(hits[0].size) !== want) add("fail", `Drive shows ${name} as ${hits[0].size} bytes; expected ${want}.`, "Do not install. Report it.");
      }
    }
    for (const i of items) if (extra(i.name)) add("fail", `Unexpected file in Drive: ${i.name}`, KEY_FILE.test(i.name) ? "This looks like a key or secret file. Check its sharing and report it now." : "Find out where it came from.");
    let open = 0;
    for (const [name, permissions] of [["The folder", listing.folder?.permissions], ...items.map((i) => [i.name, i.permissions])]) {
      if (!permissions) add("unknown", `${name}: sharing was not read.`, "Read its permissions and run again.");
      else if (!ownerOnly(permissions, owner)) { open++; add("fail", `${name} is shared with someone besides the owner, or by link.`, "In Drive, open Share and check who has access."); }
    }
    if (!open && listing.folder?.permissions && items.every((i) => i.permissions)) add("pass", `Folder and all ${items.length} files are owner-only.`);
  }

  const verdict = results.some((r) => r.status === "fail") ? "FAIL" : results.some((r) => r.status === "unknown") ? "INCOMPLETE" : "PASS";
  return { version: record.version, verdict, results };
}

export function report({ version, verdict, results }) {
  const mark = { pass: "ok  ", fail: "FAIL", unknown: "??  " };
  const lines = results.map((r) => `${mark[r.status]} ${r.text}${r.action ? `\n       What to do: ${r.action}` : ""}`);
  const summary = {
    PASS: `PASS: the Ready to Install folder matches the ${version} record and is private. (This does not show that it works on an Xbox.)`,
    FAIL: `FAIL: do not install from this folder until the FAIL lines above are sorted out.`,
    INCOMPLETE: `INCOMPLETE: nothing failed, but not everything was checked (the ?? lines). This is not a pass.`,
  }[verdict];
  return `Release audit, version ${version}\n\n${lines.join("\n")}\n\n${summary}`;
}

/** Every file in a flat folder. A subfolder is read too, so that nothing in a download goes unseen. */
export function readFolder(dir) {
  const out = new Map();
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isDirectory() || e.name === ".DS_Store") continue;
    const path = join(e.parentPath, e.name);
    const name = e.parentPath.replace(/[\\/]+$/, "") === dir.replace(/[\\/]+$/, "") ? e.name : `${basename(e.parentPath)}/${e.name}`;
    out.set(name, readFileSync(path));
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, "");
    if (!["record", "files", "listing", "owner"].includes(key) || argv[i + 1] === undefined) args.bad = true;
    else args[key] = argv[i + 1];
  }
  if (args.bad || !args.record) {
    console.error("usage: audit.mjs --record <version record .md> [--files <downloaded folder>] [--listing <listing.json>] [--owner <email>]");
    process.exit(2);
  }
  try {
    const result = audit({
      recordText: readFileSync(args.record, "utf8"),
      files: args.files && readFolder(args.files),
      listing: args.listing && JSON.parse(readFileSync(args.listing, "utf8")),
      owner: args.owner,
    });
    console.log(report(result));
    process.exit({ PASS: 0, FAIL: 1, INCOMPLETE: 2 }[result.verdict]);
  } catch (e) {
    console.log(`INCOMPLETE: the audit could not run (${e.message}). This is not a pass.`);
    process.exit(2);
  }
}
