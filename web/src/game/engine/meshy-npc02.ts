// MESHY-NPC-02 — fifteen Meshy-library NPC models, recorded CC BY 4.0 (attribution required).
// Licence basis: library-plus-Terms POLICY (Charlie, 11 Dec 2026 14:38), NOT per-file proof.
// No file was matched to its own Meshy source page; see CREDITS.md (MESHY-NPC-02 section).
//
// Data only. The wiring lives in the existing engine files (the static placements in
// world/meshy-npc02.ts, the walking bodies in play/npcs.ts via engine/npcdress.ts dressMeshy).
// Nothing here adds item ids, stats, recipes, drops, AI, combat or save data. The five rigged
// models keep their own Meshy clips (never KayKit clips, poseAdventurer or armour grafting);
// the ten static models are placed frozen, the way MESHY-20's exorcist is.
export const MESHY_NPC02_CREDIT_LINE = 'Model created with Meshy – CC BY 4.0 License';

/** Public URL prefix for shipped GLBs. */
export const MESHY_NPC02_MODEL_DIR = '/models/';

export type MeshyNpc02Role =
  /** Visual swap on ONE existing walking NPC def (same stops, lines, dialogue, night behaviour). */
  | { kind: 'walking'; def: string }
  /** Static placement in a village (meshy-npc02.ts). No dialogue, no quest role. */
  | { kind: 'static'; area: 'hearthfen' | 'harrenvale' };

export interface MeshyNpc02Asset {
  /** Registry key: the shipped filename without .glb. */
  readonly key: string;
  /** Shipped filename in web/public/models/. */
  readonly file: string;
  /** Source under meshy-1500/ (read-only; the local agent prepares the shipped file). */
  readonly sourceFile: string;
  /** Triangles of the shipped file, from the MESHY-NPC-02 build report. */
  readonly tris: number;
  /** Skins / animation clips the shipped file keeps. */
  readonly skins: number;
  readonly animations: number;
  /** Animation clip names the shipped file keeps (rigged models only). */
  readonly clips: readonly string[];
  readonly role: MeshyNpc02Role;
  readonly licence: 'CC-BY-4.0';
  readonly licenceBasis: 'library-plus-terms';
}

const LIC = { licence: 'CC-BY-4.0', licenceBasis: 'library-plus-terms' } as const;

