// One-shot MESHY-ENV-01 importer (Side Chat 6 — buildings & environment).
// Run from the worktree root:
//   node web/scripts/optimize-meshy-env01.mjs [--only=<shipped-name>]
// Same pipeline as MESHY-19 (optimize-meshy19.mjs): textures downscaled and
// re-encoded KTX2 (ETC1S), Meshopt + quantisation, pivoted to y=0, scaled to
// metres. The source files are intentionally outside the repository and are
// never modified. Tool installs live at ~/workspace/tools/meshy-opt/.
// Scales: source files are ~1-2 units, centred on the origin (see
// hidden_files/meshy-sidechat6-buildings-environment-inventory.md §1 and
// hidden_files/meshy-sidechat6/bounds6-out.txt for the measured raw bounds).
// The stone bridge enters already decimated (Blender ratio 0.7, 4,115 -> 2,880
// tris — proof in hidden_files/meshy-sidechat6/bridge-decimation-proof.md).
// The Emerald Bone Guardian enters already decimated (Blender ratio 0.6,
// 4,797 -> 2,878 tris — proof in hidden_files/meshy-sidechat6/
// guardian-decimation-proof.md). Both are static single-mesh files, decimated
// under Charlie's 12 Dec 20:59 approval with a per-asset visual + texture check.
// Tree LODs/impostors are built separately (see build-env01-lods.mjs): the
// gate requires _lod1/_lod2/_impostor beside every `far` tree.
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "/home/hatch/workspace/tools/meshy-opt/node_modules/sharp/dist/index.cjs";
import { NodeIO } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/core/dist/index.js";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/extensions/dist/index.js";
import { dedup, meshopt, prune, quantize } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/functions/dist/index.js";
import { encodeToKTX2 } from "/home/hatch/workspace/tools/meshy-opt/node_modules/ktx2-encoder/dist/node/index.js";
import { MeshoptEncoder } from "/home/hatch/workspace/tools/meshy-opt/node_modules/meshoptimizer/index.js";

const repo = join(import.meta.dirname, "..", "..");
const source = join(repo, "..", "goals/veyrmarch-game-keep-improving-it/meshy-1500");
const outDir = join(repo, "web/public/models");
const tmpDir = "/tmp/meshy-env01-opt";
mkdirSync(tmpDir, { recursive: true });

