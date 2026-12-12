// MESHY-ENV-01: build real tree LODs from the Blender-decimated sources
// (hidden_files/meshy-sidechat6/lods/*, produced by decimate-lods.py).
// Same scale/pivot/texture/quantise/Meshopt pipeline as optimize-meshy-env01.mjs,
// small textures for LODs. Run from the worktree root:
//   node web/scripts/build-env01-lods.mjs
// LOD method follows MESHY-18 (meshy18-build-lods.mjs): Blender Decimate on the
// source, NOT Meshopt simplify (which bottoms out and once produced a 0-tri LOD2).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "/home/hatch/workspace/tools/meshy-opt/node_modules/sharp/dist/index.cjs";
import { NodeIO } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/core/dist/index.js";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/extensions/dist/index.js";
import { dedup, meshopt, prune, quantize } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/functions/dist/index.js";
import { encodeToKTX2 } from "/home/hatch/workspace/tools/meshy-opt/node_modules/ktx2-encoder/dist/node/index.js";
import { MeshoptEncoder } from "/home/hatch/workspace/tools/meshy-opt/node_modules/meshoptimizer/index.js";

const repo = join(import.meta.dirname, "..", "..");
const lodsDir = join(repo, "..", "goals/veyrmarch-game-keep-improving-it/hidden_files/meshy-sidechat6/lods");
const outDir = join(repo, "web/public/models");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
async function packedImage(bytes, key, maxDim) {
  const png = await sharp(bytes).resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return encodeToKTX2(new Uint8Array(png), { isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255, imageDecoder });
}
function bounds(doc) {
  const lo = [Infinity, Infinity, Infinity];
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const p = prim.getAttribute("POSITION");
    for (let i = 0; i < p.getCount(); i++) { const v = p.getElement(i, [0, 0, 0]); for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], v[k]); }
  }
  return lo;
}
async function build(src, name, scale, maxDim) {
  const doc = await io.read(src);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const lo = bounds(doc);
  for (const node of scene.listChildren()) {
    node.setScale(node.getScale().map((v) => v * scale));
    const t = node.getTranslation();
    node.setTranslation([t[0], t[1] - lo[1] * scale, t[2]]);
  }
  for (const tex of root.listTextures()) tex.setImage(await packedImage(Buffer.from(tex.getImage()), `${name}-${tex.getName()}`, maxDim)).setMimeType("image/ktx2");
  await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  doc.createExtension(KHRMeshQuantization).setRequired(false);
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const dst = join(outDir, `${name}.glb`);
  await io.write(dst, doc);
  const tris = doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0), 0);
  console.log(`${name}: ${readFileSync(dst).length} bytes, ${tris} tris`);
}
// [decimated source, shipped name, LOD0 scale, max texture px]
await build(join(lodsDir, "apple-lod1.glb"), "over_tree_apple_a_lod1", 3.7, 512);
await build(join(lodsDir, "apple-lod2.glb"), "over_tree_apple_a_lod2", 3.7, 256);
await build(join(lodsDir, "verdant-lod1.glb"), "over_tree_verdant_a_lod1", 4.0, 512);
await build(join(lodsDir, "verdant-lod2.glb"), "over_tree_verdant_a_lod2", 4.0, 256);
await build(join(lodsDir, "shrine-lod1.glb"), "over_tree_shrine_a_lod1", 3.0, 512);
await build(join(lodsDir, "shrine-lod2.glb"), "over_tree_shrine_a_lod2", 3.0, 256);
