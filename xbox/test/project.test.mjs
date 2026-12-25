// What the project file, the manifest and the code point at is there, and they agree. The dry run has a stand-in for the build, so
// without this a wrong name shows only on Windows, in a run that has used up a version number.   node --test xbox/test/*.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { test } from "node:test";
import { sources } from "../tools/version.mjs";

const root = new URL("../Veyrmarch/", import.meta.url);
const all = readdirSync(root, { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => !/^(bin|obj)(\/|$)/.test(f) && statSync(new URL(f, root)).isFile());
const now = () => ({
  names: [...all], held: JSON.parse(readFileSync(new URL("../toolchain.json", import.meta.url), "utf8")),
  text: Object.fromEntries(all.filter((f) => !f.endsWith(".png")).map((f) => [f, readFileSync(new URL(f, root), "utf8").replace(/^\uFEFF/, "")])),
  size: Object.fromEntries(all.filter((f) => f.endsWith(".png")).map((f) => { const b = readFileSync(new URL(f, root)); return [f, b.toString("latin1", 1, 4) === "PNG" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null]; })),
});
// the size each picture has at 100%
const PICTURES = { "Assets/StoreLogo.png": [50, 50], "Assets/Square150x150Logo.png": [150, 150], "Assets/Square44x44Logo.png": [44, 44], "Assets/Wide310x150Logo.png": [310, 150], "Assets/SplashScreen.png": [620, 300] };

/** Everything wrong, by name. */
function wrong({ names, text, size, held }) {
  const out = [], say = (ok, what) => { if (!ok) out.push(what); };
  const project = text["Veyrmarch.csproj"].replace(/<!--[^]*?-->/g, ""), manifest = text["Package.appxmanifest"].replace(/<!--[^]*?-->/g, "");
  const tag = (t) => new RegExp(`<${t}>([^<]*)</${t}>`).exec(project)?.[1];

  // the project and the folder hold the same files. Case counts: these tests run on Linux, and so does Git
  const listed = [...project.matchAll(/<(?:Compile|Content|Page|ApplicationDefinition|AppxManifest) Include="([^"]+)"/g)].map((m) => m[1].replaceAll("\\", "/"));
  const like = (p) => new RegExp(`^${p.replace(/[.+()[\]]/g, "\\$&").replaceAll("*", "[^/]*")}$`);
  for (const p of listed) say(names.some((n) => like(p).test(n)), `in the project, not in the folder: ${p}`);
  for (const n of names) if (n !== "Veyrmarch.csproj") say(listed.some((p) => like(p).test(n)), `in the folder, not in the project: ${n}`);
  for (const [, u] of project.matchAll(/<DependentUpon>([^<]+)</g)) say(names.includes(u), `DependentUpon: ${u}`);

  // pictures: Windows takes Name.png, or Name.scale-200.png at twice the size
  const pictures = [...manifest.matchAll(/(?:Logo|Image)="([^"]+\.png)"|<Logo>([^<]+)</g)].map((m) => (m[1] ?? m[2]).replaceAll("\\", "/"));
  for (const p of new Set([...pictures, ...Object.keys(PICTURES)])) {
    say(pictures.includes(p), `not named by the manifest: ${p}`);
    if (!PICTURES[p]) { say(false, `no size known for ${p}`); continue; }
    const found = names.map((n) => [n, /^(.*?)(?:\.scale-(\d+))?\.png$/.exec(n)]).filter(([, m]) => m && `${m[1]}.png` === p);
    say(found.length, `picture not there: ${p}`);
    for (const [n, m] of found) say(`${size[n]}` === `${PICTURES[p].map((v) => (v * (m[2] ?? 100)) / 100)}`, `picture ${n}: ${size[n] ?? "not a PNG"}`);
  }

  // one name for the app, in the project, the manifest and the code
  const entry = /EntryPoint="([^"]+)"/.exec(manifest)?.[1], [space, cls] = (entry ?? ".").split(".");
  say(entry === `${tag("RootNamespace")}.App`, `EntryPoint ${entry}`);
  say(text["App.xaml"].includes(`x:Class="${entry}"`), "App.xaml is another class than EntryPoint");
  say(new RegExp(`namespace ${space}\\b[^]*partial class ${cls}\\b`).test(text["App.xaml.cs"] ?? ""), "App.xaml.cs is another class than EntryPoint");
  say(/x:Class="Veyrmarch\.MainPage"/.test(text["MainPage.xaml"]) && /new MainPage\(\)/.test(text["App.xaml.cs"] ?? ""), "the page the app opens");
  // sign.ps1 looks for Veyrmarch*.msix, and the workflow for Veyrmarch.exe
  say(tag("AssemblyName") === "Veyrmarch" && manifest.includes('Executable="$targetnametoken$.exe"'), `AssemblyName ${tag("AssemblyName")}`);

  // the oldest system it installs on and the newest it was made for
  const family = /<TargetDeviceFamily Name="Windows\.Universal" MinVersion="([\d.]+)" MaxVersionTested="([\d.]+)"/.exec(manifest) ?? [];
  say(family[1] === tag("TargetPlatformMinVersion"), `MinVersion ${family[1]}, in the project ${tag("TargetPlatformMinVersion")}`);
  say(family[2] === tag("TargetPlatformVersion") && family[2] === held.sdk, `MaxVersionTested ${family[2]}, in the project ${tag("TargetPlatformVersion")}, held ${held.sdk}`);
  say(/<Resource Language="([^"]+)"/.exec(manifest)?.[1] === tag("DefaultLanguage"), "language");
  // sign.ps1 signs it, with a certificate made for each build
  say(tag("AppxPackageSigningEnabled") === "false" && tag("AppxBundle") === "Never", "the build must leave one unsigned package, not a bundle");

  // the scripts the shell opens, and the two words it fills in: a word left as it is would be the version on the TV
  const code = text["MainPage.xaml.cs"], folder = /GetFileAsync\(@"([^"\\]+)\\" \+ name\)/.exec(code)?.[1];
  const opened = [...code.matchAll(/\bScript\("([^"]+)"\)/g)].map((m) => `${folder}/${m[1]}`), scripts = names.filter((n) => n.endsWith(".js"));
  for (const n of new Set([...opened, ...scripts])) say(opened.includes(n) && scripts.includes(n), `script opened by the shell and in the folder: ${n}`);
  for (const n of scripts) for (const [w] of text[n].matchAll(/%[A-Z]+%/g)) say(code.includes(`Replace("${w}"`), `${n}: nothing fills in ${w}`);
  return out;
}

