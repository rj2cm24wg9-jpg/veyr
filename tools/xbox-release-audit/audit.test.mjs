import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { audit, parseRecord, templateGaps } from "./audit.mjs";
import { driveText, UPLOADS } from "./drive-text.mjs";

const APP = "App_0.1.9.0_x64.msix", CER = "App_0.1.9.0_x64.cer";
const bytes = { [APP]: "app", "Microsoft.Dep.appx": "dependency", [CER]: "certificate" };
const hash = (s) => createHash("sha256").update(s).digest("hex");
const recordText = `# Version info 0.1.9.0\n\n| Run result | success |\n\n| File | Bytes | SHA-256 |\n| --- | --- | --- |\n${Object.entries(bytes).map(([n, b]) => `| ${n} | ${b.length} | ${hash(b)} |`).join("\n")}\n`;
const RECORD = "Version info 0.1.9.0.txt";
const mine = [{ role: "owner", type: "user", emailAddress: "owner@example.com" }];
const files = () => new Map([...Object.entries(bytes), [RECORD, recordText]].map(([n, b]) => [n, Buffer.from(b)]));
const listing = () => ({
  complete: true,
  folder: { permissions: mine },
  files: [...files()].map(([name, b]) => ({ name, size: String(b.length), permissions: mine })),
});
// the made-up certificate cannot have a thumbprint, so a clean run is INCOMPLETE for that one line only
const run = (f = files(), l = listing(), owner) => audit({ recordText, files: f, listing: l, owner });
const fails = (r) => r.results.filter((x) => x.status === "fail").map((x) => x.text);
const unknowns = (r) => r.results.filter((x) => x.status === "unknown").map((x) => x.text);

test("a matching, private folder has no failures", () => {
  const r = run();
  assert.deepEqual(fails(r), []);
  assert.deepEqual(unknowns(r), ["The record has no certificate thumbprint."]);
});

test("each way the files can be wrong fails", () => {
  for (const change of [
    (f) => f.delete(APP),
    (f) => f.set(APP, Buffer.from("longer than before")),
    (f) => f.set(APP, Buffer.from("APP")),
    (f) => f.set("signing.pfx", Buffer.from("x")),
    (f) => f.set(RECORD, Buffer.from("edited")),
  ]) {
    const f = files();
    change(f);
    assert.equal(run(f).verdict, "FAIL");
  }
});

test("each way Drive can be wrong fails", () => {
  for (const change of [
    (l) => l.folder.permissions = [...mine, { role: "reader", type: "anyone" }],
    (l) => l.files[0].permissions = [...mine, { role: "reader", type: "user", emailAddress: "other@example.com" }],
    (l) => l.files.shift(),
    (l) => l.files.push({ ...l.files[0] }),
    (l) => l.files[0].size = "1",
    (l) => l.files.push({ name: "extra.zip", size: "1", permissions: mine }),
  ]) {
    const l = listing();
    change(l);
    assert.equal(run(files(), l).verdict, "FAIL");
  }
  assert.equal(run(files(), listing(), "someone-else@example.com").verdict, "FAIL");
});

test("what was not checked is never a pass", () => {
  assert.equal(run(undefined, null).verdict, "INCOMPLETE");
  assert.equal(audit({ recordText, listing: listing() }).verdict, "INCOMPLETE");
  const l = listing();
  delete l.complete;
  delete l.files[0].permissions;
  assert.equal(unknowns(run(files(), l)).length, 3);
});

test("a record without its files is refused", () => {
  assert.throws(() => parseRecord("# Version info 0.1.9.0\n"), /does not list/);
});

const moved = (name) => `Install me/${name}`;

test("files gathered into a subfolder still pass, with a note", () => {
  const f = files();
  for (const n of [APP, "Microsoft.Dep.appx"]) { f.set(moved(n), f.get(n)); f.delete(n); }
  const l = listing();
  for (const i of l.files) if (i.name === APP) i.in = "Install me";
  l.files.push({ name: "Install me", type: "folder", permissions: mine });
  const r = run(f, l);
  assert.deepEqual(fails(r), []);
  assert.equal(r.results.filter((x) => x.status === "note").length, 3);
  l.files.at(-1).permissions = [...mine, { role: "reader", type: "anyone" }];
  assert.equal(run(f, l).verdict, "FAIL");
});

