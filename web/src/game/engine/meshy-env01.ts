// MESHY-ENV-01 — 38 Meshy-library buildings/environment models, recorded CC BY 4.0
// (attribution required). Licence basis: library-plus-Terms POLICY (Charlie,
// 11 Dec 2026 14:38), NOT per-file proof. No file was matched to its own Meshy
// source page; see Docs/art/RIGHTS_MESHY_ENV01.md.
//
// Data only. The placement code lives in web/src/game/world/meshy-env01.ts
// (Medium/High only; Low adds nothing). Nothing here adds item ids, stats,
// recipes, drops, AI, combat or save data. Tris are the shipped LOD0 numbers
// measured by the gate's own readGlb (see hidden_files/meshy-sidechat6/).
// Four crystal/rock formations are gate class 'rock' (<=5,000), not hero_prop:
// they are rocks/crystals, matching the MESHY-19 crystal-boulder precedent.
// (A fifth, the "Emerald Duchess", turned out to be a woman in a green gown —
// a character, not a crystal — and was removed from this batch for the NPCs
// stream; see the visual check in hidden_files/meshy-sidechat6/.)
// The Emerald Bone Guardian was Blender-decimated 0.6 (4,797 -> ~2,878 tris)
// under the 12 Dec 20:59 decimation approval, with a visual + texture proof.

import { MESHY_CREDIT_LINE } from "./meshy19.ts";

export const MESHYENV01_MODEL_DIR = '/models/';

export type MeshyEnv01Role =
  | { kind: 'scatter'; replaces: 'tree' }
  | { kind: 'prop'; area: 'hearthfen' };

export interface MeshyEnv01Asset {
  /** Registry key: the shipped filename without .glb. */
  readonly key: string;
  /** Shipped filename in web/public/models/. */
  readonly file: string;
  /** Source under meshy-1500/ (read-only; the local agent prepares the shipped file). */
  readonly sourceFile: string;
  /** Gate class from Docs/art/ASSET_GATE.md. */
  readonly gateClass: 'hero_prop' | 'tree' | 'rock';
  /** Triangles of the shipped LOD0 file, measured by the gate's readGlb. */
  readonly tris: number;
  /** Extra LOD files, nearest to farthest. Only the trees have them. */
  readonly lods?: readonly string[];
  readonly role: MeshyEnv01Role;
  readonly skins: number;
  readonly animations: number;
  readonly rig: 'none';
  readonly licence: 'CC-BY-4.0';
  readonly licenceBasis: 'library-plus-terms';
}

const LIC = { licence: 'CC-BY-4.0', licenceBasis: 'library-plus-terms' } as const;

