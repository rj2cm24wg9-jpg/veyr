// MESHY-18 — eight Meshy free-library models, licensed CC BY 4.0 (attribution required).
// Data only. The wiring lives in the existing engine files (models.ts KTX2 routing,
// the equip-visual code in Game.ts, and the Game.ts world-prop placements).
// Nothing here adds item ids, stats, AI, combat or save data.

export const MESHY_CREDIT_LINE = 'Model created with Meshy – CC BY 4.0 License';

/** Public URL prefix for shipped GLBs (same prefix the existing model entries use). */
export const MESHY18_MODEL_DIR = '/models/';

export type HandSlot = 'handslot.r' | 'handslot.l';

export type Meshy18Role =
  /** Visual attached to an existing hand slot when one of these items is equipped. */
  | { kind: 'held'; slot: HandSlot; itemIds: readonly string[] }
  /** Swaps the visual in a spawn table that already exists. No new spawn points. */
  | { kind: 'scatter'; replaces: 'tree' | 'rock' | 'chest' }
  /** Visual for an existing mining node type. */
  | { kind: 'node'; node: 'amethyst' }
  /** Static set dressing. Placement must pass the Hearthfen perf rule (never worse). */
  | { kind: 'prop'; area: 'homestead' | 'hearthfen' };

export interface Meshy18Asset {
  /** Registry key: the shipped filename without .glb. */
  readonly key: string;
  /** Shipped filename in web/public/models/. */
  readonly file: string;
  /** Gate class from Docs/art/ASSET_GATE.md. */
  readonly gateClass: 'hero_prop' | 'tree' | 'rock';
  /** Triangles of the shipped LOD0 file, from the MESHY-18 batch sheet. */
  readonly tris: number;
  /** Extra LOD files, nearest to farthest. Only the pine has them. GLBs only — the impostor is a KTX2 texture, see below. */
  readonly lods?: readonly string[];
  /** KTX2 impostor texture for a `far` model (gate `lod` rule). Not a GLB: never put it in `lods`. */
  readonly impostor?: string;
  readonly role: Meshy18Role;
  /** Never CC0. Re-confirm per file against plan history before shipping. */
  readonly licence: 'CC-BY-4.0';
}

export const MESHY18: readonly Meshy18Asset[] = [
  {
    key: 'shared_shield_round_wood', file: 'shared_shield_round_wood.glb', gateClass: 'hero_prop', tris: 312,
    role: { kind: 'held', slot: 'handslot.l', itemIds: ['arm_stump_shield', 'arm_home_bronze_shield'] }, licence: 'CC-BY-4.0',
  },
  {
    key: 'over_tree_pine_solitary', file: 'over_tree_pine_solitary.glb', gateClass: 'tree', tris: 718,
    lods: ['over_tree_pine_solitary_lod1.glb', 'over_tree_pine_solitary_lod2.glb'],
    impostor: 'over_tree_pine_solitary_impostor.ktx2',
    role: { kind: 'scatter', replaces: 'tree' }, licence: 'CC-BY-4.0',
  },
  {
    key: 'over_rock_cluster_a', file: 'over_rock_cluster_a.glb', gateClass: 'rock', tris: 2015,
    role: { kind: 'scatter', replaces: 'rock' }, licence: 'CC-BY-4.0',
  },
  {
    key: 'over_crystal_amethyst_a', file: 'over_crystal_amethyst_a.glb', gateClass: 'rock', tris: 2300,
    role: { kind: 'node', node: 'amethyst' }, licence: 'CC-BY-4.0',
  },
  {
    key: 'shared_prop_lantern_rustic', file: 'shared_prop_lantern_rustic.glb', gateClass: 'hero_prop', tris: 624,
    role: { kind: 'prop', area: 'homestead' }, licence: 'CC-BY-4.0',
  },
  {
    key: 'shared_prop_chest_woodland', file: 'shared_prop_chest_woodland.glb', gateClass: 'hero_prop', tris: 1479,
    role: { kind: 'scatter', replaces: 'chest' }, licence: 'CC-BY-4.0',
  },
] as const;

/** itemId → held visual. Built from MESHY18 so there is one source of truth. */
export const MESHY18_HELD: ReadonlyMap<string, { key: string; slot: HandSlot }> = new Map(
  MESHY18.flatMap((a) => {
    const r = a.role;
    return r.kind === 'held' ? r.itemIds.map((id) => [id, { key: a.key, slot: r.slot }] as const) : [];
  }),
);

/**
 * The held visual Game.ts shows for an equipped item, or null.

 * Shield only, by moveset (every shield-moveset item gets the round shield).
 * The axe and pickaxe moved to WEAPONS-01/02 (weapons01.ts) on main. This is the one lookup both Game.ts and the wiring test use.
 */
export function resolveMeshy18Held(item: { id: string; family: string; moveset: string }): { key: string; slot: HandSlot } | null {
  // only the wooden shields: iron and steel keep their own models (weapons.ts), so a better shield looks better
  const wood = MESHY18.find((a) => a.key === 'shared_shield_round_wood');
  return wood?.role.kind === 'held' && wood.role.itemIds.includes(item.id) ? { key: wood.key, slot: 'handslot.l' } : null;
}

export function meshy18Url(file: string): string {
  return MESHY18_MODEL_DIR + file;
}

export function meshy18ByKey(key: string): Meshy18Asset | undefined {
  return MESHY18.find((a) => a.key === key);
}

/**
 * Shipped GLB URLs whose embedded textures are KTX2. models.ts routes these
 * through the KTX2-capable loader (flag-off); the impostor is a standalone
 * .ktx2 texture, not a GLB, so it is not listed here.
 */
export function meshy18Ktx2Urls(): string[] {
  return MESHY18.flatMap((a) => [meshy18Url(a.file), ...(a.lods ?? []).map(meshy18Url)]);
}
