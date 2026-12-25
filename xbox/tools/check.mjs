// Is this folder the whole, unaltered package?   node xbox/tools/check.mjs <unzipped folder>
// Compared with released.json for a version that was handed out (a list inside the folder could have been altered with it),
// otherwise with the folder's own SHA256SUMS.txt.
//   node xbox/tools/check.mjs <folder> --record <commit> <run id> <zip sha256>     prints the line to add to released.json
import { X509Certificate, createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { failed, noted } from "./say.mjs";

const SUMS = "SHA256SUMS.txt";
export const hashes = (dir) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, createHash("sha256").update(readFileSync(join(dir, f))).digest("hex")]));

export function parse(text) {
  const out = {};
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean)) {
    const m = /^([0-9a-f]{64}) {2}(\S.*)$/.exec(line);
    if (!m || out[m[2]]) throw new Error(`${SUMS} is damaged: ${line}`);
    out[m[2]] = m[1];
  }
  return out;
}

/** @returns {{ version: string, against: string, wrong: string[], files: Record<string, string> }} */
export function check(dir, released) {
  const files = hashes(dir);
  const main = Object.keys(files).map((f) => /^Veyrmarch_(\d+\.\d+\.\d+\.\d+)_x64\.msix$/.exec(f)).filter(Boolean);
  if (main.length !== 1) throw new Error(`${main.length} Veyrmarch packages in the folder, not one`);
  const version = main[0][1], known = released.find((r) => r.version === version);
  if (!known && !files[SUMS]) throw new Error(`${version} is not in released.json and has no ${SUMS}`);
  const want = known ? known.files : parse(readFileSync(join(dir, SUMS), "utf8"));
  const wrong = [];
  for (const f of Object.keys(want)) if (!files[f]) wrong.push(`missing: ${f}`); else if (files[f] !== want[f]) wrong.push(`altered: ${f}`);
  for (const f of Object.keys(files)) if (!want[f] && f !== SUMS) wrong.push(`not part of it: ${f}`);
  if (!want[main[0][0]]) wrong.push("the list does not name the package itself");
  return { version, against: known ? "released.json" : SUMS, wrong, files };
}

const DAY = 86400000;
/** The certificate beside the package. The signature has no timestamp, so a package can be installed only between these dates. */
export function signer(dir, now = new Date()) {
  const cer = readdirSync(dir).filter((f) => f.endsWith(".cer"));
  if (cer.length !== 1) throw new Error(`${cer.length} certificates in the folder, not one`);
  const c = new X509Certificate(readFileSync(join(dir, cer[0]))), from = new Date(c.validFrom), to = new Date(c.validTo);
  const days = Math.floor((to - now) / DAY), until = to.toISOString().replace(".000", "");
  let problem = null, fix = null;
  if (c.subject !== "CN=Veyrmarch") [problem, fix] = [`made for ${c.subject}, not CN=Veyrmarch`, "Do not install it: this is not one of our packages, or the publisher was changed and a console would keep it apart from the old app and its saves."];
  else if (now < from) [problem, fix] = [`not valid before ${from.toISOString().replace(".000", "")}, and this computer says ${now.toISOString()}`, "Correct this computer's clock and check again. On a console, 0x800B0101 means the same there."];
  else if (now > to) [problem, fix] = [`expired ${until}, and this computer says ${now.toISOString()}`, "Check the clock. If it is right, build a new version and hand that out: an app already installed keeps running and takes it as an update. Do not turn a console's clock back, uninstall, or sign the old package again. See Certificate in xbox/RELEASE.md."];
  return { until, days, problem, fix };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, record, commit, run, zip] = process.argv.slice(2);
  const { version, against, wrong, files } = check(dir, JSON.parse(readFileSync(new URL("../released.json", import.meta.url), "utf8")));
  if (wrong.length) {
    failed([{ check: "the package folder is whole", expected: `the files and SHA-256 in ${against} for ${version}`, actual: wrong.join("\n"),
      fix: "Do not install or hand out this folder. Download the run's package again; on a build machine, find the step that changed the file." }]);
    process.exit(1);
  }
  const cert = signer(dir);
  if (cert.problem) {
    failed([{ check: "the package can still be installed", expected: "a certificate for CN=Veyrmarch that is valid today", actual: cert.problem,
      fix: cert.fix }]);
    process.exit(1);
  }
  if (cert.days < 90) noted(`${version} can be installed for ${cert.days} more days (until ${cert.until}). Build a new version before then.`, process.env, console.error);
  if (record === "--record") {
    console.log(JSON.stringify({ version, date: new Date().toISOString().slice(0, 10), commit: commit.slice(0, 7), run: Number(run), zipSha256: zip.replace(/^sha256:/, ""), installableUntil: cert.until, console: "not yet run on one", files }, null, 2));
  } else console.log(`${version}: whole and unaltered, by ${against}; can be installed until ${cert.until}`);
}
