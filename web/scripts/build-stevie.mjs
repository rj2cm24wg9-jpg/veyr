// STEVIE-01: the rigged Stevie GLB (scripts/stevie-rig.py, Blender) -> web/public/models/shared_boss_stevie_a.glb.
// Same recipe as build-meshy-npc.mjs: base-colour map only, 1024 px KTX2 (ETC1S), normals and UVs quantised,
// float32 positions (skinned), clips resampled, Meshopt-compressed. Output is committed; CI does not run this.
//   blender -b --python scripts/stevie-rig.py -- public/models/ /tmp/stevie_rig "<clips, comma separated>"
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions ktx2-encoder meshoptimizer sharp
//   node scripts/build-stevie.mjs --src /tmp/stevie_rig.glb
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { prune, dedup, quantize, resample } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import { encodeToKTX2 } from "ktx2-encoder";
import sharp from "sharp";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const i = process.argv.indexOf("--src");
const src = i > 0 ? process.argv[i + 1] : undefined;
if (!src) throw new Error("--src <rigged stevie .glb> is required");
const EDGE = 1024;
const encode = async (png) =>
  encodeToKTX2(new Uint8Array(png), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255,
    imageDecoder: async (d) => {
      const { data, info } = await sharp(Buffer.from(d)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
    },
  });

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const doc = await io.read(src);
const root = doc.getRoot();
const keep = new Set();
for (const mat of root.listMaterials()) {
  const base = mat.getBaseColorTexture();
  if (base) keep.add(base);
  mat.setNormalTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setMetallicRoughnessTexture(null).setEmissiveFactor([0, 0, 0]);
  mat.setMetallicFactor(0).setRoughnessFactor(0.85);
}
for (const t of root.listTextures()) {
  if (!keep.has(t)) { t.dispose(); continue; }
  const png = await sharp(Buffer.from(t.getImage())).resize(EDGE, EDGE, { fit: "inside", kernel: "lanczos3" }).png().toBuffer();
  t.setImage(await encode(png)).setMimeType("image/ktx2");
}
doc.createExtension(KHRTextureBasisu).setRequired(true);
// positions stay float32 (quantizePosition corrupts skinned meshes, see build-meshy-npc.mjs)
await doc.transform(resample(), dedup(), prune(), quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 12 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const out = join(web, "public/models/shared_boss_stevie_a.glb");
await io.write(out, doc);
console.log("shared_boss_stevie_a.glb", Math.round(statSync(out).size / 1024), "KB,", root.listAnimations().length, "clips");
