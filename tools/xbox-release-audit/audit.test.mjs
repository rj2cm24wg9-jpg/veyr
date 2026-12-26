import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { audit, parseRecord, templateGaps } from "./audit.mjs";
import { difference, driveText, UPLOADS } from "./drive-text.mjs";
import { higher, identity, problems, zipEntry } from "./update-check.mjs";
import { judge, LOW_PIXELS } from "./safe-start-check.mjs";
import { blanks, build, choose, facts, fill, GOING_BACK, packNames, plain, TEXTS } from "./godot-texts.mjs";
import { deflateRawSync } from "node:zlib";

const APP = "App_0.1.9.0_x64.msix", CER = "App_0.1.9.0_x64.cer";
const bytes = { [APP]: "app", "Microsoft.Dep.appx": "dependency", [CER]: "certificate" };
const hash = (s) => createHash("sha256").update(s).digest("hex");
const recordText = `# Version info 0.1.9.0\n\n| Run result | success |\n| Certificate expires | 1 Jan 2099 00:00 UTC |\n\n| File | Bytes | SHA-256 |\n| --- | --- | --- |\n${Object.entries(bytes).map(([n, b]) => `| ${n} | ${b.length} | ${hash(b)} |`).join("\n")}\n`;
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
  const text = `# Version info ${v}\n\n| Package version | ${v} |\n| Run result | success |\n| Certificate expires | 1 Jan 2099 00:00 UTC |\n\n${Object.entries(rows).map(([n, b]) => `| ${n} | ${b.length} | ${hash(b)} |`).join("\n")}\n`;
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

const POST_INSTALL = "post-install-0.1.6.0.md";

test("drive-upload holds exactly the generated texts, their checklist and the post-install list, in the checklist's order", () => {
  const names = readdirSync(new URL("../../Docs/xbox/drive-upload/", import.meta.url)).sort();
  assert.deepEqual(names, [...UPLOADS.map((u) => u.file), "README.md", POST_INSTALL].sort());
  const rows = [...repo("drive-upload/README.md").matchAll(/^\| \d \| `([^`]+)`/gm)].map((m) => m[1]);
  assert.deepEqual(rows, UPLOADS.map((u) => u.file));
});

test("the two Drive guides called current have not changed in the repository since they were uploaded", () => {
  // If this fails, the Drive copy is now stale: add the guide to UPLOADS and to the checklist.
  const uploaded = { "device-portal.md": "87601f7955a897f5b4f24c2495e9edf02aa0c6ff811ef729d82246a55f4c4c12", "controller.md": "03fa29b8af52f26b0ca7ecb0382073054f096fee294419715076ba83ee311159" };
  for (const [file, pin] of Object.entries(uploaded)) assert.equal(hash(repo(file).replace(/\r\n/g, "\n")), pin, file);
});

test("the guides name the newest version record, its files and its certificate", () => {
  const newest = readdirSync(new URL("../../Docs/xbox/versions/", import.meta.url))
    .filter((n) => /^\d+(\.\d+){3}\.md$/.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  const record = parseRecord(repo(`versions/${newest}`));
  const start = repo("README.md");
  assert.ok(start.includes(`Package **${record.version}**`), "README.md names another version");
  for (const f of record.files) if (!/\.cer$/i.test(f.name)) assert.ok(start.includes(`\`${f.name}\``), `README.md does not list ${f.name}`);
  assert.ok(repo("install-iphone.md").includes(`first install of ${record.version}`), "install-iphone.md");
  assert.ok(repo("update-reinstall.md").includes(record.thumbprint), "update-reinstall.md has another certificate");
  // any other package version written in a guide is a leftover
  for (const file of ["README.md", "install-iphone.md", "update-reinstall.md", "troubleshooting.md"])
    for (const v of repo(file).match(/\b0\.1\.\d+\.0\b/g) ?? []) assert.equal(v, record.version, `${file} still says ${v}`);
});

