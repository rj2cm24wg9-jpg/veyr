// MESHY-19 — eight Meshy-library models, recorded CC BY 4.0 (attribution required).
// Licence basis: library-plus-Terms POLICY (Charlie, 11 Dec 2026 14:38), NOT per-file proof.
// No file was matched to its own Meshy source page; see meshy19-pack.md §3.
//
// Data only. The wiring lives in the existing engine files (registry in models.ts, the
// equip-visual code, the scatter / spawn / encounter tables, the homestead prop list);
// see the ⟨ADAPT⟩ hooks in meshy19-pack.md §4. Nothing here adds item ids, stats,
// recipes, drops, AI, combat or save data.

export const MESHY_CREDIT_LINE = 'Model created with Meshy – CC BY 4.0 License';

/** Public URL prefix for shipped GLBs. ⟨ADAPT⟩ match the prefix existing entries use. */
export const MESHY19_MODEL_DIR = '/models/';

export type Meshy19HandSlot = 'handslot.r' | 'handslot.l';

/** A static placement in an EXISTING prop list. Must pass the Hearthfen rule (never worse). */
export type Meshy19Prop = { kind: 'prop'; area: 'homestead' | 'hearthfen' | 'npc_statue' };

export type Meshy19Role =
  /**
   * Held visual on an existing hand slot, for items that ALREADY exist in items.ts.
   * itemIds stays empty until the local agent finds matching ids. If none exist, the
   * fallback world-prop placement is used instead and the gap is recorded.
   */
  | { kind: 'held'; slot: Meshy19HandSlot; itemIds: readonly string[]; fallback: Meshy19Prop }
  /** Visual swap in a spawn table that already exists. No new spawn points. */
  | { kind: 'scatter'; replaces: 'tree' | 'rock' | 'wolf' }
  /** Visual for ONE existing boss/elite encounter slot. No new AI, stats or drops. */
  | { kind: 'encounter'; slot: 'boss_or_elite' }
  | Meshy19Prop;

export interface Meshy19Asset {
  /** Registry key: the shipped filename without .glb. */
  readonly key: string;
  /** Shipped filename in web/public/models/. */
  readonly file: string;
  /** Source under meshy-1500/ (read-only; the local agent prepares the shipped file). */
  readonly sourceFile: string;
  /** Gate class from Docs/art/ASSET_GATE.md. */
  readonly gateClass: 'hero_prop' | 'tree' | 'rock' | 'creature' | 'hero' | 'boss';
  /** Triangles of the shipped LOD0 file, from the MESHY-19 batch sheet. */
  readonly tris: number;
  /** Extra LOD files, nearest to farthest. Only the birch has them. */
  readonly lods?: readonly string[];
  readonly role: Meshy19Role;
  /** Skins / animation clips the shipped file must keep. */
  readonly skins: number;
  readonly animations: number;
  /** 'meshy' = Meshy rig: own clips or static only; never KayKit clips, poseAdventurer or armour grafting. */
  readonly rig: 'none' | 'meshy';
  /** Most instances allowed in the world. Set only where the batch sheet caps it. */
  readonly maxInstances?: number;
  readonly licence: 'CC-BY-4.0';
  readonly licenceBasis: 'library-plus-terms';
}

const RIG = 'meshy' as const;
const LIC = { licence: 'CC-BY-4.0', licenceBasis: 'library-plus-terms' } as const;

