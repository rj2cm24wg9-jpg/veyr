// The homestead pantry shelf and its jar (our own, scripts/blender/pantry.py) under public/models:
// packs what Blender wrote.
//   node scripts/build-pantry.mjs <the .glb from Blender>
// Needs @gltf-transform/{core,extensions,functions} and meshoptimizer resolvable from this script (as in tools/asset-pipeline).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { clearNodeTransform, dedup, dequantize, flatten, prune, reorder, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const src = process.argv[2];
if (!src) throw new Error("usage: node scripts/build-pantry.mjs <pantry.glb>");
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(src);
await doc.transform(dequantize(), flatten());
for (const node of doc.getRoot().listNodes()) if (node.getMesh()) clearNodeTransform(node); // the vertices carry the size
await doc.transform(dedup(), prune(), weld(), reorder({ encoder: MeshoptEncoder }));
for (const e of doc.getRoot().listExtensionsUsed()) e.dispose();
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const out = process.argv[3] ?? join(dirname(fileURLToPath(import.meta.url)), "../public/models/shared_prop_pantry_a.glb");
await io.write(out, doc);
console.log(out, statSync(out).size, "bytes");
