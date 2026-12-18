// NPC-RIG-02: finish a static Meshy NPC that scripts/blender/rig-meshy-npc.py has rigged.
// Blender cannot read KTX2, so the rigged file arrives untextured (UVs intact); this grafts the
// base-colour KTX2 of the shipped static model back on, unchanged (no re-encode), then quantises
// normals and UVs and Meshopt-compresses exactly as build-meshy-npc.mjs does. Output is committed.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node scripts/build-rigged-npc.mjs --rigged <rigged.glb> --texture-from <shipped static .glb> --out <out.glb>
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { prune, dedup, quantize } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";

const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : undefined; };
const [riggedPath, texPath, outPath] = [arg("rigged"), arg("texture-from"), arg("out")];
if (!riggedPath || !texPath || !outPath) throw new Error("--rigged, --texture-from and --out are required");

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const src = await io.read(texPath);
const srcMats = src.getRoot().listMaterials();
const base = srcMats.map((m) => m.getBaseColorTexture()).find(Boolean);
if (!base || base.getMimeType() !== "image/ktx2") throw new Error("the shipped model has no KTX2 base-colour map");

const doc = await io.read(riggedPath);
const root = doc.getRoot();
if (root.listSkins().length !== 1) throw new Error("expected exactly one skin in the rigged file");
const tex = doc.createTexture("baseColor").setImage(base.getImage()).setMimeType("image/ktx2");
for (const mat of root.listMaterials()) {
  mat.setBaseColorTexture(tex).setBaseColorFactor([1, 1, 1, 1]);
  mat.setNormalTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setMetallicRoughnessTexture(null).setEmissiveFactor([0, 0, 0]);
  mat.setMetallicFactor(0).setRoughnessFactor(0.85);
}
for (const t of root.listTextures()) if (t !== tex) t.dispose();
doc.createExtension(KHRTextureBasisu).setRequired(true);
// positions stay float32 (see build-meshy-npc.mjs: quantizePosition corrupts skinned meshes)
await doc.transform(dedup(), prune(), quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 12 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(outPath, doc);
console.log(JSON.stringify({ out: outPath, materials: root.listMaterials().length, textures: root.listTextures().length }));