export const MESHY19: readonly Meshy19Asset[] = [
  {
    key: 'shared_tool_hammer_builder', file: 'shared_tool_hammer_builder.glb', gateClass: 'hero_prop', tris: 1228,
    sourceFile: '12-melee-weapons/browser-download-20261208T055054.903540979Z-89-Meshy_AI_builder_hammer_prop_lowpoly_20261101_texture.glb',
    // ⟨ADAPT⟩ itemIds: existing hammer/builder-tool ids from items.ts, or leave [] → fallback prop.
    role: { kind: 'held', slot: 'handslot.r', itemIds: [], fallback: { kind: 'prop', area: 'homestead' } },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_weapon_crossbow_a', file: 'shared_weapon_crossbow_a.glb', gateClass: 'hero_prop', tris: 2928,
    sourceFile: '13-ranged-shields/browser-download-20261208T034148.539025432Z-28-Meshy_AI_Create_one_standalone_Crossbow_closely_20260908_texture.glb',
    // ⟨ADAPT⟩ itemIds: existing crossbow ids from items.ts, or leave [] → fallback prop.
    role: { kind: 'held', slot: 'handslot.r', itemIds: [], fallback: { kind: 'prop', area: 'homestead' } },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'over_tree_birch_a', file: 'over_tree_birch_a.glb', gateClass: 'tree', tris: 3035,
    sourceFile: '16-trees-vegetation/browser-download-20261208T221758.060647592Z-51-Meshy_AI_ps1_realistic_birch_tree_20261108_texture.glb',
    lods: ['over_tree_birch_a_lod1.glb', 'over_tree_birch_a_lod2.glb', 'over_tree_birch_a_impostor.glb'],
    role: { kind: 'scatter', replaces: 'tree' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_mob_wolf_a', file: 'shared_mob_wolf_a.glb', gateClass: 'creature', tris: 9857,
    sourceFile: '05-mammals-wildlife/browser-download-20261208T152302.212753110Z-14-Meshy_AI_Low_Poly_Wolf_Model_20261014_animate.glb',
    role: { kind: 'scatter', replaces: 'wolf' },
    skins: 1, animations: 1, rig: RIG, ...LIC,
  },
  {
    // Renamed from npc_guardian_mossmound: check:assets needs region_family_name_variant
    // with a real region (npc is not one); the register class is hero_character (16k).
    key: 'shared_npc_guardian_mossmound', file: 'shared_npc_guardian_mossmound.glb', gateClass: 'hero', tris: 15872,
    sourceFile: '01-player-characters/browser-download-20261208T131159.733179552Z-27-Meshy_AI_Mossmound_Guardian_20261113_texture.glb',
    // Unrigged: NPC/statue only, never a playable hero.
    role: { kind: 'prop', area: 'npc_statue' },
    skins: 0, animations: 0, rig: 'none', maxInstances: 1, ...LIC,
  },
  {
    // Renamed from boss_orc_warlord_ironclad: check:assets needs a real region
    // (boss is not one). Wired to ONE existing elite spawn, the redcap g4 (see
    // MESHY19_WARLORD_SLOT below and MESHY_SLOTS in play/mobs.ts): no boss
    // encounter exists to wear it (Finlay wears the knight body by identity;
    // Boe is a procedural cookie rig).
    key: 'shared_boss_warlord_ironclad', file: 'shared_boss_warlord_ironclad.glb', gateClass: 'boss', tris: 30234,
    sourceFile: '07-bosses-elites/browser-download-20261208T104920.971370150Z-14-Meshy_AI_Ironclad_Orc_Warlord_20261117_animate.glb',
    role: { kind: 'encounter', slot: 'boss_or_elite' },
    skins: 1, animations: 4, rig: RIG, maxInstances: 1, ...LIC,
  },
  {
    key: 'over_rock_boulder_weathered', file: 'over_rock_boulder_weathered.glb', gateClass: 'rock', tris: 2180,
    sourceFile: '18-rocks-cliffs-crystals/browser-download-20261208T232256.819693864Z-20-Meshy_AI_Weathered_Stone_Boulder_20261014_texture.glb',
    role: { kind: 'scatter', replaces: 'rock' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
  {
    key: 'shared_prop_drum_a', file: 'shared_prop_drum_a.glb', gateClass: 'hero_prop', tris: 1792,
    sourceFile: '24-containers-props/browser-download-20261208T065549.674828205Z-40-Meshy_AI_Druml_20250617_texture.glb',
    role: { kind: 'prop', area: 'homestead' },
    skins: 0, animations: 0, rig: 'none', ...LIC,
  },
];

/** itemId → held visual. Built from MESHY19, so it stays empty until itemIds are filled. */
export const MESHY19_HELD: ReadonlyMap<string, { key: string; slot: Meshy19HandSlot }> = new Map(
  MESHY19.flatMap((a) => (a.role.kind === 'held' ? a.role.itemIds.map((id) => [id, { key: a.key, slot: (a.role as { slot: Meshy19HandSlot }).slot }] as const) : [])),
);

/** Held models with no matching item: they ship as their fallback world prop instead. */
export const MESHY19_HELD_FALLBACKS: readonly string[] = MESHY19.filter((a) => a.role.kind === 'held' && a.role.itemIds.length === 0).map((a) => a.key);

export function meshy19Url(file: string): string {
  return MESHY19_MODEL_DIR + file;
}

export function meshy19ByKey(key: string): Meshy19Asset | undefined {
  return MESHY19.find((a) => a.key === key);
}

/**
 * Shipped GLB URLs whose embedded textures are KTX2. models.ts routes these
 * through the KTX2-capable loader (flag-off); same pattern as MESHY-18.
 * The birch impostor is a GLB with a KTX2 texture, so it is listed here
 * (unlike MESHY-18's pine, whose impostor was a standalone .ktx2).
 */
export function meshy19Ktx2Urls(): string[] {
  return MESHY19.flatMap((a) => [meshy19Url(a.file), ...(a.lods ?? []).map(meshy19Url)]);
}

/**
 * The one existing spawn that wears the Ironclad Orc Warlord: the redcap g4 (data/world.ts), overworld deep forest.
 * Visual only. `clips` maps the mob's states onto the model's four own clips (Mixamo rig, no idle/hit/death clip).
 */
export const MESHY19_WARLORD_SLOT = {
  kind: 'redcap', zone: 'over', x: -43, z: 96, size: 1.2,
  file: 'shared_boss_warlord_ironclad.glb',
  clips: { idle: 'Walking', walk: 'Walking', run: 'Running', attack: 'Attack', special: 'Axe_Spin_Attack' },
} as const;
