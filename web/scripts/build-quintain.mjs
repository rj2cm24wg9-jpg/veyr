// The homestead quintain (CC0-1.0, 3dassets.dev "Medieval Tournament and Jousting Ground") under public/models.
// The original is untextured (a flat colour per material) and quantised to normalised int16 under node transforms. Here it is
// de-quantised, each mesh's own offset is baked in, and the fixed post is one node, so the file holds `post`, `arm` and `sack`:
// the arm turns about the top of the post and the sack hangs from the arm. Size in metres, shape and colours are unchanged but for the sack,
// which goes from slate blue to burlap.
//   node scripts/build-quintain.mjs <the original .glb>
// Needs @gltf-transform/{core,extensions,functions} and meshoptimizer resolvable from this script (as in tools/asset-pipeline).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, dequantize, prune, reorder, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const src = process.argv[2];
if (!src) throw new Error("usage: node scripts/build-quintain.mjs <quintain.glb>");
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(src);
await doc.transform(dequantize());
const root = doc.getRoot();
for (const clip of root.listAnimations()) clip.dispose(); // the game turns the arm itself
root.listMaterials().find((m) => m.getName() === "cloth").setBaseColorFactor([0.36, 0.23, 0.115, 1]); // the sack: burlap, not slate blue
const named = (n) => root.listNodes().find((node) => node.getName() === n);
const arm = named("quintain-arm"), sack = named("quintain-sack"), top = named("quintain");
/** Bakes a mesh node's own transform into its vertices, less `keep`, the pivot it hangs from. */
const bake = (node, keep) => {
  const m = node.getWorldMatrix();
  for (const prim of node.getMesh().listPrimitives()) {
    const p = prim.getAttribute("POSITION"), v = [0, 0, 0];
    for (let i = 0; i < p.getCount(); i++) {
      p.getElement(i, v);
      p.setElement(i, [m[0] * v[0] + m[12] - keep[0], m[5] * v[1] + m[13] - keep[1], m[10] * v[2] + m[14] - keep[2]]);
    }
  }
};
const pivot = (n) => n.getWorldTranslation();
const post = doc.createMesh("post");
for (const node of top.listChildren().filter((n) => n.getMesh())) {
  bake(node, [0, 0, 0]);
  for (const prim of node.getMesh().listPrimitives()) post.addPrimitive(prim);
  node.dispose();
}
for (const holder of [arm, sack]) {
  const child = holder.listChildren().find((n) => n.getMesh());
  bake(child, pivot(holder));
  holder.setMesh(child.getMesh());
  child.dispose();
}
arm.setName("arm");
sack.setName("sack");
top.addChild(doc.createNode("post").setMesh(post));
await doc.transform(dedup(), prune(), weld(), reorder({ encoder: MeshoptEncoder, target: "size" }));
for (const e of root.listExtensionsUsed()) e.dispose();
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const dst = join(dirname(fileURLToPath(import.meta.url)), "../public/models/shared_prop_quintain_a.glb");
await io.write(dst, doc);
console.log(`${statSync(src).size} -> ${statSync(dst).size} bytes`);
for (const n of root.listNodes()) console.log(n.getName(), n.getTranslation(), n.getScale(), n.getMesh()?.listPrimitives().map((p) => [p.getAttribute("POSITION").getMin([]), p.getAttribute("POSITION").getMax([])]));