// [source, shipped name, scale, class, max texture px]
// An absolute source path (bridge) is used as-is; anything else is relative to meshy-1500/.
const assets = [
  ["16-trees-vegetation/browser-download-20261208T223531.976758917Z-2-Meshy_AI_apple_tree_mature_lowpoly_20260719_texture_remesh_tri.glb", "over_tree_apple_a", 3.7, "tree", 1024],
  ["16-trees-vegetation/browser-download-20261208T222541.494379414Z-0-Meshy_AI_Verdant_Tree_20260728_texture_remesh_tri.glb", "over_tree_verdant_a", 4.0, "tree", 1024],
  ["20-buildings/browser-download-20261208T223137.710841988Z-1-Meshy_AI_Shrine_Tree_20260618_image-to-3d-texture_remesh_tri.glb", "over_tree_shrine_a", 3.0, "tree", 1024],
  ["17-shrubs-crops-plants/browser-download-20261208T061127.520898337Z-6-Meshy_AI_Raspberry_20261013_texture.glb", "over_crop_raspberry_a", 0.8, "hero_prop", 1024],
  ["17-shrubs-crops-plants/browser-download-20261208T062546.206859271Z-15-Meshy_AI_Fresh_Carrot_20261125_texture.glb", "over_crop_carrot_a", 0.5, "hero_prop", 1024],
  ["17-shrubs-crops-plants/browser-download-20261208T063958.997134969Z-26-Meshy_AI_Peeled_Potato_20261113_texture.glb", "over_crop_potato_a", 0.6, "hero_prop", 1024],
  ["17-shrubs-crops-plants/browser-download-20261208T231552.018278331Z-16-Meshy_AI_onion_mature_lowpoly_20260717_texture_remesh_tri.glb", "over_crop_onion_a", 0.35, "hero_prop", 1024],
  ["17-shrubs-crops-plants/browser-download-20261208T231711.052426686Z-17-Meshy_AI_garlic_mature_lowpoly_20260717_texture_remesh_tri.glb", "over_crop_garlic_a", 0.35, "hero_prop", 1024],
  ["17-shrubs-crops-plants/browser-download-20261208T232033.367065760Z-19-Meshy_AI_mature_grapevine_crop_2800poly_20261113_texture.glb", "over_crop_grapevine_a", 1.2, "hero_prop", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T040534.144780143Z-48-Meshy_AI_cut_purple_amethyst_gemstone_faceted_20260421_texture.glb", "over_crystal_amethyst_a", 0.6, "rock", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T045927.463333717Z-49-Meshy_AI_Inferno_Crystal_20260918_texture.glb", "over_crystal_inferno_a", 1.0, "rock", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T093759.574989272Z-36-Meshy_AI_Teal_Crystal_Cluster_20261021_texture.glb", "over_crystal_teal_a", 1.0, "rock", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T075255.190169810Z-67-Meshy_AI_crystal_gem_yellow_400p_20261103_texture.glb", "over_crystal_yellow_a", 0.7, "hero_prop", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T090425.451583505Z-20-Meshy_AI_Stacked_Bricks_20261103_texture.glb", "over_rock_bricks_a", 1.5, "hero_prop", 1024],
  ["/home/hatch/workspace/goals/veyrmarch-game-keep-improving-it/hidden_files/meshy-sidechat6/guardian-decimated-0.6.glb", "over_rock_guardian_a", 1.2, "hero_prop", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T233109.625590982Z-22-Meshy_AI_Verdant_Cave_Entrance_20261017_texture.glb", "over_rock_cave_a", 3.0, "rock", 1024],
  ["20-buildings/browser-download-20261208T081715.301899174Z-3-Meshy_AI_wooden_post_set_of_various_game_asset_20261108_texture.glb", "over_prop_posts_a", 2.0, "hero_prop", 1024],
  ["22-furniture-interior/browser-download-20261208T044913.031881659Z-42-Meshy_AI_Rustic_Fantasy_Bed_20261122_texture.glb", "shared_prop_bed_a", 2.0, "hero_prop", 1024],
  ["22-furniture-interior/browser-download-20261209T015655.730963769Z-1-Meshy_AI_Rustic_Timber_Bed_20260817_texture.glb", "shared_prop_bed_b", 2.0, "hero_prop", 1024],
  ["22-furniture-interior/browser-download-20261208T054808.042920545Z-86-Meshy_AI_Rustic_Wooden_Bowl_20261122_texture.glb", "shared_prop_bowl_a", 1.0, "hero_prop", 1024],
  ["22-furniture-interior/browser-download-20261209T010931.834418041Z-7-Meshy_AI_Rustic_Timber_Gateway_20260913_texture.glb", "shared_prop_gateway_a", 2.0, "hero_prop", 1024],
  ["23-crafting-stations/browser-download-20261208T040223.443654931Z-46-Meshy_AI_Volcanic_Forge_20261107_texture.glb", "shared_prop_forge_a", 1.5, "hero_prop", 1024],
  ["23-crafting-stations/browser-download-20261209T030422.287517640Z-28-Meshy_AI_Butcher_s_Block_Table_20261009_texture.glb", "shared_prop_block_a", 1.8, "hero_prop", 1024],
  ["23-crafting-stations/browser-download-20261208T091228.209309323Z-24-Meshy_AI_Stone_Block_Lowpoly_20261011_texture.glb", "shared_prop_block_b", 1.2, "hero_prop", 1024],
  ["23-crafting-stations/browser-download-20261208T090611.482730656Z-21-Meshy_AI_Rugged_Stone_Block_20261023_texture.glb", "shared_prop_block_c", 1.5, "hero_prop", 1024],
  ["23-crafting-stations/browser-download-20261209T042153.108273073Z-0-Meshy_AI_Chipped_Stone_Block_20261026_texture.glb", "shared_prop_block_d", 2.0, "hero_prop", 1024],
  ["24-containers-props/browser-download-20261208T045019.390635213Z-43-Meshy_AI_Storage_Crate_5_20251128_texture.glb", "shared_prop_crate_a", 0.6, "hero_prop", 1024],
  ["24-containers-props/browser-download-20261209T032352.399523279Z-35-Meshy_AI_Weathered_Wooden_Crates_20261007_texture_remesh_tri.glb", "shared_prop_crates_a", 0.8, "hero_prop", 1024],
  ["24-containers-props/browser-download-20261209T063619.152671707Z-3-Meshy_AI_Ancient_Green_Bottle_20260812_texture.glb", "shared_prop_bottle_a", 0.4, "hero_prop", 1024],
  ["25-resources-materials/browser-download-20261208T092126.160098765Z-29-Meshy_AI_Iron_Ore_20260316_texture.glb", "over_ore_iron_a", 0.7, "hero_prop", 1024],
  ["25-resources-materials/browser-download-20261208T094306.066673071Z-39-Meshy_AI_Neon_Sapphire_Gem_20261130_texture.glb", "over_gem_sapphire_a", 0.4, "hero_prop", 1024],
  ["26-food-cooking/browser-download-20261208T074605.320515198Z-63-Meshy_AI_Twin_Cherries_20260614_texture.glb", "shared_prop_cherries_a", 0.15, "hero_prop", 1024],
  ["26-food-cooking/browser-download-20261209T044254.855778906Z-13-Meshy_AI_Red_Apple_20260614_texture.glb", "shared_prop_apple_a", 0.15, "hero_prop", 1024],
  ["26-food-cooking/browser-download-20261209T050125.078473607Z-22-Meshy_AI_Milk_can_20261102_texture.glb", "shared_prop_milkcan_a", 0.6, "hero_prop", 1024],
  ["00-unsorted/browser-download-20261208T083307.488683861Z-9-Meshy_AI_haystack_20261112_image-to-3d-texture.glb", "over_prop_haystack_a", 2.0, "hero_prop", 1024],
  ["26-food-cooking/browser-download-20261208T060453.008990529Z-1-Meshy_AI_Low_Poly_Pie_Model_20261013_texture.glb", "shared_prop_pie_a", 1.0, "hero_prop", 1024],
  ["/home/hatch/workspace/goals/veyrmarch-game-keep-improving-it/hidden_files/meshy-sidechat6/bridge-decimated-0.7.glb", "over_bridge_stone_a", 3.0, "hero_prop", 1024],
];
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const maxDimOverride = process.argv.find((a) => a.startsWith("--maxdim="))?.slice(9);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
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

for (const [relative, name, scale, cls, maxDim] of assets.filter((a) => !only || a[1] === only)) {
  // Resume: the 12 Dec run was OOM-killed (exit 137) after 6 files on a box with
  // 7 concurrent Blender jobs; a file already shipped is skipped, never re-encoded.
  const dst = join(outDir, `${name}.glb`);
  if (!only && existsSync(dst) && statSync(dst).size > 0) { console.log(`${name}: skip (already shipped, ${statSync(dst).size} bytes)`); continue; }
  const src = relative.startsWith("/") ? relative : join(source, relative);
  await build(src, name, scale, maxDimOverride ? Number(maxDimOverride) : maxDim);
}
