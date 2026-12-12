// Artwork 18: the seax and the steel buckler (CC0-1.0, 3dassets.dev "Swords, Shields and Melee Arms") under public/models.
// The originals are untextured (a flat colour per material) and quantised to normalised int16 under a node transform; here they
// are de-quantised, their node transforms baked, welded, and Meshopt-compressed (positions stay float32, as the asset gate reads
// a normalised-integer position box as metres). Nothing else is changed: the model keeps its size in metres, lies flat with
// its base on y = 0, and play/weapons.ts turns it into a held item.
//   node scripts/build-artwork18-weapons.mjs <dir holding the two originals>
// Needs @gltf-transform/{core,extensions,functions} and meshoptimizer resolvable from this script (a scratch install and
// NODE_PATH; they are build tools, not game dependencies).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, dequantize, flatten, prune, quantize, reorder, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = process.argv[2];
if (!dir) throw new Error("usage: node scripts/build-artwork18-weapons.mjs <dir>");
const FILES = {
  "swords-shields-and-melee-arms-seax-fd07fefe.glb": "shared_weapon_seax_a",
  "swords-shields-and-melee-arms-buckler-steel-1f9ba8ea.glb": "shared_shield_buckler_steel",
};
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
for (const [file, out] of Object.entries(FILES)) {
  const doc = await io.read(join(dir, file));
  // flatten() moves every mesh node under the scene root but keeps its transform; dequantize() makes the data float, and the
  // node scales are then baked into the vertices by applying each node's world matrix.
  await doc.transform(dequantize(), flatten());
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const p = prim.getAttribute("POSITION"), n = prim.getAttribute("NORMAL");
      const v = [0, 0, 0];
      for (let i = 0; i < p.getCount(); i++) {
        p.getElement(i, v);
        p.setElement(i, [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]]);
        if (n) { // uniform scale only: the normals just need renormalising
          n.getElement(i, v);
          const l = Math.hypot(...v) || 1;
          n.setElement(i, [v[0] / l, v[1] / l, v[2] / l]);
        }
      }
    }
    node.setTranslation([0, 0, 0]).setScale([1, 1, 1]).setRotation([0, 0, 0, 1]);
  }
  await doc.transform(dedup(), prune(), weld(), reorder({ encoder: MeshoptEncoder, target: "size" }), quantize({ pattern: /^(TEXCOORD|JOINTS|WEIGHTS|COLOR)(_\d+)?$/ }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const dst = join(web, "public/models", `${out}.glb`);
  await io.write(dst, doc);
  console.log(`${out}.glb ${statSync(join(dir, file)).size} -> ${statSync(dst).size} bytes`);
}
