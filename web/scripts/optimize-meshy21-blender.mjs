// SUPERSEDED: the shipped hero is built by tools/asset-pipeline/hero/build.sh. Kept as the record of the 2026-12-12 file.
// MESHY-21 Blender pass: the Blender-decimated archer as the player hero.
// Chain: meshy-1500 source GLB -> Blender clean decimate
// (hidden_files/sidechat-1-blender-clean.py: junk-Icosphere removed, KTX2
// texture re-linked from its PNG transcode, Decimate 0.5, clips kept)
// -> this script (same pipeline as optimize-meshy21.mjs: textures re-encoded
// KTX2 ETC1S at 2048 px, Meshopt + quantisation, pivoted to y=0) ->
// web/public/models/shared_player_archer_a.glb.
// Run from the worktree root:
//   node web/scripts/optimize-meshy21-blender.mjs [blender-output.glb]
// Default input is the scratch decimated file; the source is never modified.
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "/home/hatch/workspace/tools/meshy-opt/node_modules/sharp/dist/index.cjs";
import { NodeIO } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/core/dist/index.js";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/extensions/dist/index.js";
import { dedup, meshopt, prune, quantize } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/functions/dist/index.js";
import { encodeToKTX2 } from "/home/hatch/workspace/tools/meshy-opt/node_modules/ktx2-encoder/dist/node/index.js";
import { MeshoptEncoder, MeshoptSimplifier } from "/home/hatch/workspace/tools/meshy-opt/node_modules/meshoptimizer/index.js";

const repo = join(import.meta.dirname, "..", "..");
const outDir = join(repo, "web/public/models");
const tmpDir = "/tmp/meshy21-opt";
mkdirSync(tmpDir, { recursive: true });

const src = process.argv[2] ?? join(repo, "..", "goals/veyrmarch-game-keep-improving-it/hidden_files/sidechat-1-poc/archer-decimated.glb");
const name = "shared_player_archer_a";
const scale = 1;
const maxDim = 2048;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
async function packedImage(bytes, key, maxDim = 2048) {
  const png = await sharp(bytes).resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return encodeToKTX2(new Uint8Array(png), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255,
    imageDecoder,
  });
}
function bounds(doc) {
  const lo = [Infinity, Infinity, Infinity];
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const p = prim.getAttribute("POSITION");
    for (let i = 0; i < p.getCount(); i++) { const v = p.getElement(i, [0, 0, 0]); for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], v[k]); }
  }
  return lo;
}
async function build(src, name, scale, maxDim = 2048) {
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
  console.log(`${name}: ${statSync(src).size} -> ${statSync(dst).size}`);
  return dst;
}

await build(src, name, scale, maxDim);
