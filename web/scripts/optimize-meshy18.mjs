// One-shot MESHY-18 importer. Run with NODE_PATH pointing at the build-tool scratch install.
// The source files are intentionally outside the repository and are never modified.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "/tmp/veyr-meshy-tools/node_modules/sharp/dist/index.cjs";
import { NodeIO } from "/tmp/veyr-meshy-tools/node_modules/@gltf-transform/core/dist/index.js";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "/tmp/veyr-meshy-tools/node_modules/@gltf-transform/extensions/dist/index.js";
import { dedup, meshopt, prune, quantize, simplify } from "/tmp/veyr-meshy-tools/node_modules/@gltf-transform/functions/dist/index.js";
import { encodeToKTX2 } from "/tmp/veyr-meshy-tools/node_modules/ktx2-encoder/dist/node/index.js";
import { MeshoptEncoder, MeshoptSimplifier } from "/tmp/veyr-meshy-tools/node_modules/meshoptimizer/index.js";

const repo = join(import.meta.dirname, "..", "..");
const source = join(repo, "..", "goals/veyrmarch-game-keep-improving-it/meshy-1500");
const outDir = join(repo, "web/public/models");
const tmpDir = "/tmp/meshy18-opt";
mkdirSync(tmpDir, { recursive: true });

const assets = [
  ["13-ranged-shields/browser-download-20261208T201340.089320640Z-42-Meshy_AI_Wooden_Round_Shield_20260903_texture.glb", "shared_shield_round_wood", 0.8, "hero_prop", 2048],
  ["16-trees-vegetation/browser-download-20261208T034911.303143443Z-34-Meshy_AI_Solitary_Pine_20260830_texture.glb", "over_tree_pine_solitary", 7, "tree", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T035148.340254747Z-37-Meshy_AI_low_poly_rock_cluster_20261118_texture.glb", "over_rock_cluster_a", 1.3, "rock", 2048],
  ["18-rocks-cliffs-crystals/browser-download-20261208T123320.288244883Z-12-Meshy_AI_Amethyst_Crystal_Remesh_20260724_texture_remesh_tri.glb", "over_crystal_amethyst_a", 1.4, "rock", 1024],
  ["22-furniture-interior/browser-download-20261208T034617.171574885Z-31-Meshy_AI_Rustic_Lantern_20261102_texture.glb", "shared_prop_lantern_rustic", 1, "hero_prop", 2048],
  ["24-containers-props/browser-download-20261208T035733.880271542Z-42-Meshy_AI_Low_Poly_Chest_Woodland_Overgrown_20260913_texture.glb", "shared_prop_chest_woodland", 1.2, "hero_prop", 2048],
];
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);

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
async function build(src, name, scale, lodRatio = null, packTextures = true, maxDim = 2048) {
  const doc = await io.read(src);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const lo = bounds(doc);
  for (const node of scene.listChildren()) {
    node.setScale(node.getScale().map((v) => v * scale));
    const t = node.getTranslation();
    node.setTranslation([t[0], t[1] - lo[1] * scale, t[2]]);
  }
  if (packTextures) for (const tex of root.listTextures()) tex.setImage(await packedImage(Buffer.from(tex.getImage()), `${name}-${tex.getName()}`, maxDim)).setMimeType("image/ktx2");
  if (lodRatio) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: lodRatio, error: 0.01 }));
  await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  doc.createExtension(KHRMeshQuantization).setRequired(false);
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const dst = join(outDir, `${name}.glb`);
  await io.write(dst, doc);
  console.log(`${name}: ${statSync(src).size} -> ${statSync(dst).size}`);
  return dst;
}

for (const [relative, name, scale, cls, maxDim] of assets.filter((a) => !only || a[1] === only)) {
  const src = join(source, relative);
  await build(src, name, scale, null, true, maxDim);
  if (cls === "tree") {
    // LODs are NOT generated here: meshoptimizer simplify bottoms out at
    // 540/718 tris on this mesh (edge-collapse cannot reduce it further),
    // and simplifying the quantised LOD0 collapsed to 0 tris. Real LODs were
    // built with Blender Decimate (see hidden_files/meshy-18-scripts/):
    //   blender -b --python meshy18-decimate.py   (718 -> 359 / 179 tris)
    //   node meshy18-build-lods.mjs               (scale/pivot, 512/256px
    //                                              textures, quantise, Meshopt)
    // Impostor is a Cycles render of the source, not a texture copy:
    //   blender -b --python meshy18-impostor.py  (512x512 RGBA, ortho front)
    //   then KTX2-encode the PNG (see meshy-18-report.md).
  }
}