export const MESHY_NPC02: readonly MeshyNpc02Asset[] = [
  {
    key: 'shared_npc_forger_a', file: 'shared_npc_forger_a.glb', tris: 10969,
    sourceFile: '02-friendly-npcs/browser-download-20261208T041815.388787563Z-13-Meshy_AI_Whiskerwood_Forger_20261106_animate.glb',
    role: { kind: 'walking', def: 'brannoc' },
    skins: 1, animations: 7,
    clips: ['Running', 'Walking', 'Cheer_with_Both_Hands', 'Confused_Scratch', 'Crouch_Charge_and_Throw', 'Grip_and_Throw_Down', 'Sitting_Clap'],
    ...LIC,
  },
  {
    key: 'shared_npc_mouser_a', file: 'shared_npc_mouser_a.glb', tris: 10971,
    sourceFile: '02-friendly-npcs/browser-download-20261208T041900.163533098Z-15-Meshy_AI_Mineshaft_Mouser_20261122_animate.glb',
    role: { kind: 'walking', def: 'v1' },
    skins: 1, animations: 3, clips: ['Running', 'Walking', 'Wave_One_Hand'], ...LIC,
  },
  {
    key: 'shared_npc_miner_a', file: 'shared_npc_miner_a.glb', tris: 10970,
    sourceFile: '02-friendly-npcs/browser-download-20261208T053459.740959486Z-77-Meshy_AI_Steadfast_Miner_20261109_animate.glb',
    role: { kind: 'walking', def: 'v3' },
    skins: 1, animations: 5,
    clips: ['Running', 'Walking', 'Crawl_and_Look_Back', 'Prone_Reach_Help', 'SideLying_Reach_Help'], ...LIC,
  },
  {
    key: 'shared_npc_lumber_a', file: 'shared_npc_lumber_a.glb', tris: 8454,
    sourceFile: '02-friendly-npcs/browser-download-20261208T042021.208418782Z-18-Meshy_AI_Lumber_Carrier_20251224_animate.glb',
    role: { kind: 'walking', def: 'aldo' },
    skins: 1, animations: 5, clips: ['Running', 'Walking', 'Attack', 'Dead', 'Walk_Backward'], ...LIC,
  },
  {
    key: 'shared_npc_outrider_a', file: 'shared_npc_outrider_a.glb', tris: 9394,
    sourceFile: '02-friendly-npcs/browser-download-20261208T042126.888822227Z-21-Meshy_AI_The_Wandering_Outrider_20260830_animate.glb',
    role: { kind: 'walking', def: 'hob' },
    skins: 1, animations: 3, clips: ['Running', 'Walking', 'Idle_3'], ...LIC,
  },
  {
    key: 'shared_npc_barmaid_a', file: 'shared_npc_barmaid_a.glb', tris: 11000,
    sourceFile: '02-friendly-npcs/browser-download-20261208T001913.790134507Z-7-Meshy_AI_a_barmaid_model_PS2_graphics_20251231_texture.glb',
    // NPC-RIG-05: rigged for free in Blender (scripts/blender/rig-meshy-npc.py, rigs/barmaid.json); the static barmaid is gone,
    // the body now walks Wenna's market rounds and takes its clips from the shared donors at load.
    role: { kind: 'walking', def: 'wenna' },
    skins: 1, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_ironforger_a', file: 'shared_npc_ironforger_a.glb', tris: 10999,
    sourceFile: '02-friendly-npcs/browser-download-20261208T041648.475395453Z-9-Meshy_AI_The_Iron_Forger_20261207_texture.glb',
    role: { kind: 'static', area: 'harrenvale' },
    skins: 0, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_warden_a', file: 'shared_npc_warden_a.glb', tris: 11000,
    sourceFile: '02-friendly-npcs/browser-download-20261208T041841.478381233Z-14-Meshy_AI_Whiskerwarden_20260820_texture.glb',
    role: { kind: 'static', area: 'harrenvale' },
    skins: 0, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_jovial_a', file: 'shared_npc_jovial_a.glb', tris: 11000,
    sourceFile: '02-friendly-npcs/browser-download-20261208T041958.817445608Z-17-Meshy_AI_The_Jovial_Craftsman_20261005_texture_remesh_tri.glb',
    // NPC-RIG-02: rigged for free in Blender (scripts/blender/rig-meshy-npc.py); the T-posed statue is gone,
    // he walks as Corrin the Trader with clips retargeted at load (Walking/Running/Idle_11, Talk)
    role: { kind: 'walking', def: 'corrin' },
    skins: 1, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_weary_a', file: 'shared_npc_weary_a.glb', tris: 10999,
    sourceFile: '02-friendly-npcs/browser-download-20261208T135059.557928376Z-33-Meshy_AI_The_Weary_Peasant_20261207_texture.glb',
    // NPC-RIG-03: rigged for free in Blender (scripts/blender/rig-meshy-npc.py, rigs/weary.json); the static peasant is gone,
    // the body now walks Old Penn's rounds and takes its clips from the shared donors at load.
    role: { kind: 'walking', def: 'penn' },
    skins: 1, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_maiden_a', file: 'shared_npc_maiden_a.glb', tris: 4297,
    sourceFile: '02-friendly-npcs/browser-download-20261208T051408.763692345Z-61-Meshy_AI_Village_Maiden_T_Pose_20261120_texture.glb',
    // rigged for free in Blender like the peasant (scripts/blender/fix-maiden-sleeves.py, rigs/maiden.json); she is the miner's wife now
    role: { kind: 'walking', def: 'miners_wife' },
    skins: 1, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_forest_a', file: 'shared_npc_forest_a.glb', tris: 4187,
    sourceFile: '02-friendly-npcs/browser-download-20261208T052413.869207160Z-68-Meshy_AI_Forest_Villager_T_Pose_20261120_texture.glb',
    role: { kind: 'static', area: 'hearthfen' },
    skins: 0, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_apprentice_a', file: 'shared_npc_apprentice_a.glb', tris: 4255,
    sourceFile: '02-friendly-npcs/browser-download-20261208T055713.622210850Z-94-Meshy_AI_Forest_Apprentice_20261120_texture.glb',
    role: { kind: 'static', area: 'hearthfen' },
    skins: 0, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_ironbound_a', file: 'shared_npc_ironbound_a.glb', tris: 4304,
    sourceFile: '02-friendly-npcs/browser-download-20261208T122701.284205521Z-7-Meshy_AI_The_Ironbound_Blacksmith_20261007_texture.glb',
    role: { kind: 'static', area: 'harrenvale' },
    skins: 0, animations: 0, clips: [], ...LIC,
  },
  {
    key: 'shared_npc_friar_a', file: 'shared_npc_friar_a.glb', tris: 3841,
    sourceFile: '00-unsorted/browser-download-20261208T113248.926038578Z-27-Meshy_AI_The_Humble_Friar_20261110_texture.glb',
    // NPC-RIG-04: rigged for free in Blender (scripts/blender/rig-meshy-npc.py, rigs/friar.json); the static friar is gone,
    // the body now walks Brother Ivo's rounds by the church and takes its clips from the shared donors at load.
    role: { kind: 'walking', def: 'ivo' },
    skins: 1, animations: 0, clips: [], ...LIC,
  },
];

export function meshyNpc02Url(file: string): string {
  return MESHY_NPC02_MODEL_DIR + file;
}

export function meshyNpc02ByKey(key: string): MeshyNpc02Asset | undefined {
  return MESHY_NPC02.find((a) => a.key === key);
}

/**
 * Shipped GLB URLs whose embedded textures are KTX2. models.ts routes these
 * through the KTX2-capable loader (flag-off); same pattern as MESHY-18/19/20.
 */
export function meshyNpc02Ktx2Urls(): string[] {
  return MESHY_NPC02.map((a) => meshyNpc02Url(a.file));
}