test("a second copy, a rename and an older version are each named", () => {
  const two = files();
  two.set(moved(APP), two.get(APP));
  assert.match(fails(run(two))[0], /2 times/);
  const renamed = files();
  renamed.set(`${APP}.zip`, renamed.get(APP));
  renamed.delete(APP);
  assert.deepEqual(fails(run(renamed)), [`${APP} has been renamed to ${APP}.zip.`]);
  const old = files();
  old.set("Veyrmarch_0.1.6.0_x64.msix", Buffer.from("old"));
  assert.match(run(old).results.find((x) => x.status === "fail").action, /version 0\.1\.6\.0.*Previous Versions/);
});

test("a key file named like the template is not let through", () => {
  const f = files();
  f.set("Version info template.pfx", Buffer.from("x"));
  assert.equal(run(f).verdict, "FAIL");
});

test("sharing that is unknown or empty is never a pass", () => {
  for (const permissions of [undefined, [], null]) {
    const l = listing();
    l.folder.permissions = permissions;
    const r = run(files(), l);
    assert.ok(unknowns(r).includes("The folder: sharing is not known."));
    assert.ok(!r.results.some((x) => x.text.includes("owner-only")));
  }
});

test("a record checked out with Windows line endings is the same record", () => {
  assert.deepEqual(fails(audit({ recordText: recordText.replace(/\n/g, "\r\n"), files: files(), listing: listing() })), []);
});

test("a record naming another version's package, or a failed run, is refused", () => {
  assert.throws(() => parseRecord(recordText.replace("# Version info 0.1.9.0", "# Version info 0.1.10.0")), /but lists/);
  assert.equal(audit({ recordText: recordText.replace("| success |", "| red |"), files: files(), listing: listing() }).verdict, "FAIL");
});

const repo = (p) => readFileSync(new URL(`../../Docs/xbox/${p}`, import.meta.url), "utf8");

test("the committed record and a filled-in template are both readable", () => {
  assert.equal(parseRecord(repo("versions/0.1.6.0.md")).files.length, 8);
  const rows = Object.entries(bytes).map(([n, b]) => `| ${n} | ${b.length} | ${hash(b)} |`).join("\n");
  const filled = repo("version-info-template.md")
    .replace("# Version info 0.1.N.0", "# Version info 0.1.9.0")
    .replace("| Run result | |", "| Run result | success |")
    .replace("| Certificate SHA-1 thumbprint | |", `| Certificate SHA-1 thumbprint | ${Array(20).fill("AB").join(":")} |`)
    .replace(/(\| File \| Bytes \| SHA-256 \|\n\| --- \| --- \| --- \|\n)(\|.*\n)+/, `$1${rows}\n`);
  const r = parseRecord(filled);
  assert.equal(r.files.length, 3);
  assert.equal(r.runResult, "success");
  assert.ok(r.thumbprint);
});

test("a template that lacks a field is reported without changing the verdict", () => {
  const current = repo("version-info-template.md");
  assert.deepEqual(templateGaps(current, current), []);
  const old = current.replace(/^\| Validator result.*\n/m, "");
  assert.equal(templateGaps(current, old).length, 1);
  const r = audit({ recordText, files: files(), listing: listing(), template: old });
  assert.deepEqual(fails(r), []);
  assert.ok(r.results.some((x) => x.status === "note" && x.text.includes("Validator result")));
});

test("the prepared Drive texts are current and name no repository file", () => {
  for (const u of UPLOADS) assert.equal(repo(`drive-upload/${u.file}`).replace(/\r\n/g, "\n"), driveText(u), u.file);
  const template = repo("drive-upload/Version info template.txt");
  assert.deepEqual(templateGaps(repo("version-info-template.md"), template), []);
});

test("a plain-text blank template is an allowed extra", () => {
  const f = files();
  f.set("Version info template.txt", Buffer.from("blank"));
  assert.deepEqual(fails(run(f)), []);
});

