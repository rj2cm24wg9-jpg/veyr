// SUPERSEDED: the shipped hero is built by tools/asset-pipeline/hero/build.sh. Kept as the record of the 2026-12-12 file.
// One-shot MESHY-21 importer: the Meshy low-poly archer as the player hero.
// Run from the worktree root:
//   node web/scripts/optimize-meshy21.mjs
// Same pipeline as MESHY-19 (optimize-meshy19.mjs): textures downscaled and
// re-encoded KTX2 (ETC1S), Meshopt + quantisation, pivoted to y=0, scaled to
// metres. The source file is intentionally outside the repository and is
// never modified. Tool installs live at ~/workspace/tools/meshy-opt/.
// The hero is seen up close, so the texture stays at 2048 px (the gate's
// maximum edge); every other MESHY-19 asset shipped at 1024 px.
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "/home/hatch/workspace/tools/meshy-opt/node_modules/sharp/dist/index.cjs";
import { NodeIO } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/core/dist/index.js";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/extensions/dist/index.js";
import { dedup, meshopt, prune, quantize } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/functions/dist/index.js";
import { encodeToKTX2 } from "/home/hatch/workspace/tools/meshy-opt/node_modules/ktx2-encoder/dist/node/index.js";
import { MeshoptEncoder, MeshoptSimplifier } from "/home/hatch/workspace/tools/meshy-opt/node_modules/meshoptimizer/index.js";

const repo = join(import.meta.dirname, "..", "..");
const source = join(repo, "..", "goals/veyrmarch-game-keep-improving-it/meshy-1500");
const outDir = join(repo, "web/public/models");
const tmpDir = "/tmp/meshy21-opt";
mkdirSync(tmpDir, { recursive: true });

// [source, shipped name, scale, max texture px]
// The archer is already ~1.70 m tall with its base at y=0 (Mixamo rig, 1 skin,
// 11 clips), so it ships at scale 1.
const assets = [
  ["01-player-characters/browser-download-20261208T041734.772730437Z-11-Meshy_AI_Create_a_low_poly_archer_character_based_20260125_animate.glb", "shared_player_archer_a", 1, 2048],
];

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

for (const [relative, name, scale, maxDim] of assets) {
  const src = join(source, relative);
  await build(src, name, scale, maxDim);
}
