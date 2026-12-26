// Turns models of the browser game (web/public/models: Meshopt, quantised, KTX2) into files Godot 4.8 reads. Godot has no
// Meshopt decoder; KTX2 pictures it reads as they are.
//   node unpack.mjs OUTDIR file.glb ...      needs tools/asset-pipeline to be installed (npm ci there)
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = process.env.REPO ?? resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const need = createRequire(join(root, "tools/asset-pipeline/package.json"));
const load = (name) => import(pathToFileURL(need.resolve(name)).href);
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { dequantize, dedup, prune } = await load("@gltf-transform/functions");
const { MeshoptDecoder } = await load("meshoptimizer");

const [out, ...files] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
for (const file of files) {
  const doc = await io.read(file);
  for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt/i.test(e.extensionName)) e.dispose();
  await doc.transform(dequantize(), dedup(), prune({ keepAttributes: true }));
  await io.write(join(out, basename(file)), doc);
  const r = doc.getRoot();
  console.log(basename(file), "clips:", r.listAnimations().map((a) => a.getName()).join(" ") || "none", "| pictures:", r.listTextures().map((t) => `${t.getMimeType()} ${t.getSize()?.join("x")}`).join(", "));
}