export const MESHYENV01: readonly MeshyEnv01Asset[] = [
  {
    key: 'over_tree_apple_a', file: 'over_tree_apple_a.glb', gateClass: 'tree', tris: 3073,
    sourceFile: '16-trees-vegetation/browser-download-20261208T223531.976758917Z-2-Meshy_AI_apple_tree_mature_lowpoly_20260719_texture_remesh_tri.glb',
    lods: ['over_tree_apple_a_lod1.glb', 'over_tree_apple_a_lod2.glb', 'over_tree_apple_a_impostor.glb'],
    role: { kind: 'scatter', replaces: 'tree' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_tree_verdant_a', file: 'over_tree_verdant_a.glb', gateClass: 'tree', tris: 9315,
    sourceFile: '16-trees-vegetation/browser-download-20261208T222541.494379414Z-0-Meshy_AI_Verdant_Tree_20260728_texture_remesh_tri.glb',
    lods: ['over_tree_verdant_a_lod1.glb', 'over_tree_verdant_a_lod2.glb', 'over_tree_verdant_a_impostor.glb'],
    role: { kind: 'scatter', replaces: 'tree' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_tree_shrine_a', file: 'over_tree_shrine_a.glb', gateClass: 'tree', tris: 2899,
    sourceFile: '20-buildings/browser-download-20261208T223137.710841988Z-1-Meshy_AI_Shrine_Tree_20260618_image-to-3d-texture_remesh_tri.glb',
    lods: ['over_tree_shrine_a_lod1.glb', 'over_tree_shrine_a_lod2.glb', 'over_tree_shrine_a_impostor.glb'],
    role: { kind: 'scatter', replaces: 'tree' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crop_raspberry_a', file: 'over_crop_raspberry_a.glb', gateClass: 'hero_prop', tris: 820,
    sourceFile: '17-shrubs-crops-plants/browser-download-20261208T061127.520898337Z-6-Meshy_AI_Raspberry_20261013_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crop_carrot_a', file: 'over_crop_carrot_a.glb', gateClass: 'hero_prop', tris: 404,
    sourceFile: '17-shrubs-crops-plants/browser-download-20261208T062546.206859271Z-15-Meshy_AI_Fresh_Carrot_20261125_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crop_potato_a', file: 'over_crop_potato_a.glb', gateClass: 'hero_prop', tris: 102,
    sourceFile: '17-shrubs-crops-plants/browser-download-20261208T063958.997134969Z-26-Meshy_AI_Peeled_Potato_20261113_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crop_onion_a', file: 'over_crop_onion_a.glb', gateClass: 'hero_prop', tris: 2934,
    sourceFile: '17-shrubs-crops-plants/browser-download-20261208T231552.018278331Z-16-Meshy_AI_onion_mature_lowpoly_20260717_texture_remesh_tri.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crop_garlic_a', file: 'over_crop_garlic_a.glb', gateClass: 'hero_prop', tris: 2944,
    sourceFile: '17-shrubs-crops-plants/browser-download-20261208T231711.052426686Z-17-Meshy_AI_garlic_mature_lowpoly_20260717_texture_remesh_tri.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crop_grapevine_a', file: 'over_crop_grapevine_a.glb', gateClass: 'hero_prop', tris: 2515,
    sourceFile: '17-shrubs-crops-plants/browser-download-20261208T232033.367065760Z-19-Meshy_AI_mature_grapevine_crop_2800poly_20261113_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crystal_amethyst_a', file: 'over_crystal_amethyst_a.glb', gateClass: 'rock', tris: 3091,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T040534.144780143Z-48-Meshy_AI_cut_purple_amethyst_gemstone_faceted_20260421_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crystal_inferno_a', file: 'over_crystal_inferno_a.glb', gateClass: 'rock', tris: 4253,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T045927.463333717Z-49-Meshy_AI_Inferno_Crystal_20260918_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crystal_teal_a', file: 'over_crystal_teal_a.glb', gateClass: 'rock', tris: 3999,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T093759.574989272Z-36-Meshy_AI_Teal_Crystal_Cluster_20261021_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_crystal_yellow_a', file: 'over_crystal_yellow_a.glb', gateClass: 'hero_prop', tris: 418,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T075255.190169810Z-67-Meshy_AI_crystal_gem_yellow_400p_20261103_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_rock_bricks_a', file: 'over_rock_bricks_a.glb', gateClass: 'hero_prop', tris: 949,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T090425.451583505Z-20-Meshy_AI_Stacked_Bricks_20261103_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_rock_guardian_a', file: 'over_rock_guardian_a.glb', gateClass: 'hero_prop', tris: 2878,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T060222.406829528Z-97-Meshy_AI_Emerald_Bone_Guardian_20261030_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_rock_cave_a', file: 'over_rock_cave_a.glb', gateClass: 'rock', tris: 3768,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T233109.625590982Z-22-Meshy_AI_Verdant_Cave_Entrance_20261017_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_prop_posts_a', file: 'over_prop_posts_a.glb', gateClass: 'hero_prop', tris: 2166,
    sourceFile: '20-buildings/browser-download-20261208T081715.301899174Z-3-Meshy_AI_wooden_post_set_of_various_game_asset_20261108_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_bed_a', file: 'shared_prop_bed_a.glb', gateClass: 'hero_prop', tris: 266,
    sourceFile: '22-furniture-interior/browser-download-20261208T044913.031881659Z-42-Meshy_AI_Rustic_Fantasy_Bed_20261122_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_bed_b', file: 'shared_prop_bed_b.glb', gateClass: 'hero_prop', tris: 1062,
    sourceFile: '22-furniture-interior/browser-download-20261209T015655.730963769Z-1-Meshy_AI_Rustic_Timber_Bed_20260817_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_bowl_a', file: 'shared_prop_bowl_a.glb', gateClass: 'hero_prop', tris: 202,
    sourceFile: '22-furniture-interior/browser-download-20261208T054808.042920545Z-86-Meshy_AI_Rustic_Wooden_Bowl_20261122_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_gateway_a', file: 'shared_prop_gateway_a.glb', gateClass: 'hero_prop', tris: 1846,
    sourceFile: '22-furniture-interior/browser-download-20261209T010931.834418041Z-7-Meshy_AI_Rustic_Timber_Gateway_20260913_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_forge_a', file: 'shared_prop_forge_a.glb', gateClass: 'hero_prop', tris: 1923,
    sourceFile: '23-crafting-stations/browser-download-20261208T040223.443654931Z-46-Meshy_AI_Volcanic_Forge_20261107_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_block_a', file: 'shared_prop_block_a.glb', gateClass: 'hero_prop', tris: 2626,
    sourceFile: '23-crafting-stations/browser-download-20261209T030422.287517640Z-28-Meshy_AI_Butcher_s_Block_Table_20261009_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_block_b', file: 'shared_prop_block_b.glb', gateClass: 'hero_prop', tris: 208,
    sourceFile: '23-crafting-stations/browser-download-20261208T091228.209309323Z-24-Meshy_AI_Stone_Block_Lowpoly_20261011_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_block_c', file: 'shared_prop_block_c.glb', gateClass: 'hero_prop', tris: 208,
    sourceFile: '23-crafting-stations/browser-download-20261208T090611.482730656Z-21-Meshy_AI_Rugged_Stone_Block_20261023_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_block_d', file: 'shared_prop_block_d.glb', gateClass: 'hero_prop', tris: 512,
    sourceFile: '23-crafting-stations/browser-download-20261209T042153.108273073Z-0-Meshy_AI_Chipped_Stone_Block_20261026_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_crate_a', file: 'shared_prop_crate_a.glb', gateClass: 'hero_prop', tris: 1500,
    sourceFile: '24-containers-props/browser-download-20261208T045019.390635213Z-43-Meshy_AI_Storage_Crate_5_20251128_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_crates_a', file: 'shared_prop_crates_a.glb', gateClass: 'hero_prop', tris: 2463,
    sourceFile: '24-containers-props/browser-download-20261209T032352.399523279Z-35-Meshy_AI_Weathered_Wooden_Crates_20261007_texture_remesh_tri.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_bottle_a', file: 'shared_prop_bottle_a.glb', gateClass: 'hero_prop', tris: 1658,
    sourceFile: '24-containers-props/browser-download-20261209T063619.152671707Z-3-Meshy_AI_Ancient_Green_Bottle_20260812_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_ore_iron_a', file: 'over_ore_iron_a.glb', gateClass: 'hero_prop', tris: 3000,
    sourceFile: '25-resources-materials/browser-download-20261208T092126.160098765Z-29-Meshy_AI_Iron_Ore_20260316_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_gem_sapphire_a', file: 'over_gem_sapphire_a.glb', gateClass: 'hero_prop', tris: 1108,
    sourceFile: '25-resources-materials/browser-download-20261208T094306.066673071Z-39-Meshy_AI_Neon_Sapphire_Gem_20261130_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_cherries_a', file: 'shared_prop_cherries_a.glb', gateClass: 'hero_prop', tris: 314,
    sourceFile: '26-food-cooking/browser-download-20261208T074605.320515198Z-63-Meshy_AI_Twin_Cherries_20260614_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_apple_a', file: 'shared_prop_apple_a.glb', gateClass: 'hero_prop', tris: 314,
    sourceFile: '26-food-cooking/browser-download-20261209T044254.855778906Z-13-Meshy_AI_Red_Apple_20260614_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_milkcan_a', file: 'shared_prop_milkcan_a.glb', gateClass: 'hero_prop', tris: 298,
    sourceFile: '26-food-cooking/browser-download-20261209T050125.078473607Z-22-Meshy_AI_Milk_can_20261102_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_prop_haystack_a', file: 'over_prop_haystack_a.glb', gateClass: 'hero_prop', tris: 2650,
    sourceFile: '00-unsorted/browser-download-20261208T083307.488683861Z-9-Meshy_AI_haystack_20261112_image-to-3d-texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_pie_a', file: 'shared_prop_pie_a.glb', gateClass: 'hero_prop', tris: 1050,
    sourceFile: '26-food-cooking/browser-download-20261208T060453.008990529Z-1-Meshy_AI_Low_Poly_Pie_Model_20261013_texture.glb',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_bridge_stone_a', file: 'over_bridge_stone_a.glb', gateClass: 'hero_prop', tris: 2880,
    sourceFile: 'BRIDGE_DECIMATED',
    role: { kind: 'prop', area: 'hearthfen' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
];

export function meshyEnv01Url(file: string): string {
  return MESHYENV01_MODEL_DIR + file;
}

export function meshyEnv01ByKey(key: string): MeshyEnv01Asset | undefined {
  return MESHYENV01.find((a) => a.key === key);
}

/** Shipped GLB URLs whose embedded textures are KTX2 (routed through the
 * KTX2-capable loader; same pattern as MESHY-19). */
export function meshyEnv01Ktx2Urls(): string[] {
  return MESHYENV01.flatMap((a) => [meshyEnv01Url(a.file), ...(a.lods ?? []).map(meshyEnv01Url)]);
}

export { MESHY_CREDIT_LINE };
