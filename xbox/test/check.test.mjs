import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { check, hashes, parse, signer } from "../tools/check.mjs";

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

// Public certificates only, made for this test like a build's: three years, no key kept
const CER = "MIIBfDCCASOgAwIBAgIUQJ/Sy/qjjZJqHaSU9fdYvloHmtIwCgYIKoZIzj0EAwIwFDESMBAGA1UEAwwJVmV5cm1hcmNoMB4XDTI2MTIyNTEzMzY0M1oXDTI5MTIyNDEzMzY0M1owFDESMBAGA1UEAwwJVmV5cm1hcmNoMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEX9ljMDaPbI9JDdfu9/60afETzPXrCHATfq7TNG/9VAvPvKkq3NtkWw+TWUDwATXut3Gy0sL9fByZKLyjUwTM7KNTMFEwHQYDVR0OBBYEFHbk5Hq190L3Z4IYO29CgNDewYLKMB8GA1UdIwQYMBaAFHbk5Hq190L3Z4IYO29CgNDewYLKMA8GA1UdEwEB/wQFMAMBAf8wCgYIKoZIzj0EAwIDRwAwRAIge9HwftHvHe9j05lpIHljoU1CL02H+hrUdn0C3pYZEYcCIBDuaD/D3xTMg2PTEXT+nzVUEa+TLhgYQXcEsOZW/c4+";
const OTHER = "MIIBdTCCARugAwIBAgIUeGDdxLyQH2oDlcpX5uP26ozq8AkwCgYIKoZIzj0EAwIwEDEOMAwGA1UEAwwFT3RoZXIwHhcNMjYxMjI1MTMzNjQzWhcNMjkxMjI0MTMzNjQzWjAQMQ4wDAYDVQQDDAVPdGhlcjBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABKQz//CL5j4VlpJgDfnArBaiQWHe7egjqix4vqNauUZ1CyF+T6SNrxfx6uCOMysFx2T74M6DSK4cdqjKK0fufi2jUzBRMB0GA1UdDgQWBBQdASX+krSWZKF0I18SxPfBeyWt1jAfBgNVHSMEGDAWgBQdASX+krSWZKF0I18SxPfBeyWt1jAPBgNVHRMBAf8EBTADAQH/MAoGCCqGSM49BAMCA0gAMEUCICHKVSg02yfa2qNcwOubhpKn5EtEi8kfUv13rnyvcd9qAiEAtSu5M9NIOxgLUDHcK+4cY/iXJx3sVR1uyKorspIqHeo=";
test("a package is refused outside its certificate's dates, and under another name", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "veyr-")), put = (b) => writeFileSync(join(dir, "p.cer"), Buffer.from(b, "base64"));
  t.after(() => rmSync(dir, { recursive: true }));
  assert.throws(() => signer(dir), /0 certificates/);
  put(CER);
  const c = new X509Certificate(Buffer.from(CER, "base64")), from = +new Date(c.validFrom), to = +new Date(c.validTo);
  assert.equal(signer(dir, new Date(from)).problem, null);
  assert.equal(signer(dir, new Date(from)).days, 1095);
  assert.equal(signer(dir, new Date(to)).problem, null);
  assert.match(signer(dir, new Date(to + 1000)).problem, /^expired 20\d\d-/);
  assert.match(signer(dir, new Date(to + 1000)).fix, /build a new version.*Do not/);
  assert.match(signer(dir, new Date(from - 1000)).fix, /^Correct this computer's clock/);
  put(OTHER);
  assert.match(signer(dir, new Date(from + 86400000)).problem, /made for CN=Other/);
});