test("the project, the manifest and the code name what is there, and agree", () => assert.deepEqual(wrong(now()), []));

const swap = (file, a, b) => (p) => { assert.ok(p.text[file].includes(a), a); p.text[file] = p.text[file].replace(a, b); };
const lose = (n) => (p) => { p.names.splice(p.names.indexOf(n), 1); };
for (const [name, plant, says] of [
  ["a source file that is gone", lose("PadBridge.cs"), /not in the folder: PadBridge\.cs/],
  ["a source file the project does not list", (p) => p.names.push("Extra.cs"), /not in the project: Extra\.cs/],
  ["a name in other letters", (p) => { lose("PadBridge.cs")(p); p.names.push("Padbridge.cs"); }, /not in the folder: PadBridge\.cs/],
  ["a picture that is gone", lose("Assets/StoreLogo.png"), /picture not there: Assets\/StoreLogo/],
  ["a picture of another size", (p) => { p.size["Assets/SplashScreen.scale-200.png"] = [620, 300]; }, /SplashScreen\.scale-200\.png: 620,300/],
  ["a Git LFS pointer for a picture", (p) => { p.size["Assets/StoreLogo.png"] = null; }, /StoreLogo\.png: not a PNG/],
  ["another entry point", swap("Package.appxmanifest", 'EntryPoint="Veyrmarch.App"', 'EntryPoint="Shell.App"'), /EntryPoint Shell\.App/],
  ["another oldest system", swap("Package.appxmanifest", 'MinVersion="10.0.17763.0"', 'MinVersion="10.0.19041.0"'), /MinVersion 10\.0\.19041/],
  ["another SDK in the manifest", swap("Package.appxmanifest", 'MaxVersionTested="10.0.22621.0"', 'MaxVersionTested="10.0.26100.0"'), /MaxVersionTested 10\.0\.26100/],
  ["another name for the program", swap("Veyrmarch.csproj", "<AssemblyName>Veyrmarch<", "<AssemblyName>Shell<"), /AssemblyName Shell/],
  ["a bundle", swap("Veyrmarch.csproj", "<AppxBundle>Never<", "<AppxBundle>Always<"), /not a bundle/],
  ["another folder for the scripts", swap("MainPage.xaml.cs", 'GetFileAsync(@"Bridge\\"', 'GetFileAsync(@"Scripts\\"'), /Scripts\/bridge\.js/],
  ["a version nobody fills in", swap("Bridge/diag.js", '"%SHELL%"', '"%VERSION%"'), /nothing fills in %VERSION%/],
]) test(`refused: ${name}`, () => { const p = now(); plant(p); assert.match(wrong(p).join("\n"), says); });

