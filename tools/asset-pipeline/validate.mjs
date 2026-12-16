// Khronos glTF Validator step (tools/asset-pipeline).
//   node validate.mjs <file.glb> [--json]
// Exits 0 when the file has no errors outside the allowlist below, 1 otherwise.
// Warnings and infos are reported but never fail the run.
//
// Allowlist (measured, not assumed): the validator build 2.0.0-dev.3.10 does not
// know the extensions this project ships, so the project's own gated assets trip
// these on every file. Verified against web/public/models/over_tree_birch_a.glb,
// which the asset gate passes:
//   - UNSUPPORTED_EXTENSION for EXT_meshopt_compression / KHR_texture_basisu
//     (the validator cannot validate those extensions; the gate + a three.js
//     load check cover them instead)
//   - VALUE_NOT_IN_LIST for mimeType image/ktx2 (the validator's list predates
//     KHR_texture_basisu; every KTX2 texture in the game trips it)
// Any other error fails the asset.
import { readFileSync } from "node:fs";
import { validateBytes } from "gltf-validator";

const ALLOW = [
  { code: "UNSUPPORTED_EXTENSION", match: "EXT_meshopt_compression" },
  { code: "UNSUPPORTED_EXTENSION", match: "KHR_texture_basisu" },
  // KHR_mesh_quantization is shipped optional by design (meshy19 pattern:
  // quantised files must still load where the extension is unknown)
  { code: "NON_REQUIRED_EXTENSION", match: "KHR_mesh_quantization" },
  { code: "VALUE_NOT_IN_LIST", match: "image/ktx2" },
];

export async function validateFile(path) {
  const bytes = readFileSync(path);
  const result = await validateBytes(new Uint8Array(bytes));
  const messages = result.issues?.messages ?? [];
  // severity: 0 = error, 1 = warning, 2 = info (validator's own scale, inverted from usual)
  const errors = messages.filter((m) => m.severity === 0);
  const allowed = errors.filter((m) => ALLOW.some((a) => m.code === a.code && m.message.includes(a.match)));
  const fatal = errors.filter((m) => !ALLOW.some((a) => m.code === a.code && m.message.includes(a.match)));
  return {
    file: path,
    bytes: bytes.length,
    errors: errors.length,
    allowedErrors: allowed.map((m) => ({ code: m.code, pointer: m.pointer, message: m.message })),
    fatalErrors: fatal.map((m) => ({ code: m.code, pointer: m.pointer, message: m.message })),
    warnings: messages.filter((m) => m.severity === 1).length,
    infos: messages.filter((m) => m.severity === 2).length,
    ok: fatal.length === 0,
  };
}

const file = process.argv[2];
if (!file || process.argv.includes("--help")) {
  console.log("usage: node validate.mjs <file.glb> [--json]");
  process.exit(file ? 0 : 2);
}
const report = await validateFile(file);
if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`VALIDATE ${file}: ${report.bytes} bytes, ${report.errors} errors (${report.allowedErrors.length} allowlisted), ${report.warnings} warnings, ${report.infos} infos -> ${report.ok ? "PASS" : "FAIL"}`);
  for (const m of report.fatalErrors) console.log(`  ERROR ${m.code} ${m.pointer}: ${m.message}`);
  for (const m of report.allowedErrors) console.log(`  allowed ${m.code} ${m.pointer}: ${m.message}`);
}
process.exit(report.ok ? 0 : 1);
