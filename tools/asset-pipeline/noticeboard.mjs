// Packs the Hearthfen noticeboard: quantised and Meshopt-compressed, no textures (it is painted on the vertices).
//   node tools/asset-pipeline/noticeboard.mjs <from build-noticeboard.py>.glb Docs/art/staged/over_prop_noticeboard_a.glb
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const [from, to] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(from);
// Blender writes a blank white COLOR_0 and the painted colours as COLOR_1: keep the paint, and never pack a blank model
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const paint = prim.getAttribute("COLOR_1") ?? prim.getAttribute("COLOR_0");
  prim.setAttribute("COLOR_0", paint).setAttribute("COLOR_1", null);
  if (!paint || Math.min(...paint.getMinNormalized([])) > 0.9) throw new Error("no painted colours on the model");
}
await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeNormal: 10 }));
await io.write(to, doc);
