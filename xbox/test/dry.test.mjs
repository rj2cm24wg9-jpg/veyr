// Runs the package job of xbox.yml from its own text, with stand-ins for Windows (dry/), once as it should go and once for each
// way it can break. It proves the order, the messages and what is left behind. It cannot prove Windows itself: see FIRST-RUN.md.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), repo = join(here, "../..");
const PWSH = process.env.PWSH || "pwsh";
const able = spawnSync(PWSH, ["-NoProfile", "-Command", "1"]).status === 0;
// on GitHub it must run: a missing PowerShell there is a failure, not a reason to skip
const skip = !able && !process.env.CI && "no PowerShell here (set PWSH to one)";

const yml = readFileSync(join(repo, ".github/workflows/xbox.yml"), "utf8").replace(/\r/g, "");
const steps = yml.slice(yml.indexOf("\n  package:")).split(/\n(?=      - )/).slice(1).map((s) => {
  const one = (k) => new RegExp(`^(?:      - |        )${k}: (.*)$`, "m").exec(s)?.[1];
  const block = /^        run: \|\n((?:          .*\n?|\s*\n)+)/m.exec(s)?.[1].replace(/^ {10}/gm, "");
  return { name: one("name"), id: one("id"), when: one("if"), run: block ?? one("run"), upload: /upload-artifact/.test(s) && { name: /^          name: (.*)$/m.exec(s)[1], path: /^          path: (\S+)$/m.exec(s)?.[1] } };
});
// Windows paths, and the certificate drive as a folder
const linux = (t) => t.replaceAll("Dependencies\\\\x64", "Dependencies/x64").replaceAll("\\.eyJ", "\u0001").replace(/\\(?=[\w*$({\[])/g, "/").replaceAll("\u0001", "\\.eyJ").replaceAll("Cert:/", "cert/");

// one PowerShell per run; ask() runs step.ps1 and answers with its exit code and what it said
function shell(dir, env) {
  const p = spawn(PWSH, ["-NoProfile", "-File", join(here, "dry/steps.ps1")], { cwd: dir, env });
  let said = "", wake = () => {}, gone = false;
  for (const o of [p.stdout, p.stderr]) o.on("data", (d) => { said += d; wake(); });
  p.on("close", () => { gone = true; wake(); });
  const stop = setTimeout(() => p.kill(), 90000);
  return {
    async ask(line) {
      said = "";
      p.stdin.write(line + "\n");
      while (!/\u0001\d+/.test(said)) { if (gone) return { code: 1, out: `${said}\nPowerShell ended` }; await new Promise((r) => { wake = r; }); }
      return { code: Number(/\u0001(\d+)/.exec(said)[1]), out: said.replace(/\u0001\d+/, "") };
    },
    end() { clearTimeout(stop); p.stdin.end(); },
  };
}

async function run(fault, make = "package") {
  const dir = mkdtempSync(join(tmpdir(), "veyr-dry-"));
  const put = (p, from) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); from ? (copyFileSync(join(here, "dry/tools", from), join(dir, p)), chmodSync(join(dir, p), 0o755)) : writeFileSync(join(dir, p), ""); };
  cpSync(join(repo, "xbox"), join(dir, "xbox"), { recursive: true, filter: (f) => !/[\\/](obj|bin|out|docs|test)$/.test(f) });
  const held = JSON.parse(readFileSync(join(dir, "xbox/toolchain.json"), "utf8")), sdk = held.sdk;
  for (const f of held.files.windowsKit) put(`pf/Windows Kits/10/${f.replaceAll("{sdk}", sdk)}`);
  for (const f of held.files.visualStudio) put(`pf/vs/${f}`);
  put("pf/Microsoft Visual Studio/Installer/vswhere.exe", "vswhere");
  put("bin/msbuild", "msbuild");
  for (const t of ["signtool", "makeappx"]) put(`pf/Windows Kits/10/bin/${sdk}/x64/${t}.exe`, t);
  // the rehearsal takes this one for the game's program: enough of a header to say x64
  const program = Buffer.alloc(70); program.write("MZ"); program.writeUInt32LE(64, 60); program.write("PE", 64); program.writeUInt16LE(0x8664, 68);
  writeFileSync(join(dir, `pf/Windows Kits/10/bin/${sdk}/x64/makepri.exe`), program);
  if (fault === "signtool") rmSync(join(dir, `pf/Windows Kits/10/bin/${sdk}/x64/signtool.exe`));
  writeFileSync(join(dir, "xbox/run.json"), JSON.stringify({ make }));
  for (const f of readdirSync(join(dir, "xbox/tools")).filter((f) => f.endsWith(".ps1"))) writeFileSync(join(dir, "xbox/tools", f), linux(readFileSync(join(dir, "xbox/tools", f), "utf8")));
  // what the signing steps are given, made wrong
  const manifest = join(dir, "xbox/Veyrmarch/Package.appxmanifest");
  const swap = { "manifest name": ['Name="Veyrmarch.Shell"', 'Name="Veyrmarch.Game"'], "manifest publisher": ['Publisher="CN=Veyrmarch"', 'Publisher="CN=Charlie"'], "manifest for arm": ['Version="0.1.0.0"', 'Version="0.1.0.0" ProcessorArchitecture="arm64"'] }[fault];
  if (swap) writeFileSync(manifest, readFileSync(manifest, "utf8").replace(...swap));
  for (const s of ["CurrentUser/My", "LocalMachine/Root", "LocalMachine/TrustedPeople"]) mkdirSync(join(dir, "cert", s), { recursive: true });
  const env = { ...process.env, FAULT: fault, GITHUB_ACTIONS: "true", GITHUB_ENV: join(dir, "env"), GITHUB_STEP_SUMMARY: join(dir, "summary"), ImageVersion: held.image, "ProgramFiles(x86)": join(dir, "pf"), PATH: join(dir, "bin") + delimiter + process.env.PATH };
  writeFileSync(env.GITHUB_ENV, ""); writeFileSync(env.GITHUB_STEP_SUMMARY, "");
  // What signing is given, made wrong: "early", so that the rehearsal has to see it, or after the rehearsal, so that sign.ps1 has to.
  const install = join(dir, "xbox/INSTALL.md");
  const spoil = (fault) => {
    const icon = join(dir, "xbox/Veyrmarch/Assets/Square150x150Logo.scale-200.png");
    if (fault === "icon gone" || fault === "icon renamed") { if (fault === "icon renamed") copyFileSync(icon, icon.replace("Square150x150", "Square150")); rmSync(icon); }
    if (fault === "icon empty") writeFileSync(icon, "");
    if (fault === "icon pointer") writeFileSync(icon, "version https://git-lfs.github.com/spec/v1\n");
    if (fault === "guide gone") rmSync(install);
    if (fault === "guide empty") writeFileSync(install, "\n");
    // the version the later steps read: lost, cut short, or from another build
    const other = { "version lost": "", "version short": "0.1.7", "version stale": "0.1.6.0", "version of another build": "0.1.8.0" }[fault];
    if (other !== undefined) writeFileSync(env.GITHUB_ENV, readFileSync(env.GITHUB_ENV, "utf8").replace(/^VERSION=.*/m, `VERSION=${other}`));
    // the manifest and VERSION agree, on a version that consoles already have or are past
    const back = { "version backwards": "0.1.5.0", "version shipped": "0.1.6.0" }[fault];
    if (back) for (const f of [env.GITHUB_ENV, manifest]) writeFileSync(f, readFileSync(f, "utf8").replaceAll("0.1.7.0", back));
  };
  // a check before signing that no longer sees: the rehearsal has to notice, on Windows as here
  const blind = { "blind to the version": ["$has -cne $want", "$false"], "blind to the program": ["$program -ne 'machine 0x8664'", "$false"], "blind to pictures": ["$p.Is -ne 'fine'", "$false"], "sees nothing": ["$zip.GetEntry('Veyrmarch.exe')", "$zip.GetEntry('veyrmarch')"] }[fault];
  if (blind) { const f = join(dir, "xbox/tools/package.ps1"), t = readFileSync(f, "utf8"); assert.ok(t.includes(blind[0]), blind[0]); writeFileSync(f, t.replace(blind[0], () => blind[1])); }
  // the stand-in packages have fingerprints of their own: build once to learn them
  if (make === "package") {
    spawnSync(join(dir, "bin/msbuild"), ["x"], { cwd: dir, env: { ...env, FAULT: "" } });
    for (const f of Object.keys(held.dependencies)) held.dependencies[f] = createHash("sha256").update(readFileSync(join(dir, "out/p/Dependencies/x64", f))).digest("hex");
    writeFileSync(join(dir, "xbox/toolchain.json"), JSON.stringify(held));
    rmSync(join(dir, "out"), { recursive: true });
  }
  const values = { "github.run_number": { collides: 6, "count backwards": 5, "used up": 65536 }[fault] ?? 7, "github.run_attempt": 1, "github.sha": "abcdef1234567", "github.run_id": 9, "steps.offered.outputs.artifact-digest": "a".repeat(64) };
  const ps = shell(dir, env), got = { ran: [], uploads: {}, stopped: null, log: "", ids: {} };
  for (const s of steps) {
    for (const l of readFileSync(env.GITHUB_ENV, "utf8").split(/\r?\n/).filter(Boolean)) env[l.slice(0, l.indexOf("="))] = l.slice(l.indexOf("=") + 1);
    const bad = got.stopped !== null, cond = (s.when ?? "success()").replace(/^\$\{\{|\}\}$/g, "");
    const says = new Function("failure", "success", "always", "cancelled", "env", "github", `return ${cond}`)(() => bad, () => !bad, () => true, () => false, env, { event_name: "push" });
    if (!says || (bad && !/(failure|success|always|cancelled)\(\)/.test(cond))) continue;
    if (s.upload?.path && existsSync(join(dir, s.upload.path))) got.uploads[s.upload.name.replace(/\$\{\{ env\.VERSION \}\}/, env.VERSION)] = readdirSync(join(dir, s.upload.path)).sort();
    if (!s.run) continue;
    writeFileSync(join(dir, "step.ps1"), `$ErrorActionPreference = 'Stop'\n${linux(s.run.replace(/\$\{\{ (.*?) \}\}/g, (_, k) => values[k]))}\nif ($LASTEXITCODE) { exit $LASTEXITCODE }\n`);
    const r = await ps.ask(JSON.stringify(got.ids));
    got.log += `\n== ${s.name}\n${r.out}`;
    if (s.id === (fault.startsWith("early ") ? "version" : "windows")) spoil(fault.replace("early ", ""));
    if (s.id) got.ids[s.id] = { outcome: r.code ? "failure" : "success" };
    if (r.code && !bad) got.stopped = s.id ?? s.name;
    if (!r.code) got.ran.push(s.id ?? s.name); else if (bad) got.log += "\nTHE CLEANING UP FAILED TOO";
  }
  ps.end();
  got.summary = readFileSync(env.GITHUB_STEP_SUMMARY, "utf8");
  got.left = readdirSync(join(dir, "cert"), { recursive: true }).filter((f) => /[0-9A-F]{40}$/.test(f)).concat(["app.json", "rehearsal"].filter((f) => existsSync(join(dir, f))));
  got.halfway = existsSync(join(dir, "making")) && existsSync(join(dir, "ship"));
  rmSync(dir, { recursive: true, force: true });
  return got;
}

const NOTHING = {}, FAILED = "failed-do-not-install-0.1.7.0", GOOD = "Veyrmarch-Xbox-0.1.7.0";
// what breaks: [the step that must stop it, what the message must say, whether a signed package existed by then]
const BREAKS = {
  collides: ["version", /0\.1\.6\.0 is not above 0\.1\.6\.0[^]*Raise the minor number/],
  "used up": ["version", /run number 65536 is used up[^]*Rename \.github\/workflows\/xbox\.yml/],
  expired: ["rehearse", /the certificate's dates[^]*valid now/],
  signtool: ["tools", /build file: bin\/10\.0\.22621\.0\/x64\/signtool\.exe[^]*not there/],
  vs: ["tools", /build tool: Visual Studio[^]*17\.14\.x[^]*18\.1\.2\.3/],
  nuget: ["restore", /NuGet package not listed: evil/],
  certificate: ["rehearse", /a certificate to sign with[^]*0x80070005/],
  "sign=first": ["rehearse", /FAILED CHECK: signing[^]*internal error/],
  admin: ["rehearse", /trusting the certificate[^]*Access is denied/],
  "verify=second": ["rehearse", /the signature holds[^]*did not end|the signature holds[^]*internal error/],
  appx: ["windows", /the app package commands[^]*0x80131539/],
  service: ["windows", /the Windows install service[^]*disabled/],
  policy: ["windows", /apps from outside the Store/],
  installed: ["windows", /no Veyrmarch here yet[^]*0\.1\.6\.0/],
  site: ["windows", /the live game answers[^]*503/],
  "manifest name": ["version", /name is Veyrmarch\.Game, not Veyrmarch\.Shell/],
  "manifest publisher": ["version", /publisher is CN=Charlie, not CN=Veyrmarch/],
  "certificate subject": ["rehearse", /FAILED CHECK: signing[^]*0x8007000B/],
  "manifest for arm": ["version", /made for arm64, not x64/],
  "count backwards": ["version", /0\.1\.5\.0 is not above 0\.1\.6\.0/],
  "version backwards": ["sign", /a version above the shipped ones[^]*above 0\.1\.6\.0[^]*found: +0\.1\.5\.0/],
  "version shipped": ["sign", /a version above the shipped ones[^]*above 0\.1\.6\.0[^]*found: +0\.1\.6\.0/],
  "icon gone": ["sign", /picture in the package: Assets\/Square150x150Logo\.png[^]*missing/],
  "icon renamed": ["sign", /picture in the package: Assets\/Square150x150Logo\.png[^]*missing/],
  "icon empty": ["sign", /picture in the package: Assets\/Square150x150Logo\.png[^]*empty/],
  "icon pointer": ["sign", /picture in the package: Assets\/Square150x150Logo\.png[^]*not PNG data/],
  "program for arm": ["sign", /the built program[^]*x64[^]*found: +machine 0xAA64/],
  "program broken": ["sign", /the built program[^]*found: +not a Windows program/],
  "program gone": ["sign", /the built program[^]*found: +missing/],
  "early version lost": ["rehearse", /the version to sign[^]*found: +''/],
  "early version backwards": ["rehearse", /a version above the shipped ones[^]*found: +0\.1\.5\.0/],
  "early guide empty": ["rehearse", /the install guide[^]*empty/],
  "early icon gone": ["rehearse", /checks before signing, a right package[^]*Assets\/Square150x150Logo\.png: missing/],
  "early icon pointer": ["rehearse", /checks before signing, a right package[^]*Assets\/Square150x150Logo\.png: not PNG data/],
  "blind to the version": ["rehearse", /checks before signing, another version[^]*found: +nothing wrong/],
  "blind to the program": ["rehearse", /checks before signing, a wrong program[^]*found: +nothing wrong/],
  "blind to pictures": ["rehearse", /checks before signing, a wrong picture[^]*found: +nothing wrong/],
  "sees nothing": ["rehearse", /checks before signing, a right package[^]*the built program: missing/],
  "version lost": ["sign", /the version to sign[^]*found: +''/],
  "version short": ["sign", /the version to sign[^]*found: +'0\.1\.7'/],
  "version stale": ["sign", /a version above the shipped ones[^]*found: +0\.1\.6\.0/],
  "version of another build": ["sign", /the built package's identity[^]*expected: .*0\.1\.8\.0[^]*found: .*0\.1\.7\.0/],
  "guide gone": ["sign", /the install guide[^]*missing/],
  "guide empty": ["sign", /the install guide[^]*empty/],
  "built nothing": ["sign", /a package was built/],
  "built twice": ["sign", /one package was built[^]*Veyrmarch_0\.1\.6\.0_x64\.msix/],
  "built name": ["sign", /the built package's identity[^]*found: +Veyrmarch\.Game/],
  "built publisher": ["sign", /the built package's identity[^]*found: .*CN=Charlie/],
  "built version": ["sign", /the built package's identity[^]*found: .*0\.1\.6\.0/],
  "built for arm": ["sign", /the built package's identity[^]*found: .*arm64/],
  "built broken": ["sign", /the built package's identity[^]*cannot be read/],
  "built without dependencies": ["inside", /dependency: Dep0/, true],
  compile: ["build", /error CS1002/],
  "sign=Veyrmarch_": ["sign", /FAILED CHECK: signing[^]*internal error/],
  "verify=Veyrmarch_": ["sign", /the signature holds/],
  sdk: ["inside", /build tool: MakePri\.exe[^]*10\.0\.26100\.1/, true],
  dependency: ["inside", /shipped dependency/, true],
  install: ["start", /install Veyrmarch_0\.1\.7\.0_x64\.msix[^]*0x80073CF9[^]*nothing is installed/, true],
  closes: ["start", /the app stays open/, true],
  undrawn: ["start", /the game is drawn by this version/, true],
  "sign=update": ["update", /FAILED CHECK: signing/, true],
  update: ["update", /install update\.msix[^]*0x80073CF9[^]*installed now: 0\.1\.7\.0; its test file: there/, true],
  loses: ["update", /files kept by the update/, true],
  altered: ["whole", /the package folder is whole[^]*altered: INSTALL\.txt/, true],
};

test("dry run of the package job", { skip, concurrency: Math.max(2, cpus().length) }, async (t) => {
  // DRY=text runs only the cases with that text in their name, while working on one. GitHub always runs all of them.
  const only = process.env.CI ? "" : process.env.DRY ?? "", all = [];
  const add = (name, f) => { if (name.includes(only)) all.push(t.test(name, f)); };
  add("as it should go: one finished package is offered, and nothing stays on the machine", async () => {
    const r = await run("");
    assert.equal(r.stopped, null, r.log);
    assert.deepEqual(Object.keys(r.uploads), [GOOD]);
    assert.equal(r.uploads[GOOD].length, 9);
    assert.ok(r.uploads[GOOD].includes("SHA256SUMS.txt"));
    assert.match(r.summary, /"version": "0\.1\.7\.0"[^]*"installableUntil": "20\d\d-/);
    assert.deepEqual(r.left, []);
  });
  add("preflight only: every rehearsal runs, nothing is built, and the summary says so", async () => {
    const r = await run("", "preflight");
    assert.equal(r.stopped, null, r.log);
    assert.deepEqual(r.ran.slice(0, 7), ["what", "version", "tools", "restore", "rehearse", "windows", "preflight passed"]);
    for (const s of ["build", "sign", "start", "update"]) assert.ok(!r.ran.includes(s), s);
    assert.deepEqual(r.uploads, NOTHING);
    assert.match(r.summary, /Preflight passed\. No package was made/);
    assert.deepEqual(r.left, []);
  });
  add("no WebView2 found: noted, not refused", async () => {
    const r = await run("webview", "preflight");
    assert.equal(r.stopped, null, r.log);
    assert.match(r.summary, /Note: No WebView2 runtime/);
  });
  add("a word run.json does not know stops the run", async () => {
    const r = await run("", "Package");
    assert.equal(r.stopped, "what", r.log);
    assert.match(r.summary, /make in xbox\/run\.json[^]*'Package'/);
  });
  for (const [fault, [step, says, signed]] of Object.entries(BREAKS)) add(`${fault}: stops at ${step}`, async () => {
    const r = await run(fault);
    assert.equal(r.stopped, step, r.log);
    assert.match(r.log, says);
    assert.ok(r.summary.includes(`Stopped at: ${step}`), r.summary);
    if (fault !== "compile") assert.match(r.summary, /### Failed: /);
    assert.deepEqual(Object.keys(r.uploads), signed ? [FAILED] : []);
    if (signed) assert.ok(r.uploads[FAILED].some((f) => f.endsWith(".msix.failed")) && !r.uploads[FAILED].some((f) => /^Veyrmarch.*\.msix$/.test(f)));
    assert.deepEqual(r.left, [], r.log);
    assert.ok(!r.halfway && !r.log.includes("FAILED TOO"), r.log);
  });
  assert.ok(all.length, `no case is called ${only}`);
  await Promise.all(all);
});