// the changes a Google Docs export makes: escapes, an empty table header, bold escaped inside tables, reflowed lines
const asExported = (text) => JSON.stringify({ fileContent: text
  .replace(/^(\d+)\. /gm, "$1.  ").replace(/^## (\d+)\./gm, "## $1\\.").replace(/_/g, "\\_").replace(/`/g, "")
  .replace(/^- /gm, "  - ").replace(/^\| --- .*$/gm, "| :-: | :-: |").replace(/^(\|.*)$/m, "|  |  |\n$1").replace(/([^\n])\n(?=  [^ -])/g, "$1") });

test("a read-back check accepts an export of the same words and catches a changed one", () => {
  for (const u of UPLOADS) {
    const text = driveText(u);
    assert.equal(difference(text, asExported(text)), null, u.file);
    assert.equal(difference(text, text), null, u.file);
  }
  const start = driveText(UPLOADS[0]);
  assert.match(difference(start, asExported(start.replace("five", "four"))), /prepared: .*five/);
  assert.match(difference(start, start.slice(0, -200)), /word \d+/);
  assert.match(difference(start, `${start}\nExtra line`), /Extra line/);
});

test("the post-install list names the newest package and exactly the record's hashes", () => {
  const newest = readdirSync(new URL("../../Docs/xbox/versions/", import.meta.url))
    .filter((n) => /^\d+(\.\d+){3}\.md$/.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  const text = repo(`versions/${newest}`), record = parseRecord(text), doc = repo(`drive-upload/${POST_INSTALL}`);
  assert.equal(POST_INSTALL, `post-install-${record.version}.md`);
  for (const v of doc.match(/\b0\.1\.\d+\.0\b/g)) assert.equal(v, record.version);
  const rows = [...doc.matchAll(/^\| ([^|]+?) \| (\d+) \| ([0-9a-f]{64}) \|\s*$/gm)].map((m) => ({ name: m[1], size: Number(m[2]), sha256: m[3] }));
  assert.deepEqual(rows, record.files);
  assert.deepEqual(doc.match(/(?:[0-9A-F]{2}:){19}[0-9A-F]{2}/g), [record.thumbprint]);
  // every other checksum written anywhere in it must be one the record holds
  for (const sum of doc.match(/\b[0-9a-f]{64}\b/g)) assert.ok(text.includes(sum), sum);
});

test("the post-install failure table covers each case, the right files and a section to go to", () => {
  const doc = repo(`drive-upload/${POST_INSTALL}`).replace(/\r\n/g, "\n");
  const section = doc.split("## 4. If the install failed")[1].split("\n## ")[0];
  const rows = section.split("\n").filter((l) => l.startsWith("| ") && !/^\| (Case|---)/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
  assert.deepEqual(rows.map((r) => r[0]), ["Certificate trust", "Wrong file set", "Version already installed", "Portal unreachable"]);
  const headings = [...doc.matchAll(/^## (\d)\./gm)].map((m) => m[1]);
  for (const [name, seen, capture, step, then] of rows) {
    assert.ok(seen && capture && step, name);
    assert.ok(headings.includes(/^Section (\d)/.exec(then)?.[1]), `${name} points nowhere`);
    assert.doesNotMatch(step, /\b(uninstall|reset|delete|install certificate|trusted people|turn off|disable|forward)\b/i, name);
  }
  // the files to choose are the record's app and every dependency, no more and no fewer
  const listed = [...section.matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1]).sort();
  const wanted = parseRecord(repo(`versions/${POST_INSTALL.match(/\d+(\.\d+){3}/)[0]}.md`)).files.map((f) => f.name).filter((n) => /\.(msix|appx)$/i.test(n)).sort();
  assert.deepEqual(listed, wanted);
});

test("an expired certificate fails, a near one is noted, and a missing date is never a pass", () => {
  const at = (now, text = recordText) => audit({ recordText: text, now: new Date(now) }).results.filter((x) => /certificate (is|expires|expired)|expiry/.test(x.text)).map((x) => x.status);
  const dated = recordText.replace("1 Jan 2099 00:00 UTC", "25 Dec 2029 12:40 UTC");
  assert.deepEqual(at("2026-12-25T13:00:00Z", dated), ["pass"]);
  assert.deepEqual(at("2029-10-01T00:00:00Z", dated), ["note"]);
  assert.deepEqual(at("2029-12-25T12:39:00Z", dated), ["note"]);
  assert.deepEqual(at("2029-12-25T12:40:00Z", dated), ["fail"]);
  assert.deepEqual(at("2030-06-01T00:00:00Z", dated), ["fail"]);
  for (const bad of ["", "three years"]) assert.deepEqual(at("2026-12-25T00:00:00Z", recordText.replace("1 Jan 2099 00:00 UTC", bad)), ["unknown"]);
});

test("the guides state the record's certificate expiry and warn against installing after it", () => {
  const newest = readdirSync(new URL("../../Docs/xbox/versions/", import.meta.url))
    .filter((n) => /^\d+(\.\d+){3}\.md$/.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  const { expires } = parseRecord(repo(`versions/${newest}`));
  assert.ok(Date.parse(expires) > Date.parse("2026-12-25"), `unreadable expiry: ${expires}`);
  const guides = ["README.md", "troubleshooting.md", "update-reinstall.md", `drive-upload/${POST_INSTALL}`, "drive-upload/0 - Start here.md"];
  for (const file of guides) {
    const text = repo(file).replace(/\s+/g, " ");
    assert.ok(text.includes(`**${expires}**`), `${file} does not state the expiry`);
    assert.match(text, /after that[^.]*(do not try to install|should be refused)|do not try to install it after/i, `${file} does not warn`);
  }
  // no other expiry date is written anywhere in them
  for (const file of guides)
    for (const date of repo(file).match(/\b\d{1,2} [A-Z][a-z]{2} 20[3-9]\d|\b\d{1,2} Dec 2029/g) ?? []) assert.ok(expires.startsWith(date), `${file}: ${date}`);
});

test("every prepared Drive text that mentions installing carries the same expiry and console-clock warning", () => {
  const newest = readdirSync(new URL("../../Docs/xbox/versions/", import.meta.url))
    .filter((n) => /^\d+(\.\d+){3}\.md$/.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  const { version, expires } = parseRecord(repo(`versions/${newest}`));
  const dated = `The ${version} signing certificate expires on **${expires}**. After that do not try to install it, and do not change the console's clock to get round it.`;
  // the blank template serves every version, so it has no date of its own to state
  const blank = "Do not try to install a package after its certificate has expired, and do not change the console's clock to get round it.";
  const installing = [...UPLOADS.map((u) => u.file), POST_INSTALL].filter((file) => /install/i.test(repo(`drive-upload/${file}`)));
  assert.equal(installing.length, UPLOADS.length + 1, "a text stopped mentioning installing: check this is meant");
  for (const file of installing) {
    const text = repo(`drive-upload/${file}`).replace(/\s+/g, " ");
    assert.ok(text.includes(file.startsWith("Version info template") ? blank : dated), `${file} lacks the warning`);
  }
});

test("the result template stays in step with the troubleshooting guide", () => {
  const form = repo("install-result-template.md"), guide = repo("troubleshooting.md");
  const column = (text, heading) => text.split(heading)[1].split("\n## ")[0].split("\n")
    .filter((l) => l.startsWith("| ") && !/^\| (What you see|Case|---)/.test(l)).map((l) => l.split("|")[1].replace(/\(.*$/, "").trim());
  // one line in the form for every failure the guide gives a safe step for, in the same words and order
  assert.deepEqual(column(form, "## If anything failed"), [...column(guide, "## If the install or the first launch fails"), "Something else"]);
  for (const field of [/Version shown in Device Portal/, /First launch: .*copy it exactly/, /\*\*exactly\*\*, with the whole code/])
    assert.match(form, field);
  // the form asks for the same report-box answers and files the guides explain
  for (const word of ["GPU", "SOFTWARE", "NO WEBGL2", "UNKNOWN", "NOT RUNNING AS A GAME"]) {
    assert.ok(form.includes(word), word);
    assert.ok(repo("install-iphone.md").includes(word), `install-iphone.md: ${word}`);
  }
  for (const file of [form, guide]) assert.ok(file.includes("renderer.json"));
  for (const code of form.match(/0x[0-9A-F]{8}/g) ?? []) assert.ok(guide.includes(code), code);
});

test("file names, counts, folder names, install order and step references agree across the release docs", () => {
  const all = readdirSync(new URL("../../Docs/xbox/", import.meta.url), { recursive: true })
    .map((n) => n.replaceAll("\\", "/")).filter((n) => /\.(md|txt)$/.test(n) && !n.startsWith("versions/"));
  const record = parseRecord(repo("versions/0.1.6.0.md"));
  const names = record.files.map((f) => f.name);
  const deps = names.filter((n) => n.startsWith("Microsoft."));
  const word = (n) => ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"][n];
  for (const file of all) {
    const text = repo(file).replace(/\\_/g, "_");
    // a package file is either one the record lists or the placeholder for a later version
    for (const name of text.match(/Microsoft\.[\w.]+?\.appx|Veyrmarch_[\w.]+?_x64\.(msix|cer)/g) ?? [])
      assert.ok(names.includes(name) || name.includes("0.1.N.0"), `${file}: ${name}`);
    for (const [, n] of text.matchAll(/\b(\w+)\*{0,2} `?Microsoft\.`? files/g))
      if (!/^(every|the|several|all)$/i.test(n)) assert.equal(n, word(deps.length), `${file}: ${n} Microsoft files`);
    assert.doesNotMatch(text, /Ready To Install|Ready-to-Install|Ready for Install|Previous versions/, `${file}: folder name`);
    for (const path of text.match(/Veyrmarch \/ [^*\n]+?(?=\*\*)/g) ?? [])
      assert.match(path, /^Veyrmarch \/ Xbox Development \/ (Ready to Install|Guides)$/, `${file}: ${path}`);
  }
  // the first-install table lists what the record lists (not the .cer), app first; the failure list has the same order
  const start = repo("README.md");
  const rows = [...start.matchAll(/^\| `([^`]+)` \| (step 3, the app|step 3, dependency|reading only) \|/gm)].map((m) => m[1]);
  assert.deepEqual([...rows].sort(), names.filter((n) => !n.endsWith(".cer")).sort());
  assert.match(rows[0], /\.msix$/);
  assert.ok(start.includes(`save these ${word(rows.length)} files`));
  const listed = [...repo(`drive-upload/${POST_INSTALL}`).matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1]);
  assert.deepEqual(listed, rows.slice(0, -1));
  // "step 4" and "steps 3 and 4" point at the sections of the first-install guide that they mean
  const heading = (n) => new RegExp(`^## ${n}\\. (.*)$`, "m").exec(start)?.[1];
  assert.match(heading(3), /^Install/);
  assert.match(heading(4), /Game/);
  assert.match(heading(6), /send back/);
  assert.ok(repo("troubleshooting.md").includes("(`README.md`, step 4)"));
  assert.ok(repo("update-reinstall.md").includes("steps 3 and 4"));
});

test("the iPhone to Device Portal path never orders a setting changed, and matches the form at each step", () => {
  const flat = (file) => repo(file).replace(/\s+/g, " ");
  for (const file of ["README.md", "troubleshooting.md", `drive-upload/${POST_INSTALL}`]) {
    assert.doesNotMatch(flat(file), /turn off (VPN|a VPN)|Private Relay off/i, file);
    assert.match(flat(file), /VPN/, file);
  }
  const start = flat("README.md");
  for (const must of [/copy its words exactly/, /Add no certificate, change no setting and do not uninstall/, /NOT RUNNING AS A GAME\*\*: go back to step 4/,
    /version Device Portal shows/, /OS version/, /`INSTALL\.txt` came with the package and is older than this page/])
    assert.match(start, must);
  // wherever the certificate file is mentioned as not needed, a complaint about certificates means stop
  for (const file of ["README.md", "install-iphone.md"]) assert.match(flat(file), /complains about a certificate, stop and report/, file);
});

test("the hotfix pages stay NOT ready, keep 0.1.6.0, and promise no more than the build does", () => {
  const flat = (file) => repo(file).replace(/\s+/g, " ");
  const install = flat("hotfix-install-template.md"), decide = flat("hotfix-decision.md"), capture = flat("hotfix-capture.md");
  // delete this line only in the change that fills the template for a real fix
  assert.match(install, /NOT READY\. There is no new package of the browser app\. Do not install anything from this page/);
  for (const text of [install, decide]) assert.match(text, /0\.1\.6\.0/);
  assert.match(install, /Do not uninstall it/);
  assert.match(install, /deletes the package's saves/);
  assert.match(decide, /Signing is not the same certificate/);
  for (const must of [/`Veyrmarch\.Shell`/, /`CN=Veyrmarch`/, /higher than 0\.1\.6\.0/]) assert.match(decide, must);
  for (const must of [/Game \/ App/, /GPU \/ SOFTWARE \/ NO WEBGL2 \/ UNKNOWN/, /Memory:/, /renderer\.json/, /Edge/, /Choosing a world/, /menu answering/])
    assert.match(capture, must);
});

/** A one-file zip, enough for the reader: local header, central directory, end record. */
const zip = (name, text, method) => {
  const data = method === 8 ? deflateRawSync(Buffer.from(text)) : Buffer.from(text), n = Buffer.from(name);
  const head = (size, sig, fill) => { const b = Buffer.alloc(size); b.writeUInt32LE(sig, 0); fill(b); return b; };
  const local = head(30, 0x04034b50, (b) => { b.writeUInt16LE(method, 8); b.writeUInt16LE(n.length, 26); });
  const central = head(46, 0x02014b50, (b) => { b.writeUInt16LE(method, 10); b.writeUInt32LE(data.length, 20); b.writeUInt16LE(n.length, 28); });
  const at = local.length + n.length + data.length;
  const end = head(22, 0x06054b50, (b) => { b.writeUInt16LE(1, 10); b.writeUInt32LE(at, 16); });
  return Buffer.concat([local, n, data, central, n, end]);
};
const zipOf = (all) => {
  const one = Object.entries(all).map(([n, d]) => { const z = zip(n, d, 0), cut = z.readUInt32LE(z.length - 6); return [z.subarray(0, cut), z.subarray(cut, -22)]; });
  let at = 0;
  const lists = one.map(([local, central]) => { const c = Buffer.from(central); c.writeUInt32LE(at, 42); at += local.length; return c; }), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(one.length, 10); end.writeUInt32LE(at, 16);
  return Buffer.concat([...one.map(([local]) => local), ...lists, end]);
};
const manifest = (v, name = "Veyrmarch.Shell", pub = "CN=Veyrmarch") => `<Package><Identity Name="${name}" Publisher="${pub}" Version="${v}" ProcessorArchitecture="x64" /></Package>`;
const dryRun = (v, ...who) => problems(identity(zipEntry(zip("AppxManifest.xml", manifest(v, ...who), 8), "AppxManifest.xml").toString()), `Veyrmarch_${v}_x64.msix`);

test("the update dry run passes a higher version of the same app and nothing else", () => {
  for (const v of ["0.1.7.0", "0.1.10.0", "0.2.0.0"]) assert.deepEqual(dryRun(v), [], v);
  for (const v of ["0.1.6.0", "0.1.5.0", "0.0.9.0"]) assert.match(dryRun(v).join(), /not higher/, v);
  assert.match(dryRun("0.1.7.0", "Veyrmarch.Other").join(), /second app/);
  assert.match(dryRun("0.1.7.0", "Veyrmarch.Shell", "CN=veyrmarch").join(), /letter case/);
  assert.match(problems(identity(manifest("0.1.7.0")), "Veyrmarch_0.1.6.0_x64.msix").join(), /does not match/);
  assert.equal(higher("0.1.10.0", "0.1.9.0"), true);
  assert.equal(zipEntry(zip("a.txt", "stored", 0), "a.txt").toString(), "stored");
  assert.throws(() => zipEntry(Buffer.from("not a zip at all, just some words"), "a"), /not a zip/);
});

test("the update page keeps 0.1.6.0 and never offers uninstalling without a yes", () => {
  const page = repo("update-over-0.1.6.0.md").replace(/\s+/g, " ");
  for (const must of [/always different/, /Never re-run an old build/, /expected, not established/, /Nothing is deleted/,
    /Uninstalling happens only if Charlie says yes/, /Keep 0\.1\.6\.0 installed/]) assert.match(page, must);
  // the rollback record is frozen
  assert.equal(hash(repo("versions/0.1.6.0.md")), "ad224d803c7d8ffaddc5ac490a261e60a36c902b645fea763c95866ea37e576c");
});

test("the Safe Startup gate passes only a small picture and a moving menu under software drawing", () => {
  const good = { menu: true, renderer: "SOFTWARE", canvas: "1200x675", pixels: 1200 * 675, moved: true, world: true, worldCanvas: "1200x675", worldPixels: 1200 * 675 };
  assert.equal(judge(good).verdict, "PASS");
  assert.equal(judge({ ...good, pixels: LOW_PIXELS }).verdict, "FAIL");
  assert.equal(judge({ ...good, moved: false }).verdict, "FAIL");
  assert.match(judge({ ...good, world: false, stage: "character list" }).why.join(), /no world within .*character list/);
  assert.equal(judge({ ...good, world: false }).verdict, "FAIL");
  assert.match(judge({ ...good, worldPixels: LOW_PIXELS }).why.join(), /in the world it draws/);
  assert.match(judge({ menu: false, challenged: true }).why.join(), /security check, not the game/);
  for (const m of [{ menu: false }, { ...good, renderer: "GPU" }, { ...good, renderer: "" }, { ...good, pixels: 0 }, {}])
    assert.equal(judge(m).verdict, "UNKNOWN", JSON.stringify(m));
  // the budget is Low's own, as the game has it
  assert.match(readFileSync(new URL("../../web/src/input/platform.ts", import.meta.url), "utf8"), /PIXELS[^\n]*low: 1600 \* 900/);
  const page = repo("safe-startup-release.md").replace(/\s+/g, " ");
  for (const must of [/merged and deployed/, /Not yet retested on the console/, /live site was not measured/, /Roll back if/, /does not\*\* judge speed/, /ask first/, /fixed only when the person at the Xbox says so/])
    assert.match(page, must);
});

test("undoing the web change names a target without it, and SOFTWARE no longer ends the retest", () => {
  const flat = (file) => repo(file).replace(/\s+/g, " ");
  const gate = flat("safe-startup-release.md");
  for (const must of [/Revert #289 through the merge queue/, /roll production back to `9b6b446e`/, /every one since `42561bd2` still contains this change/])
    assert.match(gate, must);
  for (const file of ["safe-startup-release.md", "hotfix-decision.md", "hotfix-install-template.md"])
    assert.doesNotMatch(flat(file), /put the previous production deployment back|back to the previous one|no fix exists|There is no fix/i, file);
  for (const file of ["README.md", "install-iphone.md", "troubleshooting.md", "release-checklist.md"]) {
    assert.doesNotMatch(flat(file), /SOFTWARE\W+(or \W*NO WEBGL2\W+)?(:|\|) ?(stop|The processor is drawing\. Stop)/i, file);
    assert.match(flat(file), /SOFTWARE[^|]*(\|[^|]*)?carry on/, file);
  }
  // one answer to where 0.1.6.0 goes, and nobody uploads without a yes
  assert.match(flat("update-over-0.1.6.0.md"), /until Charlie approves a newer package.*Previous Versions/);
  assert.match(flat("release-checklist.md"), /Only after Charlie approves this package/);
  assert.doesNotMatch(repo("release-checklist.md"), /^RUN=\d/m);
  assert.match(flat("hotfix-decision.md"), /Capabilities unchanged: `internetClient` only/);
});

test("the old browser app's pages say so, and nothing here moves or replaces the Godot game", () => {
  const flat = (file) => repo(file).replace(/\n> /g, " ").replace(/\s+/g, " ");
  for (const file of ["README.md", "install-iphone.md", "update-reinstall.md", "troubleshooting.md", ...UPLOADS.map((u) => `drive-upload/${u.file}`).filter((f) => f.endsWith(".md"))]) {
    const top = flat(file).slice(0, 600);
    assert.match(top, /for the old browser app \(0\.1\.x\) only/, file);
    assert.match(top, /does not update or remove the browser app\. Keep both/, file);
  }
  for (const file of ["hotfix-capture.md", "hotfix-decision.md", "hotfix-install-template.md", "update-over-0.1.6.0.md", "safe-startup-release.md", "release-checklist.md", "release-audit.md", "install-result-template.md", "drive-upload/README.md", `drive-upload/${POST_INSTALL}`])
    assert.match(flat(file).slice(0, 400), /Old browser app \(`Veyrmarch\.Shell`, 0\.1\.x\) only/, file);
  assert.doesNotMatch(flat("release-checklist.md"), /Move whatever is in/);
  assert.match(flat("release-checklist.md"), /Never move, rename or trash a Godot file or folder/);
  // the audit still fails on it, but never tells anyone to move it
  const f = files();
  f.set("Veyrmarch_0.2.18.0_x64.msix", Buffer.from("godot"));
  const r = run(f), stray = r.results.find((x) => x.text.includes("0.2.18.0"));
  assert.equal(r.verdict, "FAIL");
  assert.match(stray.action, /different app\. Leave it where it is/);
  // and the two apps cannot be taken for one another
  assert.ok(problems(identity(zipEntry(zip("AppxManifest.xml", manifest("0.2.18.0", "Veyrmarch.Game"), 8), "AppxManifest.xml").toString()), "Veyrmarch_0.2.18.0_x64.msix").some((p) => /second app/.test(p)));
});

const FACTS = ["settings", "network", "1440", "people", "large", "free", "down", "caves", "pad", "report", "back", "told", "saves", "late", "captions"], NEWER = ["calm", "loop", "home", "mixer", "one"];
// every combination of FACTS; the four newer ones only choose lines of their own, so each combination gets one of their sixteen answers in turn, and the last of FACTS both ways
const every = Array.from({ length: 1 << FACTS.length }, (_, n) => ({ ...Object.fromEntries(FACTS.map((f, i) => [f, Boolean(n & (1 << i))])), ...Object.fromEntries(NEWER.map((f, i) => [f, Boolean((n ^ (n >> 5) ^ (n >> 11)) & (1 << i))])) }));
const drafts = Object.fromEntries(TEXTS.map((n) => [n, repo(`godot-next/${n}`)]));
const [INSTALL, SCRIPT, REPORT, CHANGES, ISSUES, BACK] = TEXTS;

test("the drafts for the next Godot package cannot pass for a release and promise nothing unproven", () => {
  // delete this loop only in the change that puts an accepted package's texts here
  for (const [n, text] of Object.entries(drafts)) {
    assert.match(text, /^DRAFT - NOT A RELEASE\. The package for this text has not been handed over yet\./, n);
    assert.ok(text.includes("{VERSION}"), n);
  }
  for (const known of every) {
    const text = Object.fromEntries(TEXTS.map((n) => [n, choose(drafts[n], known)])), said = JSON.stringify(known);
    const [install, script, , changes, issues, back] = TEXTS.map((n) => text[n].replace(/\s+/g, " "));
    for (const n of TEXTS) {
      assert.doesNotMatch(text[n], /^\[|\n{4}/m, `${n} ${said}`);
      // while a blank is left, the first line says it is a draft; a filled text has neither
      assert.match(fill(text[n], { VERSION: "9.9.9.9" }), blanks(text[n]).length > 1 ? /^DRAFT/ : /^(?!DRAFT)/, `${n} ${said}`);
      const full = fill(text[n], Object.fromEntries(blanks(text[n]).map((b) => [b.slice(1, -1), "x"])));
      assert.doesNotMatch(full, /DRAFT|[{}]/, `${n} ${said}`);
      // a step that names a row nobody can find is worse than no step
      const other = known.settings ? [/Menu, Options/, /Show frame rate/, /Text and HUD size/, /Open my world to friends/, /Ash's world/, /pressed in while you walk/, /"Voice chat"/, /Nobody is asked/]
        : [/Menu, Settings/, /Show frame times/, /HUD and text size/, /world code/, /Realm \(1 of 4\)/, /Let Bea in/, /asked, and let B in/];
      const mine = n === CHANGES ? text[n].split("0.2.18.0 (25 December 2026)")[0] : text[n];
      for (const word of other) assert.doesNotMatch(mine, word, `${n}: ${word} ${said}`);
    }
    // one version cannot always join the other's world, and then both consoles are updated before anybody tries
    for (const t of [install, script, issues]) assert.equal(/cannot play together/.test(t), known.network, said);
    assert.match(install, /Do not install 0\.2\.7\.0 or 0\.2\.8\.0/);
    assert.match(install, /NOT YET PROVEN ON A CONSOLE/);
    assert.match(issues, /No version of the Godot game is known to run on a console/);
    assert.match(changes, /None of this is proven on your console yet/);
    assert.match(back, /has not been tried on a console/);
    // no way back, and no update, before the saves are copied; never the button beside the disk
    assert.match(install, /DO NOT UNINSTALL the old one first: that deletes its saves/);
    assert.ok(install.indexOf("copy its saves first") < install.indexOf("My games & apps, Add"));
    // the way back goes over the new game and keeps the journey; uninstalling is only the last resort, after the copy
    const order = ["save the .msix and the .appx of this folder to Files", "2. COPY THE SAVES FIRST", "Choose Veyrmarch_{BACK}_x64.msix, not {VERSION}", "DO NOT UNINSTALL anything first", "Not your journey? Quit", "IF THE XBOX REFUSES {BACK}",
      "Do it only when you have the copies of step 2", 'see that this Xbox takes a save back, while nothing is deleted yet: step 15 of "3 - CHARLIE TEST.txt"', "DO NOT UNINSTALL. Say so", "Copy the saves once more", "uninstall Veyrmarch Godot. THIS DELETES ITS SAVES"].map((s) => back.indexOf(s));
    assert.ok(order.every((n, i) => n > (order[i - 1] ?? 0)), `${order} ${said}`);
    // the older game has the higher number, so nobody may take it for the newer one
    if (known.back || !known.one) assert.match(install, new RegExp(`"${GOING_BACK}" ${known.back ? "beside them holds the older game" : "may be added here later, with the older game"} under a higher number\\. Take nothing from it now`));
    assert.match(back, /0\.2\.7\.0 and 0\.2\.8\.0 have the crash at the start/);
    for (const t of [install, script, back]) {
      assert.match(t, /The bin under "Delete" stands right beside.{0,40}never press/i);
      // an older journey is a journey too, and two consoles give files of the same names
      assert.match(t, /press the disk under "Save" in every row: slot_1\.json, slot_1\.json\.bak, and any with "set_aside"/i);
      assert.match(t, /one for each console|in two folders/);
    }
    // quitting is itself a save: in the older game it goes over the damaged file, and only the copy beside it is left
    assert.equal(/Quitting already saves the new one over slot_1\.json, but slot_1\.json\.bak is still the old one/.test(issues), !known.told, said);
    assert.match(install, /Add no certificate and change no setting/);
    assert.match(install, /set App type to GAME/);
    assert.match(issues, /ElevenLabs.*left out until their licence is confirmed/);
    assert.match(issues, /No voice chat\. The package asks for no microphone/);
    // the birds are either there or not, in all three texts alike; nothing else is heard of a village that stands still at 19:00 without weather
    for (const [t, there, not] of [[script, /Also birds: softly in the village/, /No birdsong is right for now/],
      [changes, /a free one chosen to sound like it plays/, /they are silent/], [issues, /Free recordings, chosen to sound like them/, /they are silent/]])
      assert.deepEqual([there.test(t), not.test(t)], [known.free, !known.free], said);
    // falling and being pulled up is tried, asked about and told of together, or not at all
    for (const t of [script, text[REPORT], changes]) assert.equal(/holds? X beside|holds X for 3 seconds|A pulled B up/.test(t), known.down, said);
    // what the next start says after a crash; and a page about the older version is not taken for a crash of this one
    for (const t of [install, script, issues]) assert.equal(/The last start worked/.test(t), !known.report, said);
    for (const t of [changes, issues]) assert.equal(/next start opens the report page by itself|which the page then names/.test(t), known.report, said);
    for (const t of [install, script, back]) assert.match(t, /A report page comes first\? It tells of the start before this one, so of (the older version|\{VERSION\})/);
    for (const t of [changes, issues]) assert.equal(/mended from its last good copy/.test(t), known.told, said);
    assert.equal(/This version does not say so/.test(issues), !known.told, said);
    for (const [t, words] of [[changes, /tries again after 15 seconds/], [issues, /Your journey could not be saved/]]) assert.equal(words.test(t), known.saves, said);
    assert.deepEqual([/Captions has three steps/, /Subtitles turns it off/].map((w) => w.test(changes)), [known.captions, !known.captions], said);
    // no written sound is looked for before it is switched on
    assert.equal(/Captions: All sounds\. It begins at Speech/.test(script), known.captions, said);
    assert.equal(/no longer refused by the host/.test(changes), known.late, said);
    assert.equal(/A quick second press can give up/.test(issues), known.settings && !known.calm, said);
    assert.equal(/A quick second press of A no longer/.test(changes), known.settings && known.calm, said);
    assert.equal(/The Second Bell plays as in the browser game/.test(changes) && /The day stands still/.test(issues), known.loop, said);
    assert.deepEqual([/The host's game can close by itself/.test(issues), /while a sound was being mixed/.test(changes)], [!known.mixer, known.mixer], said);
    assert.deepEqual([/Bram, Warden/.test(changes), /Cookie and Bram can be fought/.test(issues), /LB held with Y is building/.test(script), /Only Cookie has a fight/.test(issues)], [known.home, known.home, known.home, !known.home], said);
    assert.equal(/beside them holds the older game/.test(install) && /The way back \(folder/.test(issues), known.back, said);
    assert.equal(/may be added here later/.test(install) && /The way back to the older game is not ready yet/.test(issues), !known.back && !known.one, said);
    // no older version starts on an Xbox One: promise none, and claim no start that nobody has seen
    assert.equal(/There is no older game to go back to on an Xbox One/.test(install) && /There is no way back on an Xbox One[^]*do not uninstall/.test(issues), !known.back && known.one, said);
    assert.equal(/first version made to start/.test(install) && /It has not been seen on a real one/.test(issues) && /Not seen on a console yet/.test(changes), known.one, said);
    for (const t of [script, changes]) assert.equal(/only tells the game that you are back|when the controller comes back/.test(t), known.pad, said);
    for (const t of [changes, issues]) assert.equal(/can be walked into: Moss Hollow/.test(t), known.caves, said);
    assert.equal(/no way leads into them/.test(issues), !known.caves, said);
    for (const n of TEXTS) assert.doesNotMatch(text[n], /crickets|\brain\b|\bstream\b/, `${n} ${said}`);
    // the owner, 26 December 2026: "Hold those clothes"
    assert.match(issues, /heroes' clothes and Aldric's beard, held back on 26 December, are not in this package/);
    assert.match(changes, known.people ? /clothes and the beard you held back on 26 December are not in it/ : /You and your friends are still simple shapes/);
    // the crash lane's test builds are never offered as the replacement
    assert.doesNotMatch(install, /0\.2\.(19|2\d|3\d)\.0/);
  }
  const notes = repo("godot-next/README.md").replace(/\s+/g, " ");
  assert.match(notes, /0\.2\.20\.0 \(run 51848283493\) is not the replacement/);
  assert.match(notes, /Move, rename, replace and delete nothing/);
  assert.match(notes, /It must say ACCEPTED for the very file that goes to Drive/);
  // nobody may read these pages as leave to upload a build that has the clothes, or one that is silent
  assert.match(notes, /"Hold those clothes"/);
  assert.match(notes, /0\.2\.21\.0, 0\.2\.24\.0, 0\.2\.28\.0, 0\.2\.29\.0 and 0\.2\.39\.0 \(lane 6's branch\) \| They have the heroes' clothes/);
  assert.match(notes, /0\.2\.33\.0 \(`main`\) \| Silent/);
  assert.match(notes, /guard must find nothing held in it/);
  assert.match(notes, /0\.2\.7\.0 and 0\.2\.8\.0, still loose in Ready to Install, have the crash at the start: never hand them out/);
  assert.match(notes, /A session's word that it uploaded something is not enough/);
  for (const f of [...FACTS, ...NEWER]) assert.ok(notes.includes(`\`[${f}]\``), f);
});

test("Charlie's test pack has an answer to send back for every step, whichever game it is for", () => {
  assert.deepEqual(blanks(drafts[SCRIPT]), ["{BEFORE}", "{DRIVE FOLDER}", "{SHA256}", "{SIZE}", "{VERSION}"]);
  assert.deepEqual(blanks(drafts[REPORT]), ["{SIZE}", "{VERSION}"]);
  for (const known of every) {
    const raw = choose(drafts[SCRIPT], known), form = choose(drafts[REPORT], known), script = raw.replace(/\s+/g, " ");
    const steps = [...raw.split("IF IT FREEZES")[0].matchAll(/^(\d+)\. [A-Z][A-Z ]+[.A-Z]/gm)].map((m) => Number(m[1]));
    assert.deepEqual(steps, Array.from({ length: 15 }, (_, i) => i + 1), JSON.stringify(known));
    assert.deepEqual([...new Set([...form.matchAll(/^(\d+) .*:$/gm)].map((m) => Number(m[1])))], steps);
    // saves are copied before the update, logs before the next starts wipe them, and nothing asks for a risky step
    assert.ok(script.indexOf("COPY THE SAVES") < script.indexOf("2. UPDATE"));
    assert.ok(script.indexOf("14. FETCH THE LOGS") < script.indexOf("15. PUT A SAVE BACK"));
    assert.match(script, /DO NOT UNINSTALL/);
    assert.match(script, /BEFORE you start it again, fetch the files of step 14/);
    assert.match(script, /Do not uninstall, reset the app, add a certificate or change a network or security setting/);
    assert.match(script, /left out on purpose until their licence is settled/);
    // the only version it names is the one it replaces: its own comes from the accepted package
    assert.doesNotMatch(raw + form, /\b0\.\d+\.(?!18\.0)\d+\.\d+\b/);
    assert.match(form, /Never send the Device Portal password/);
    for (const field of ["Clock time:", "Step number:", "Words on the screen or report page, exactly:", "Files fetched BEFORE starting again (yes / no):", "Same thing again on the second try:"])
      assert.ok(form.includes(`\n${field}`), field);
  }
});

const hud = (word) => `\t_button("Save", _save)\n\t_button("${word}", open_page)\n`;
const OLD_START = "if (wants_report() || (journal::last.known && !journal::last.ok)) {", NEW_START = "if (wants_report() || went_wrong(journal::last)) {";
const source = (word, proto, picture, start = OLD_START, saves = "", coop = "", settings = "") => ({ "native-godot/scripts/audio/sound.gd": "", "native-godot/scripts/core/settings.gd": settings, "native-godot/scripts/net/coop.gd": coop, "native-godot/scripts/core/save_game.gd": saves, "xbox-native/host/app.cpp": start, "native-godot/scripts/ui/hud.gd": hud(word), "native-godot/scripts/net/net.gd": `const PROTO := ${proto} ## raised when\n`, "xbox-native/engine/platform/uwp/display_server_uwp.cpp": picture });
const OLD_PICTURE = "const Size2i most = pc ? Size2i(3840, 2160) : Size2i(1920, 1080);", NEW_PICTURE = "const Picture picture = picture_for(device, window, screen);";

test("what the texts depend on is read from the package, and an unknown answer stops them", () => {
  const read = (files, names = [], size = 62_000_000) => facts({ at: (p) => (names.length && p.endsWith("/sound.gd") ? "process_frame.connect(_let_the_mixer_finish)" : files[p]) ?? (p.endsWith("/together_page.gd") ? "const CALM := 0.35" : undefined), names, size });
  assert.deepEqual(read(source("Options", 1, OLD_PICTURE)), { settings: false, network: false, 1440: false, one: false, people: false, large: false, free: false, down: false, caves: false, pad: false, told: false, saves: false, late: false, calm: false, loop: false, home: false, mixer: false, captions: false, report: false });
  assert.deepEqual(read(source("Settings", 2, `${NEW_PICTURE} gl_manager`, NEW_START, "This journey was mended from its last good copy. could not be opened, and nothing of it is lost", "func stand_here() -> void:", '"captions": {"page": "Screen"'), ["art/heroes/maren.glb", "audio/free/amb_night.ogg.import", "scripts/net/downed.gdc", "scripts/input/pad_hold.gdc", "scripts/dig/caves.gdc", "scripts/ui/together_page.gdc", "scripts/story/second_bell.gdc", "scripts/build/home.gdc"], 140_000_000), { settings: true, network: true, 1440: true, one: true, people: true, large: true, free: true, down: true, caves: true, pad: true, told: true, saves: true, late: true, calm: true, loop: true, home: true, mixer: true, captions: true, report: true });
  assert.throws(() => read(source("Choices", 1, OLD_PICTURE)), /Options or Settings/);
  assert.throws(() => read(source("Options", "", OLD_PICTURE)), /network version/);
  assert.throws(() => read(source("Options", 1, "")), /how large the picture/);
  for (const start of ["", OLD_START + NEW_START]) assert.throws(() => read(source("Options", 1, OLD_PICTURE, start)), /what the next start says/);
  assert.equal(choose("a\r\n[settings]b\n[not settings][people]c\n[not settings][not people]d\ne", { settings: false, people: false }), "a\nd\ne");
  assert.throws(() => choose("[setings]b", { settings: true }), /no such fact/);
  for (const late of [" [settings]b", "[settings] [not settings]b", "a [ Not  settings ] b"]) assert.throws(() => choose(late, { settings: true }), /not at the start of its line/, late);
  assert.equal(plain("# A *b*\n\n| | |\n| --- | --- |\n| **One** | `x` | y |\n\n*two\nthree*\n\n## Without a console\n\nx\n\n## Limits\n"), "A B\n\n- One: x | y\n\ntwo\nthree\n\nLIMITS\n");
});

test("the tool writes the files for Drive only for the very package and way back that were accepted", () => {
  const dir = mkdtempSync(join(tmpdir(), "godot-texts-")), out = join(dir, "out");
  try {
    // a game file of format 4 with one name in it
    const name = Buffer.from("res://audio/free/a.ogg\0\0"), pck = Buffer.alloc(112 + 4 + 4 + name.length + 36);
    pck.write("GDPC"); pck.writeUInt32LE(4, 4); pck.writeBigUInt64LE(112n, 32); pck.writeUInt32LE(1, 112); pck.writeUInt32LE(name.length, 116); name.copy(pck, 120);
    assert.deepEqual(packNames(pck), ["audio/free/a.ogg"]);
    const v = "0.2.99.0", msix = `Veyrmarch_${v}_x64.msix`, oldMsix = "Veyrmarch_0.2.99.1_x64.msix", library = { "Microsoft.VCLibs.x64.14.00.appx": "library" };
    const next = { [msix]: zipOf({ "Veyrmarch.pck": pck }), [`Veyrmarch_${v}_x64.cer`]: "certificate", ...library }, older = { [oldMsix]: "the older game", "Veyrmarch_0.2.99.1_x64.cer": "another certificate", ...library };
    const sums = (all) => Object.fromEntries(Object.entries(all).map(([n, d]) => [n, { sha256: hash(d) }]));
    const records = {
      next: { version: v, certificate: "AB12", files: sums(next), run: { id: 7, commit: "abc123", branch: "main" }, answer: "accepted" },
      back: { version: "0.2.99.1", files: sums(older), over: { version: v, msix: hash(next[msix]) }, answer: "accepted" },
    };
    for (const [folder, all] of Object.entries({ next, back: older })) {
      mkdirSync(join(dir, folder));
      for (const [n, data] of Object.entries(all)) writeFileSync(join(dir, folder, n), data);
    }
    writeFileSync(join(dir, "back", "ROLLBACK.txt"), "the build lane's own words");
    writeFileSync(join(dir, "friend.txt"), "wait until the host lets you in\n");
    writeFileSync(join(dir, "LICENCES.txt"), "GODOT ENGINE\n\nPermission is hereby granted\n");
    const page = { ...source("Settings", 2, OLD_PICTURE), "native-godot/TOGETHER.md": "# Together\n", "native-godot/ASSETS.md": "# Assets\n", "native-godot/scripts/ui/fonts/LICENSE-Cinzel.txt": "font\n" };
    const git = (what, ref) => (what === "ls-tree" ? Object.keys(page).filter((p) => p.includes("/fonts/")).join("\n") : page[ref.replace("abc123:", "")]);
    let folder = "A folder";
    const go = (change = {}, ...words) => {
      const what = Object.entries(records).flatMap(([n, r]) => { writeFileSync(join(dir, `${n}.json`), JSON.stringify({ ...r, ...change[n] })); return [join(dir, n), join(dir, `${n}.json`)]; });
      return build([...what, "--folder", folder, "--date", "1 January 2027", "--licences", join(dir, "LICENCES.txt"), "--out", out, "--friend", join(dir, "friend.txt"), ...words], git);
    };
    for (const [which, r] of Object.entries(records)) {
      const own = `Veyrmarch_${r.version}_x64.msix`;
      for (const answer of ["refused", "not decided", undefined]) assert.throws(() => go({ [which]: { answer } }), new RegExp(`${which}\\.json says .*nothing goes to Drive`));
      assert.throws(() => go({ [which]: { files: { ...r.files, [own]: { sha256: hash("another") } } } }), /_x64\.msix is not the file that was accepted/);
      assert.throws(() => go({ [which]: { version: "0.2.98.0" } }), /0\.2\.98\.0_x64\.msix is not the file that was accepted/);
      // nor one file too many, or too few
      writeFileSync(join(dir, which, "Veyrmarch_0.2.20.0_x64.msix"), "a refused one");
      assert.throws(() => go(), /0\.2\.20\.0_x64\.msix is not the file that was accepted/);
      rmSync(join(dir, which, "Veyrmarch_0.2.20.0_x64.msix"));
      assert.throws(() => go({ [which]: { files: { ...r.files, "lost.appx": { sha256: hash("x") } } } }), /lost\.appx is not the file that was accepted/);
    }
    // a way back that was accepted for another build of the same number, or a record that is not of a way back
    for (const over of [{ version: v, msix: hash("another build") }, undefined]) assert.throws(() => go({ back: { over } }), /the way back was accepted for another package than 0\.2\.99\.0/);
    assert.throws(() => build([join(dir, "next"), join(dir, "next.json"), "--folder", folder, "--date", "x", "--licences", "x", "--out", out, "--friend", join(dir, "friend.txt")], git), /the folder of the way back and its record/);
    folder = " "; assert.throws(() => go(), /--folder is missing/); folder = "A folder";
    // what the package answers itself cannot be typed over, and an empty answer is none
    for (const word of ["SHA256=", "VERSION=0.2.18.0", "BACK=0.2.18.0", "WHAT THE FIVE WEAR INSTEAD=  ", "=x", "words"]) assert.throws(() => go({}, word), /give BLANK=words/, word);
    assert.equal(existsSync(out), false);

    // the game may go first, but only when that is said: then no file and no number of an older game is among them
    const first = [join(dir, "next"), join(dir, "next.json"), "--way-back-later", "--folder", folder, "--date", "1 January 2027", "--licences", join(dir, "LICENCES.txt"), "--out", out, "--friend", join(dir, "friend.txt")];
    go(); rmSync(out, { recursive: true });
    assert.equal(build(first, git), 0);
    assert.deepEqual(readdirSync(out).filter((n) => n === GOING_BACK || n === BACK), []);
    assert.match(readFileSync(join(out, ISSUES), "utf8"), /The way back to the older game is not ready yet/);
    for (const n of readdirSync(out).filter((n) => n.endsWith(".txt"))) assert.doesNotMatch(readFileSync(join(out, n), "utf8"), /0\.2\.99\.1|DRAFT/, n);
    rmSync(out, { recursive: true });
    writeFileSync(join(dir, "next.json"), JSON.stringify({ ...records.next, answer: "refused" }));
    assert.throws(() => build(first, git), /nothing goes to Drive/);

    // when Charlie may have a package between, the texts name it, and ask what is new and whether the update over it was tried
    assert.equal(go({}, "--after", "0.2.98.0"), 1);
    rmSync(out, { recursive: true });
    assert.equal(go({}, "--after", "0.2.98.0", "NEW=New since 0.2.98.0: a cave.", "TRIED OVER=0.2.98.0", "OLDER=0.2.98.0"), 0);
    for (const [n, words] of [[INSTALL, "It replaces 0.2.98.0, or 0.2.18.0 if you never"], [SCRIPT, "Install over 0.2.98.0, or 0.2.18.0 if"], [CHANGES, "what follows. New since 0.2.98.0: a cave. None"], [ISSUES, "Updating over 0.2.98.0, whose"], [INSTALL, "went over 0.2.98.0 all the same"], [`${GOING_BACK}/${BACK}`, "TO THE OLDER GAME, 0.2.98.0, WITH"]])
      assert.ok(readFileSync(join(out, n), "utf8").includes(words), n);
    rmSync(out, { recursive: true });
    assert.throws(() => go({}, "--after", "the last one"), /is not a version/);
    // a page that does not say that the host is asked, in a game where the host is asked
    writeFileSync(join(dir, "friend.txt"), "type the address\n");
    assert.throws(() => go(), /does not say so/);
    writeFileSync(join(dir, "friend.txt"), "wait until the host lets you in\n");

    // a blank that is left keeps the first line that says DRAFT, and the answer is not "ready"
    assert.equal(go({ next: { run: { ...records.next.run, branch: "{LEFT}" } } }), 1);
    assert.match(readFileSync(join(out, CHANGES), "utf8"), /^DRAFT - NOT A RELEASE/);
    rmSync(out, { recursive: true });

    assert.equal(go(), 0);
    const inBack = (n) => `${GOING_BACK}/${n}`, there = readdirSync(out).flatMap((n) => (n === GOING_BACK ? readdirSync(join(out, n)).map(inBack) : [n])).sort();
    assert.deepEqual(there, [...TEXTS.map((n) => (n === BACK ? inBack(n) : n)), ...Object.keys(next), ...Object.keys(older).map(inBack), "2 - TWO CONSOLE TEST.txt", "5 - PLAY WITH A FRIEND.txt", "ASSETS.txt", "LICENCES.txt", "SHA256SUMS.txt"].sort());
    const listed = new Map(readFileSync(join(out, "SHA256SUMS.txt"), "utf8").trim().split("\n").map((l) => [l.slice(66), l.slice(0, 64)]));
    for (const n of there.filter((n) => n !== "SHA256SUMS.txt")) assert.equal(listed.get(n), hash(readFileSync(join(out, n))), n);
    for (const [n, data] of Object.entries(older)) assert.equal(readFileSync(join(out, inBack(n)), "utf8"), data);
    for (const n of there.filter((n) => TEXTS.some((t) => n.endsWith(t)))) {
      const text = readFileSync(join(out, n), "utf8");
      assert.doesNotMatch(text, /DRAFT|[{}]|^\[/m, n);
      assert.ok(text.includes(v), n);
    }
    // each answer stands where it belongs: the new package's in its texts, the older game's in the way back
    const text = (n) => readFileSync(join(out, n), "utf8"), size = (d) => `the game, ${d.length.toLocaleString("en-GB")} bytes`;
    assert.ok(text(INSTALL).includes(size(next[msix])) && text(INSTALL).includes("Certificate SHA-1: AB12.") && text(SCRIPT).includes(hash(next[msix])));
    assert.ok(text(inBack(BACK)).includes(size(older[oldMsix])));
    assert.match(text(CHANGES), /a free one chosen to sound like it plays/);
    assert.equal(text("LICENCES.txt"), "GODOT ENGINE\n\nPermission is hereby granted\n\n\nFONT: Cinzel\n\nfont\n");
    assert.throws(() => go(), /is there already/);
    rmSync(out, { recursive: true }); writeFileSync(join(dir, "LICENCES.txt"), "");
    assert.throws(() => go(), /is not the licences of the engine/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
