// Asset pipeline runner (tools/asset-pipeline).
//   node pipeline.mjs <spec.json> [--out <models-dir>] [--keep-stage]
// One spec = one shipped asset (LOD0 + LODs). Steps per LOD:
//   1. pack: split .gltf source -> single .glb (glTF-Transform; embedded JPEGs)
//   2. blender: the SHARED probe-proven script
//        ~/workspace/goals/veyrmarch-game-keep-improving-it/hidden_files/blender-pipeline.py
//      (BLENDER_PIPELINE overrides; BLENDER_BIN overrides the Blender binary).
//      Same CLI shape and reporting as the four live Meshy streams use
//      (IMPORT / DECIMATED / EXPORTED / REIMPORT); this runner only WRAPS it —
//      any change to that script needs the coordinator's go-ahead first.
//   3. optimise: optimize.mjs (pivot to y=0, KTX2, meshopt+quantize)
//   4. validate: validate.mjs (Khronos glTF Validator, project allowlist)
//   5. stage: copy into web/public/models/ (never into the source tree directly)
// Writes tools/asset-pipeline/reports/<name>.json and prints it.
// The source file is never modified or overwritten.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const BLENDER = process.env.BLENDER_BIN ?? "/home/hatch/workspace/tools/blender/blender";
const BLENDER_SCRIPT = process.env.BLENDER_PIPELINE ?? "/home/hatch/workspace/goals/veyrmarch-game-keep-improving-it/hidden_files/blender-pipeline.py";