// two releases side by side: the dependency is the same in both, the package and certificate are not
const release = (v) => {
  const rows = { [`App_${v}_x64.msix`]: `app ${v}`, "Microsoft.Dep.appx": "dependency", [`App_${v}_x64.cer`]: `cert ${v}` };
  const text = `# Version info ${v}\n\n| Package version | ${v} |\n| Run result | success |\n\n${Object.entries(rows).map(([n, b]) => `| ${n} | ${b.length} | ${hash(b)} |`).join("\n")}\n`;
  const folder = () => new Map([...Object.entries(rows), [`Version info ${v}.txt`, text]].map(([n, b]) => [n, Buffer.from(b)]));
  const drive = (f = folder()) => ({ complete: true, folder: { permissions: mine }, files: [...f].map(([name, b]) => ({ name, size: String(b.length), permissions: mine })) });
  return { v, text, folder, drive };
};
const old = release("0.1.6.0"), next = release("0.1.7.0");
const check = (record, files, others = [old.text, next.text]) => audit({ recordText: record.text, files, listing: record.drive(files), others });
const actions = (r) => r.results.filter((x) => x.status === "fail").map((x) => x.action).join("\n");

test("version bump: each release passes only against its own record", () => {
  for (const r of [old, next]) assert.deepEqual(fails(check(r, r.folder())), []);
  assert.equal(check(next, old.folder()).verdict, "FAIL");
  assert.equal(check(old, next.folder()).verdict, "FAIL");
});

test("version bump: a folder holding both releases fails, with advice that fits which is newer", () => {
  const both = () => new Map([...old.folder(), ...next.folder()]);
  assert.match(actions(check(next, both())), /version 0\.1\.6\.0: it should be in Previous Versions/);
  const behind = actions(check(old, both()));
  assert.match(behind, /version 0\.1\.7\.0, newer than this record/);
  assert.doesNotMatch(behind, /Previous Versions/);
});

test("version bump: the old package under the new name fails", () => {
  const f = next.folder();
  f.set("App_0.1.7.0_x64.msix", old.folder().get("App_0.1.6.0_x64.msix"));
  assert.equal(check(next, f).verdict, "FAIL");
});

test("version bump: a new record that carried over an old hash fails even when the folder agrees with it", () => {
  const text = next.text.replace(hash("app 0.1.7.0"), hash("app 0.1.6.0"));
  const f = next.folder();
  f.set("App_0.1.7.0_x64.msix", Buffer.from("app 0.1.6.0"));
  f.set("Version info 0.1.7.0.txt", Buffer.from(text));
  assert.deepEqual(fails(check({ ...next, text }, f)), ["The record gives App_0.1.7.0_x64.msix the same SHA-256 as a file of 0.1.6.0."]);

  const dir = mkdtempSync(join(tmpdir(), "records-"));
  try {
    writeFileSync(join(dir, "0.1.6.0.md"), old.text);
    writeFileSync(join(dir, "0.1.7.0.md"), text);
    const tool = fileURLToPath(new URL("./audit.mjs", import.meta.url));
    assert.throws(() => execFileSync(process.execPath, [tool, "--record", join(dir, "0.1.7.0.md")], { encoding: "utf8" }),
      (e) => e.status === 1 && e.stdout.includes("same SHA-256 as a file of 0.1.6.0"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("version bump: a heading that disagrees with the version row is refused", () => {
  assert.throws(() => parseRecord(next.text.replace("| Package version | 0.1.7.0 |", "| Package version | 0.1.6.0 |")), /version row says 0\.1\.6\.0/);
});

test("the failure table covers each case and never tells the reader to remove the app or trust a certificate", () => {
  const section = repo("troubleshooting.md").split("## If the install or the first launch fails")[1].split("\n## ")[0];
  const rows = section.split("\n").filter((l) => l.startsWith("| ") && !/^\| (What you see|---)/.test(l));
  for (const what of ["Certificate not trusted", "already installed", "dependency", "hang", "closes on launch"])
    assert.ok(rows.some((r) => r.split("|")[1].includes(what)), what);
  for (const row of rows) assert.doesNotMatch(row.split("|")[3], /\b(uninstall|reset|delete|install certificate|trusted people)\b/i);
});