// where a version comes from: the manifest, counts.json and released.json
const texts = () => ["Veyrmarch/Package.appxmanifest", "counts.json", "released.json"].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
test("the manifest, the counts and the record of versions agree", () => assert.deepEqual(sources(...texts()), []));

const inManifest = (v) => (t) => { t[0] = t[0].replace(/(<Identity\b[^>]*?) Version="[^"]*"/, `$1${v}`); };
const inJson = (n, change) => (t) => { const o = JSON.parse(t[n]); t[n] = JSON.stringify(change(o) ?? o); };
const inCounts = (change) => inJson(1, change), inRecord = (change) => inJson(2, change);
const another = (v) => (o) => { const r = structuredClone(o[0]); r.version = v; r.files = Object.fromEntries(Object.entries(r.files).map(([k, h]) => [k.replace(o[0].version, v), h])); o.push(r); };
const first = (v) => inRecord((o) => { o[0].version = v; });
const rename = (a, b) => (t) => { assert.ok(t[0].includes(a), a); t[0] = t[0].replace(a, b); };
for (const [name, plant, says] of [
  ["another app name in the manifest", rename('Name="Veyrmarch.Shell"', 'Name="Veyrmarch.Game"'), /name is Veyrmarch\.Game, not Veyrmarch\.Shell/],
  ["an empty app name in the manifest", rename('Name="Veyrmarch.Shell"', 'Name=""'), /name is missing/],
  ["another publisher in the manifest", rename('Publisher="CN=Veyrmarch"', 'Publisher="CN=Charlie"'), /publisher is CN=Charlie, not CN=Veyrmarch/],
  ["no publisher in the manifest", rename(' Publisher="CN=Veyrmarch"', ""), /publisher is missing/],
  ["another processor in the manifest", rename('Version="0.1.0.0"', 'Version="0.1.0.0" ProcessorArchitecture="arm64"'), /made for arm64, not x64/],
  ["no version in the manifest", inManifest(""), /Identity has no version/],
  ["an empty version in the manifest", inManifest(' Version=""'), /Identity has no version/],
  ["a manifest lowered below what was handed out", inManifest(' Version="0.0.0.0"'), /0\.1\.6\.0, above the manifest's 0\.0/],
  ["a manifest below a line in the counts", inCounts((o) => { o["0.2"] = "xbox.yml"; }), /counts\.json has 0\.2, above the manifest's 0\.1/],
  ["a manifest the counts do not know", inManifest(' Version="0.2.0.0"'), /no line for the manifest's 0\.2/],
  ["no counts", inCounts(() => ({})), /0\.1\.6\.0, and counts\.json has no line for 0\.1/],
  ["counts of another kind", (t) => { t[1] = '["xbox.yml"]'; }, /counts\.json holds another kind/],
  ["counts that are cut off", (t) => { t[1] = '{ "0.1": '; }, /counts\.json cannot be read/],
  ["an empty name in the counts", inCounts((o) => { o[""] = "xbox.yml"; }), /"" is not a major\.minor/],
  ["a whole version in the counts", inCounts((o) => { o["0.1.0"] = "xbox.yml"; }), /"0\.1\.0" is not a major\.minor/],
  ["an empty workflow in the counts", inCounts((o) => { o["0.1"] = ""; }), /0\.1 is counted by "", not a workflow/],
  ["a missing workflow in the counts", inCounts((o) => { o["0.1"] = null; }), /0\.1 is counted by null/],
  ["one line twice in the counts", (t) => { t[1] = '{ "0.1": "console.yml", "0.1": "xbox.yml" }'; }, /counts\.json has the same name twice/],
  ["an empty record", (t) => { t[2] = "[]"; }, /released\.json is empty/],
  ["an empty version in the record", first(""), /entry 1: version "" is not one/],
  ["a missing version in the record", first(undefined), /entry 1: version is missing/],
  ["a version of null in the record", first(null), /entry 1: version null is not one/],
  ["a version of three numbers in the record", first("0.1.6"), /version "0\.1\.6" is not one/],
  ["a zero in front of a number in the record", first("0.1.06.0"), /version "0\.1\.06\.0" is not one/],
  ["a number Windows does not take in the record", first("0.1.70000.0"), /version "0\.1\.70000\.0" is not one/],
  ["a version twice in one entry", (t) => { t[2] = t[2].replace(/"version": "0\.1\.6\.0",/, '$& "version": "0.1.5.0",'); }, /released\.json has the same name twice/],
  ["one version handed out twice", inRecord((o) => { o.push(o[0]); }), /has 0\.1\.6\.0 twice/],
  ["a version handed out that the counts do not know", inRecord(another("0.3.1.0")), /has 0\.3\.1\.0, and counts\.json has no line for 0\.3/],
  ["a certificate of another version", inRecord((o) => { const f = o[0].files; f["Veyrmarch_0.1.5.0_x64.cer"] = f["Veyrmarch_0.1.6.0_x64.cer"]; delete f["Veyrmarch_0.1.6.0_x64.cer"]; }), /its \.cer is Veyrmarch_0\.1\.5\.0/],
  ["a package that is not named", inRecord((o) => { delete o[0].files["Veyrmarch_0.1.6.0_x64.msix"]; }), /its \.msix is missing/],
]) test(`refused: ${name}`, () => { const t = texts(); plant(t); assert.match(sources(...t).join("\n"), says); });
test("the next version of the project is taken as it is meant to be: its line in the counts, then its entry in the record", () => {
  const t = texts();
  inRecord(another("0.1.8.0"))(t); assert.deepEqual(sources(...t), []);
  inManifest(' Version="0.2.0.0"')(t); inCounts((o) => { o["0.2"] = "xbox.yml"; })(t); assert.deepEqual(sources(...t), []);
});

test("every file and link the guides name is there", () => {
  const xbox = new URL("../", import.meta.url), there = readdirSync(xbox, { recursive: true }).map((f) => f.replaceAll("\\", "/"));
  for (const g of there.filter((f) => /^[^/]+\.md$/.test(f))) {
    const t = readFileSync(new URL(g, xbox), "utf8");
    for (const [, l] of t.matchAll(/\]\((?!https?:)([^)#]+)[^)]*\)/g)) assert.ok(there.includes(l), `${g}: link to ${l}`);
    for (const [, f] of t.matchAll(/`(?:xbox\/)?((?:tools|test|Veyrmarch|Bridge)\/[\w./-]+\.\w+)[^`]*`/g)) assert.ok(there.includes(f) || there.includes(`Veyrmarch/${f}`), `${g}: ${f}`);
  }
});
