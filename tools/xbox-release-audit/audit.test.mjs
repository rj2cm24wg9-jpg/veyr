import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { audit, parseRecord } from "./audit.mjs";

const bytes = { "App.msix": "app", "Microsoft.Dep.appx": "dependency", "App.cer": "certificate" };
const hash = (s) => createHash("sha256").update(s).digest("hex");
const recordText = `# Version info 0.1.9.0\n\n| File | Bytes | SHA-256 |\n| --- | --- | --- |\n${Object.entries(bytes).map(([n, b]) => `| ${n} | ${b.length} | ${hash(b)} |`).join("\n")}\n`;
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
    (f) => f.delete("App.msix"),
    (f) => f.set("App.msix", Buffer.from("longer than before")),
    (f) => f.set("App.msix", Buffer.from("APP")),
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
