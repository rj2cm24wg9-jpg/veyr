import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { check, hashes, parse } from "../tools/check.mjs";

const PKG = "Veyrmarch_0.1.7.0_x64.msix";
const folder = (t, sums = true) => {
  const dir = mkdtempSync(join(tmpdir(), "veyr-"));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const f of [PKG, "Microsoft.UI.Xaml.2.8.appx", "INSTALL.txt"]) writeFileSync(join(dir, f), `contents of ${f}`);
  // as Windows writes it
  if (sums) writeFileSync(join(dir, "SHA256SUMS.txt"), Object.entries(hashes(dir)).map(([f, h]) => `${h}  ${f}\r\n`).join(""));
  return dir;
};

test("a whole copy passes", (t) => {
  const got = check(folder(t), []);
  assert.deepEqual([got.version, got.against, got.wrong], ["0.1.7.0", "SHA256SUMS.txt", []]);
});
test("a copy with a file missing, altered or added does not", (t) => {
  const dir = folder(t);
  rmSync(join(dir, "Microsoft.UI.Xaml.2.8.appx"));
  writeFileSync(join(dir, "INSTALL.txt"), "cut off");
  writeFileSync(join(dir, "extra.appx"), "?");
  assert.deepEqual(check(dir, []).wrong.sort(), ["altered: INSTALL.txt", "missing: Microsoft.UI.Xaml.2.8.appx", "not part of it: extra.appx"]);
});
test("a version handed out is held to the record, whatever the folder's own list says", (t) => {
  const dir = folder(t, false), released = [{ version: "0.1.7.0", files: hashes(dir) }];
  assert.deepEqual(check(dir, released).wrong, []);
  writeFileSync(join(dir, PKG), "another build under the same version");
  writeFileSync(join(dir, "SHA256SUMS.txt"), Object.entries(hashes(dir)).map(([f, h]) => `${h}  ${f}\n`).join(""));
  assert.deepEqual(check(dir, released).wrong, [`altered: ${PKG}`]);
});
test("nothing to compare with, two packages, or a damaged list is refused", (t) => {
  assert.throws(() => check(folder(t, false), []), /not in released\.json/);
  const two = folder(t);
  writeFileSync(join(two, "Veyrmarch_0.1.8.0_x64.msix"), "");
  assert.throws(() => check(two, []), /2 Veyrmarch packages/);
  assert.throws(() => parse("abc  INSTALL.txt"), /damaged/);
});
