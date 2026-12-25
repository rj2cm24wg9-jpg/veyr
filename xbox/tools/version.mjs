// The version of the next package, and the refusal to make one that an installed console would turn away.
//   node xbox/tools/version.mjs <run number> <run attempt>     writes the manifest and prints the version
// <major>.<minor> from Package.appxmanifest, then the workflow's run number, then how often that run was repeated:
// a repeated run makes different contents, and Windows refuses those under a version it already has (0x80073CFB).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { failed } from "./say.mjs";

const IDENTITY = /(<Identity\b[^>]*\bVersion=")(\d+)\.(\d+)\.(\d+)\.(\d+)(")/;

export const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};

const MAX = 65535;
const refuse = (why, fix) => Object.assign(new Error(why), { fix });
const MINOR = "Raise the minor number in xbox/Veyrmarch/Package.appxmanifest (0.1.0.0 to 0.2.0.0), add its line to xbox/counts.json, and push. Never lower or remove an entry in released.json.";

/** @returns {{ version: string, manifest: string }} */
export function next(manifest, run, attempt, handedOut) {
  const m = IDENTITY.exec(manifest);
  if (!m) throw refuse("no version in the manifest's Identity", "Restore the Identity line in Package.appxmanifest.");
  if (m[4] !== "0" || m[5] !== "0") throw refuse("the manifest sets major.minor only: leave the last two numbers 0", "Set them back to 0 in Package.appxmanifest.");
  const parts = [m[2], m[3], run, attempt - 1].map(Number);
  if (parts.some((n) => !Number.isInteger(n) || n < 0)) throw refuse(`not a package version: ${parts.join(".")}`, "The run number and attempt come from xbox.yml: see its version step.");
  // Windows keeps each part in 16 bits. A higher minor does not help a run number that is too high: the count itself has to start again
  if (parts[2] > MAX) throw refuse(`run number ${parts[2]} is used up: no part of a version goes above ${MAX}`,
    "Rename .github/workflows/xbox.yml, which starts GitHub's count at 1 again, and in the same commit raise the minor number in Package.appxmanifest and add its line to xbox/counts.json.");
  // one less for repeats: the update test needs a version above this one
  if (parts[3] >= MAX) throw refuse(`repeat ${parts[3]} leaves no version above it for the update test`, "Push, for a new run, instead of repeating this one.");
  if (parts[1] > MAX) throw refuse(`minor number ${parts[1]} is above ${MAX}`, "Raise the major number in Package.appxmanifest and set the minor to 0.");
  if (parts[0] > MAX) throw refuse(`major number ${parts[0]} is above ${MAX}`, "Correct it in Package.appxmanifest.");
  const version = parts.join(".");
  const last = handedOut.reduce((a, b) => (newer(b, a) ? b : a), "0.0.0.0");
  if (!newer(version, last)) throw refuse(`${version} is not above ${last}, which has been handed out: a console would refuse it (0x80073CFB or 0x80073D06)`, parts[1] >= MAX ? "Raise the major number in Package.appxmanifest and set the minor to 0." : MINOR);
  return { version, manifest: manifest.replace(IDENTITY, `$1${version}$6`) };
}

/** GitHub counts runs per workflow file, so another file starts at 1 and would reach numbers that unrecorded builds already have.
 *  counts.json says which file counts each major.minor. @returns {string | null} what is wrong and the way out */
export function counted(manifest, files, counts) {
  const m = IDENTITY.exec(manifest), series = m && `${m[2]}.${m[3]}`;
  if (files.length !== 1) return `${files.length} workflows make versions (${files.join(", ")}): two counts would give the same numbers. Keep one.`;
  if (!counts[series]) return `${series} has no line in xbox/counts.json. If no build ever had ${series}, add "${series}": "${files[0]}". Leave the older lines.`;
  if (counts[series] !== files[0]) return `${series} was counted by ${counts[series]}, and ${files[0]} starts again at 1: it would reuse numbers. Do not edit that line: raise the minor number in Package.appxmanifest and add a new line for it to xbox/counts.json.`;
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = new URL("../Veyrmarch/Package.appxmanifest", import.meta.url);
  const released = JSON.parse(readFileSync(new URL("../released.json", import.meta.url), "utf8"));
  try {
    const { version, manifest } = next(readFileSync(at, "utf8"), Number(process.argv[2]), Number(process.argv[3]), released.map((r) => r.version));
    writeFileSync(at, manifest);
    console.log(version);
  } catch (e) {
    // to the error stream: the workflow reads the version from the other
    failed([{ check: "package version", expected: `above ${released.at(-1)?.version ?? "0.0.0.0"}, from a manifest version ending .0.0`, actual: e.message,
      fix: e.fix ?? "See Version in xbox/RELEASE.md." }], process.env, console.error);
    process.exit(1);
  }
}
