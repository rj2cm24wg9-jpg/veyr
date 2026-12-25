// The parts of the build that come with GitHub's Windows machine (Visual Studio, the Windows SDK), held to toolchain.json.
//   node xbox/tools/toolchain.mjs before              before building: Visual Studio, MSBuild, the SDK's files; sets KIT for later steps
//   node xbox/tools/toolchain.mjs after inside ship   after building: what the package says made it, and the packages shipped beside it
// "hold" is how many parts of a version must match: beyond them is Microsoft's servicing, which is noted and not refused.
// What was found is written to toolchain-seen.json, ready to take toolchain.json's place once someone has looked at the change.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { failed, noted } from "./say.mjs";

const HOW = "Look at what changed (the machine's list: github.com/actions/runner-images/releases). To accept it, put toolchain-seen.json from this run's xbox-start-proof download, or the text on its summary page, in place of xbox/toolchain.json, and commit.";
const parts = (v, n) => v.split(".").slice(0, n).map(Number).join(".");

/** Versions found against versions held. A tool that was not found is a problem, never a pass. */
export function versions(want, got) {
  const problems = [], notes = [];
  for (const [name, { seen, hold }] of Object.entries(want)) {
    const now = got[name];
    if (!now) problems.push({ check: `build tool: ${name}`, expected: seen, actual: "not found", fix: HOW });
    else if (parts(now, hold) !== parts(seen, hold)) problems.push({ check: `build tool: ${name}`, expected: `${parts(seen, hold)}${hold < seen.split(".").length ? ".x" : ""} (last built with ${seen})`, actual: now, fix: HOW });
    // MSBuild gives one part more when asked than in its log: more of the same version is no difference
    else if (now !== seen && !now.startsWith(`${seen}.`)) notes.push(`${name} is ${now}; the last release was built with ${seen}. Same line, so the build goes on.`);
  }
  return { problems, notes };
}

export function packages(want, got) {
  const problems = [];
  for (const f of new Set([...Object.keys(want), ...Object.keys(got)])) if (want[f] !== got[f]) problems.push({
    check: `shipped dependency: ${f}`, expected: want[f] ?? "not shipped", actual: got[f] ?? "missing",
    fix: `The console would get another file than with the last release. ${HOW} Then hand out all the Microsoft. files again, not only the .msix.` });
  return problems;
}

/** <build:Item Name="ilc.exe" Version="2.2.31116.00 built by: ..." /> in the manifest Visual Studio writes into the package. */
export const madeBy = (manifest) => Object.fromEntries([...manifest.matchAll(/<build:Item Name="([^"]+)" Version="([\d.]+)/g)].map((m) => [m[1], m[2]]));

const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const pick = (o, names) => Object.fromEntries(names.filter((n) => o[n]).map((n) => [n, o[n]]));

function run([when, inside, ship]) {
  const want = read(new URL("../toolchain.json", import.meta.url));
  const seen = existsSync("toolchain-seen.json") ? read("toolchain-seen.json") : structuredClone(want);
  let problems, notes, got;
  if (when === "before") {
    const old = process.env["ProgramFiles(x86)"];
    const say = (exe, args) => { try { return execFileSync(exe, args, { encoding: "utf8" }).trim(); } catch { return ""; } };
    const where = (p) => say(join(old, "Microsoft Visual Studio/Installer/vswhere.exe"), ["-latest", "-requires", "Microsoft.Component.MSBuild", "-property", p]);
    const vs = where("installationPath"), kits = join(old, "Windows Kits/10");
    got = { "Visual Studio": where("installationVersion"), MSBuild: (/^\d+(\.\d+)+/m.exec(say("msbuild", ["-version", "-nologo"])) ?? [""])[0] };
    ({ problems, notes } = versions(pick(want.before, Object.keys(want.before)), got));
    for (const [root, list] of [[vs, want.files.visualStudio], [kits, want.files.windowsKit]]) for (const f of list) {
      const p = join(root, f.replaceAll("{sdk}", want.sdk));
      if (!root || !existsSync(p)) {
        const have = existsSync(join(kits, "Platforms/UAP")) ? readdirSync(join(kits, "Platforms/UAP")).join(", ") : "none";
        problems.push({ check: `build file: ${f.replaceAll("{sdk}", want.sdk)}`, expected: p, actual: `not there. Windows SDKs on this machine: ${have}`,
          fix: root === kits ? "GitHub's machine no longer has this SDK. Move sdk in xbox/toolchain.json and TargetPlatformVersion in Veyrmarch.csproj to one it has, then test the package again on a console." : "Visual Studio's UWP parts are missing from this machine. Check the windows-2022 image's list, or name another image in xbox.yml." });
      }
    }
    if (process.env.ImageVersion && process.env.ImageVersion !== want.image) notes.push(`GitHub's machine is image ${process.env.ImageVersion}; the last release was built on ${want.image}.`);
    seen.image = process.env.ImageVersion ?? want.image;
    if (!problems.length && process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `KIT=${join(kits, "bin", want.sdk, "x64")}\n`);
  } else if (when === "after") {
    got = madeBy(readFileSync(join(inside, "AppxManifest.xml"), "utf8"));
    ({ problems, notes } = versions(want.after, got));
    const files = Object.fromEntries(readdirSync(ship).filter((f) => /^Microsoft\..*\.(appx|msix)$/.test(f)).sort().map((f) => [f, createHash("sha256").update(readFileSync(join(ship, f))).digest("hex")]));
    problems.push(...packages(want.dependencies, files));
    seen.dependencies = files;
  } else throw new Error("say before, or after <inside> <ship>");
  for (const [name, v] of Object.entries(want[when])) seen[when][name] = { seen: got[name] || v.seen, hold: v.hold };
  seen.from = `run ${process.env.GITHUB_RUN_ID ?? "(not on GitHub)"}`;
  const json = JSON.stringify(seen, null, 2) + "\n";
  writeFileSync("toolchain-seen.json", json);
  notes.forEach((n) => noted(n));
  failed(problems);
  if (problems.length && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `What this machine has, in the form of \`xbox/toolchain.json\`:\n\n\`\`\`json\n${json}\`\`\`\n`);
  if (problems.length) process.exit(1);
  console.log(`build tools ${when} building: as in toolchain.json`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) run(process.argv.slice(2));
