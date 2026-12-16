// TOOLKIT-01 — three CC0 environmental assets (Poly Haven), processed by the
// reusable pipeline in tools/asset-pipeline/ (shared blender-pipeline.py +
// glTF-Transform optimise + Khronos glTF Validator). All CC0-1.0, no
// attribution required; sources recorded in Docs/art/ASSET_REGISTER.csv.
//
// Data only. The wiring lives in the existing engine files (KTX2 routing in
// models.ts, placements in Game.ts init() next to the MESHY-19 props).
// Nothing here adds item ids, stats, recipes, drops, AI, combat or save data.
// LOD1/LOD2/impostor files are staged beside LOD0 for the future G-12b
// runtime LOD system — the game loads LOD0 only today (no THREE.LOD
// swapping exists yet), same status as the shipped birch.

export const TOOLKIT_MODEL_DIR = '/models/';

export interface ToolkitAsset {
  /** Registry key: the shipped filename without .glb. */
  readonly key: string;
  /** Shipped filename in web/public/models/. */
  readonly file: string;
  /** Gate class from Docs/art/ASSET_GATE.md. */
  readonly gateClass: 'rock' | 'tree';
  /** Triangles of the shipped LOD0 file, from tools/asset-pipeline/reports/. */
  readonly tris: number;
  /** Extra LOD files, nearest to farthest. The tree also has an impostor. */
  readonly lods?: readonly string[];
  /** Existing world node the placement reuses (no new spawn points). */
  readonly placement: 'stone_1' | 'stone_2' | 'wood_3';
  readonly licence: 'CC0-1.0';
  readonly sourceUrl: string;
}

const LIC = { licence: 'CC0-1.0' } as const;

export const TOOLKIT_ASSETS: readonly ToolkitAsset[] = [
  {
    key: 'over_rock_boulder_namaqualand', file: 'over_rock_boulder_namaqualand.glb', gateClass: 'rock', tris: 4898,
    lods: ['over_rock_boulder_namaqualand_lod1.glb', 'over_rock_boulder_namaqualand_lod2.glb'],
    placement: 'stone_1', ...LIC, sourceUrl: 'https://polyhaven.com/a/namaqualand_boulder_02',
  },
  {
    key: 'over_rock_boulder_namaqualand3', file: 'over_rock_boulder_namaqualand3.glb', gateClass: 'rock', tris: 4537,
    lods: ['over_rock_boulder_namaqualand3_lod1.glb', 'over_rock_boulder_namaqualand3_lod2.glb'],
    placement: 'stone_2', ...LIC, sourceUrl: 'https://polyhaven.com/a/namaqualand_boulder_03',
  },
  {
    key: 'over_tree_deadwood_a', file: 'over_tree_deadwood_a.glb', gateClass: 'tree', tris: 9143,
    lods: ['over_tree_deadwood_a_lod1.glb', 'over_tree_deadwood_a_lod2.glb', 'over_tree_deadwood_a_impostor.glb'],
    placement: 'wood_3', ...LIC, sourceUrl: 'https://polyhaven.com/a/dead_tree_trunk_02',
  },
];

export function toolkitUrl(file: string): string {
  return TOOLKIT_MODEL_DIR + file;
}

export function toolkitByKey(key: string): ToolkitAsset | undefined {
  return TOOLKIT_ASSETS.find((a) => a.key === key);
}

/**
 * Shipped GLB URLs whose embedded textures are KTX2. models.ts routes these
 * through the KTX2-capable loader; same pattern as meshy19Ktx2Urls().
 */
export function toolkitKtx2Urls(): string[] {
  return TOOLKIT_ASSETS.flatMap((a) => [toolkitUrl(a.file), ...(a.lods ?? []).map(toolkitUrl)]);
}