const specPath = process.argv[2];
const specDir = dirname(join(process.cwd(), specPath));
if (!specPath || process.argv.includes("--help")) {
  console.log("usage: node pipeline.mjs <spec.json> [--out <models-dir>] [--stage <dir>] [--resume]");
  console.log("spec: { name, source, sourceUrl, licence, author, scale, lods: [{suffix, blenderRatio, maxDim}] }");
  process.exit(specPath ? 0 : 2);
}
// Accepts both --flag=value and --flag value. The default is lazy: a previous
// version evaluated mkdtempSync eagerly and created a stray stage dir per run.
const arg = (k, d) => {
  const eq = process.argv.find((x) => x.startsWith(`--${k}=`));
  if (eq) return eq.slice(k.length + 3);
  const i = process.argv.indexOf(`--${k}`);
  if (i >= 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--")) return process.argv[i + 1];
  return typeof d === "function" ? d() : d;
};
const outDir = arg("out", join(REPO, "web/public/models"));
if (!existsSync(BLENDER_SCRIPT)) { console.error(`shared Blender script not found: ${BLENDER_SCRIPT}`); process.exit(1); }
const spec = JSON.parse(readFileSync(specPath, "utf8"));
// --stage <dir> reuses a previous run's staging dir; with --resume, an LOD whose
// final file already exists there is validated and staged instead of rebuilt
// (a run interrupted mid-way, e.g. by a tool timeout, picks up where it left off).
// Stage in the workspace, not /tmp: /tmp is wiped when the VM/service restarts
// (lost a full run on 12 Dec), and a run must be resumable with --resume.
// Staging and downloaded sources are gitignored; only scripts, specs and
// reports are committed.
const stage = arg("stage", () => { mkdirSync(join(HERE, ".staging"), { recursive: true }); return mkdtempSync(join(HERE, ".staging", `veyr-pipe-${spec.name}-`)); });
mkdirSync(stage, { recursive: true });
const resume = process.argv.includes("--resume");
const reportPath = join(HERE, "reports", `${spec.name}.json`);
const report = existsSync(reportPath) && resume
  ? JSON.parse(readFileSync(reportPath, "utf8"))
  : { name: spec.name, source: spec.source, sourceUrl: spec.sourceUrl, licence: spec.licence, author: spec.author, scale: spec.scale ?? 1, stage, lods: [] };

function run(cmd, args, opts = {}) {
  try { return execFileSync(cmd, args, { encoding: "utf8", timeout: 900000, ...opts }); }
  catch (e) { console.error(`FAILED: ${cmd} ${args.join(" ")}\n${e.stdout ?? ""}${e.stderr ?? ""}`); process.exit(1); }
}
// Pack a split .gltf (external .bin + textures) into one .glb; .glb sources pass through.
async function packSource(src, dst) {
  if (src.endsWith(".glb")) { copyFileSync(src, dst); return; }
  const { NodeIO } = await import("@gltf-transform/core");
  const { ALL_EXTENSIONS } = await import("@gltf-transform/extensions");
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(src);
  await io.write(dst, doc);
}

// `source` is resolved relative to the spec file, so specs stay portable.
const srcPath = spec.source.startsWith("/") ? spec.source : join(specDir, spec.source);
const packed = join(stage, "source.glb");
await packSource(srcPath, packed);
report.sourceBytes = statSync(srcPath.endsWith(".glb") ? srcPath : packed).size;
report.sourcePackedBytes = statSync(packed).size;

for (const lod of spec.lods) {
  const suffix = lod.suffix || "";
  const final = join(stage, `final${suffix || "_lod0"}.glb`);
  const done = report.lods.find((l) => l.suffix === suffix);
  let lines = done?.blender ?? null, opt = null;
  if (resume && done && existsSync(final)) {
    console.log(`RESUME ${spec.name}${suffix}: reusing ${final}`);
  } else {
    const blenderOut = join(stage, `blender${suffix || "_lod0"}.glb`);
    const out = run(BLENDER, ["--background", "--python", BLENDER_SCRIPT, "--", packed, blenderOut, String(lod.blenderRatio)]);
    lines = Object.fromEntries([...out.matchAll(/^(IMPORT|DECIMATED|EXPORTED|REIMPORT): (.*)$/gm)].map((m) => [m[1], m[2]]));
    if (!out.includes("PIPELINE OK")) { console.error(`Blender step failed for ${spec.name}${suffix}: no PIPELINE OK\n${out}`); process.exit(1); }
    opt = run("node", [join(HERE, "optimize.mjs"), blenderOut, final, `--scale=${spec.scale ?? 1}`, `--maxdim=${lod.maxDim}`]);
  }
  const val = run("node", [join(HERE, "validate.mjs"), final, "--json"]);
  const validation = JSON.parse(val);
  if (!validation.ok) { console.error(`Validation failed for ${spec.name}${suffix}: ${JSON.stringify(validation.fatalErrors)}`); process.exit(1); }
  const shipped = join(outDir, `${spec.name}${suffix}.glb`);
  copyFileSync(final, shipped);
  const m = opt?.match(/(\d+) -> (\d+) bytes, (\d+) -> (\d+) tris/);
  const entry = {
    suffix, blenderRatio: lod.blenderRatio, maxDim: lod.maxDim,
    blender: lines, optimizeBytes: m ? [Number(m[1]), Number(m[2])] : (done?.optimizeBytes ?? null),
    optimizeTris: m ? [Number(m[3]), Number(m[4])] : (done?.optimizeTris ?? null),
    shippedBytes: statSync(shipped).size, shipped: shipped.replace(REPO + "/", ""),
    validation: { errors: validation.errors, allowedErrors: validation.allowedErrors.length, warnings: validation.warnings, infos: validation.infos },
  };
  const i = report.lods.findIndex((l) => l.suffix === suffix);
  if (i >= 0) report.lods[i] = entry; else report.lods.push(entry);
  console.log(`STAGED ${spec.name}${suffix}: ${statSync(shipped).size} bytes -> ${shipped}`);
}

mkdirSync(join(HERE, "reports"), { recursive: true });
// Impostor (far trees only): Cycles-CPU front render of the Blender-stage LOD0
// (its textures are still JPEG/PNG), built into a 2-tri billboard by impostor.mjs.
if (spec.impostor) {
  const impOut = join(stage, "final_impostor.glb");
  run("node", [join(HERE, "impostor.mjs"), join(stage, "blender_lod0.glb"), impOut]);
  const shipped = join(outDir, `${spec.name}_impostor.glb`);
  copyFileSync(impOut, shipped);
  // Validate for real — do not hardcode zeros (a 12 Dec run shipped a
  // placeholder validation block for the impostor; measured: 1 allowlisted
  // error, 2 warnings, 3 infos).
  const v = run("node", [join(HERE, "validate.mjs"), shipped, "--json"]);
  const impVal = JSON.parse(v);
  const i = report.lods.findIndex((l) => l.suffix === "_impostor");
  const entry = { suffix: "_impostor", blender: null, optimizeBytes: null, optimizeTris: [null, 2], shippedBytes: statSync(shipped).size, shipped: shipped.replace(REPO + "/", ""), validation: { errors: impVal.errors, allowedErrors: impVal.allowedErrors, warnings: impVal.warnings, infos: impVal.infos } };
  if (i >= 0) report.lods[i] = entry; else report.lods.push(entry);
  console.log(`STAGED ${spec.name}_impostor: ${statSync(shipped).size} bytes -> ${shipped}`);
}
writeFileSync(join(HERE, "reports", `${spec.name}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`stage dir: ${stage}`);
