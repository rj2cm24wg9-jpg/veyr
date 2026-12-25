// The version of the next package, and the refusal to make one that an installed console would turn away.
//   node xbox/tools/version.mjs <run number> <run attempt>     writes the manifest and prints the version
// <major>.<minor> from Package.appxmanifest, then the workflow's run number, then how often that run was repeated:
// a repeated run makes different contents, and Windows refuses those under a version it already has (0x80073CFB).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const IDENTITY = /(<Identity\b[^>]*\bVersion=")(\d+)\.(\d+)\.(\d+)\.(\d+)(")/;

export const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};

/** @returns {{ version: string, manifest: string }} */
export function next(manifest, run, attempt, handedOut) {
  const m = IDENTITY.exec(manifest);
  if (!m) throw new Error("no version in the manifest's Identity");
  if (m[4] !== "0" || m[5] !== "0") throw new Error("the manifest sets major.minor only: leave the last two numbers 0");
  const parts = [m[2], m[3], run, attempt - 1].map(Number);
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 65535)) throw new Error(`not a package version: ${parts.join(".")}`);
  const version = parts.join(".");
  const last = handedOut.reduce((a, b) => (newer(b, a) ? b : a), "0.0.0.0");
  if (!newer(version, last)) throw new Error(`${version} is not above ${last}, which has been handed out: raise the minor number in Package.appxmanifest`);
  return { version, manifest: manifest.replace(IDENTITY, `$1${version}$6`) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = new URL("../Veyrmarch/Package.appxmanifest", import.meta.url);
  const released = JSON.parse(readFileSync(new URL("../released.json", import.meta.url), "utf8"));
  const { version, manifest } = next(readFileSync(at, "utf8"), Number(process.argv[2]), Number(process.argv[3]), released.map((r) => r.version));
  writeFileSync(at, manifest);
  console.log(version);
}
