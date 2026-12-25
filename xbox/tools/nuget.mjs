// Are the NuGet packages about to be compiled in the ones that were looked at?   node xbox/tools/nuget.mjs
// Run between restore and build: restoring runs none of a package's code, building does. Compares what NuGet restored
// (obj/project.assets.json) with nuget.json, by NuGet's own SHA-512 of each package's contents.
//   node xbox/tools/nuget.mjs --update     after changing a version in Veyrmarch.csproj: resolves the list again (.NET SDK 8+, any system)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { failed } from "./say.mjs";

const at = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(at(p), "utf8").replace(/^\uFEFF/, "");

/** The packages the project asks for by name, exact versions only. */
export function asked(csproj) {
  const out = [...csproj.matchAll(/<PackageReference Include="([^"]+)">\s*<Version>([^<]+)<\/Version>/g)].map((m) => [m[1], m[2]]);
  if (!out.length || out.length !== csproj.match(/<PackageReference\b/g).length) throw new Error("a PackageReference is not written as Include and Version");
  for (const [n, v] of out) if (!/^\d+(\.\d+)+(-[\w.-]+)?$/.test(v)) throw new Error(`${n}: ${v} is not one exact version`);
  return out;
}

/** "name/version" in small letters, as NuGet compares them, to the hash of the package's contents. */
export const restored = (assets) => Object.fromEntries(Object.entries(assets.libraries ?? {}).filter(([, v]) => v.type === "package").map(([k, v]) => [k.toLowerCase(), v.sha512]));

export function compare(got, want, direct) {
  const wrong = [], look = (k) => `Look at nuget.org/packages/${k}.`;
  for (const [k, h] of Object.entries(got)) {
    if (!want[k]) wrong.push({ check: `NuGet package not listed: ${k}`, expected: "only packages in xbox/nuget.json", actual: `${k} ${h}`,
      fix: `${look(k)} If a version in Veyrmarch.csproj was changed, run node xbox/tools/nuget.mjs --update. If not and it belongs, add "${k}": "${h}" to xbox/nuget.json.` });
    else if (want[k] !== h) wrong.push({ check: `NuGet package altered: ${k}`, expected: want[k], actual: h, fix: `Do not refresh the list. A published package never changes, so find out where this one came from first. ${look(k)}` });
  }
  for (const [n, v] of direct) if (!got[`${n}/${v}`.toLowerCase()]) wrong.push({ check: `NuGet package not restored: ${n}`, expected: v,
    actual: Object.keys(got).filter((k) => k.startsWith(`${n.toLowerCase()}/`)).join(", ") || "no version of it", fix: "Read the restore's own log above this; then check the version in Veyrmarch.csproj." });
  return wrong;
}

/** Resolves the same graph the console build does, in a folder and package store of its own. */
function resolve(csproj) {
  const dir = mkdtempSync(join(tmpdir(), "veyr-nuget-"));
  const one = (tag) => { const m = new RegExp(`<${tag}>([^<]+)</${tag}>`).exec(csproj); if (!m) throw new Error(`no ${tag}`); return m[1]; };
  const min = one("TargetPlatformMinVersion");
  try {
    writeFileSync(join(dir, "nuget.config"), '<configuration><packageSources><clear /><add key="nuget.org" value="https://api.nuget.org/v3/index.json" /></packageSources></configuration>');
    writeFileSync(join(dir, "graph.csproj"), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
<TargetFramework>uap${min.split(".").slice(0, 3).join(".")}</TargetFramework><TargetPlatformIdentifier>UAP</TargetPlatformIdentifier>
<TargetPlatformVersion>${one("TargetPlatformVersion")}</TargetPlatformVersion><TargetPlatformMinVersion>${min}</TargetPlatformMinVersion>
<RuntimeIdentifiers>win10-arm;win10-arm-aot;win10-arm64-aot;win10-x86;win10-x86-aot;win10-x64;win10-x64-aot</RuntimeIdentifiers>
<DisableImplicitFrameworkReferences>true</DisableImplicitFrameworkReferences></PropertyGroup><ItemGroup>
${asked(csproj).map(([n, v]) => `<PackageReference Include="${n}" Version="[${v}]" />`).join("\n")}
</ItemGroup></Project>`);
    execFileSync("dotnet", ["restore", "graph.csproj"], { cwd: dir, stdio: "inherit", env: { ...process.env, NUGET_PACKAGES: join(dir, "store") } });
    return restored(JSON.parse(readFileSync(join(dir, "obj/project.assets.json"), "utf8")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const csproj = read("../Veyrmarch/Veyrmarch.csproj");
  if (process.argv[2] === "--update") {
    const list = resolve(csproj);
    writeFileSync(at("../nuget.json"), JSON.stringify(Object.fromEntries(Object.entries(list).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2) + "\n");
    console.log(`${Object.keys(list).length} packages written to nuget.json: look at the difference before committing it`);
  } else {
    const got = restored(JSON.parse(read("../Veyrmarch/obj/project.assets.json")));
    const wrong = compare(got, JSON.parse(read("../nuget.json")), asked(csproj));
    if (wrong.length) { failed(wrong); process.exit(1); }
    console.log(`${Object.keys(got).length} NuGet packages, all as listed in nuget.json`);
  }
}
