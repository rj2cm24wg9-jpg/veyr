// WEAPONS-01/02 — six Meshy weapons (CC BY 4.0, attribution in CREDITS.md) as held visuals.
// Data only. Game.ts syncGear() clones the loaded scene into the hand (the MESHY-18 pattern), so each
// model keeps its own textured material; they never go through weapons.ts wearGlb, which merges a GLB
// into one vertex-coloured mesh. Nothing here adds item ids, stats, movesets or save data.

export const WEAPONS01_MODEL_DIR = "/models/";

/**
 * How a shipped file (handle foot on y = 0, standing along +y) sits on the held-item frame
 * (built along +y from the grip, the hand at the origin): turned by `rot` (radians, XYZ), sized by
 * `scale`, then moved by `at` (metres).
 */
export interface HeldFit {
  readonly rot: readonly [number, number, number];
  readonly at: readonly [number, number, number];
  readonly scale: number;
}

export interface Weapons01Asset {
  /** Shipped filename in web/public/models/, without .glb. */
  readonly key: string;
  readonly file: string;
  /** Triangles of the shipped file. */
  readonly tris: number;
  /** Existing items that show this model in the right hand. */
  readonly itemIds: readonly string[];
  readonly fit: HeldFit;
  readonly licence: "CC-BY-4.0";
}

export const WEAPONS01: readonly Weapons01Asset[] = [
  {
    // pommel 0–0.10, grip 0.10–0.25, guard 0.25–0.40, blade to 1.00
    key: "shared_weapon_sword_longsword", file: "shared_weapon_sword_longsword.glb", tris: 2881,
    itemIds: ["wpn_iron_sword"], fit: { rot: [0, 0, 0], at: [0, -0.14, 0], scale: 1.1 }, licence: "CC-BY-4.0",
  },
  {
    // the file leans 27° towards -x with its handle foot at x = 0.2: stood upright, the shaft is on x = 0.178
    key: "shared_weapon_mace_dragon", file: "shared_weapon_mace_dragon.glb", tris: 2898,
    itemIds: ["wpn_iron_mace"], fit: { rot: [0, 0, 0], at: [0, -0.16, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
  {
    key: "shared_weapon_spear_stonetipped", file: "shared_weapon_spear_stonetipped.glb", tris: 2850,
    itemIds: ["wpn_iron_spear"], fit: { rot: [0, 0, 0], at: [0, -0.7, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
] as const;

// The second trio (staged on devin/assets-01 at 2e446ea); same contract. The axe's grip was ~3 cm off-axis
// and leaned 4.3 degrees, straightened in Blender 5.3.0 (scripts/weapons01/fix_handle.py).
export const WEAPONS02: readonly Weapons01Asset[] = [
  {
    key: "shared_weapon_sword_oathblade_rusted", file: "shared_weapon_sword_oathblade_rusted.glb", tris: 2898,
    itemIds: ["wpn_steel_sword"], fit: { rot: [0, 0, 0], at: [0, -0.15, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
  {
    key: "shared_tool_axe_hatchet_ironfang", file: "shared_tool_axe_hatchet_ironfang.glb", tris: 2899,
    itemIds: ["wpn_iron_axe"], fit: { rot: [0, 0, 0], at: [0, -0.17, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
  {
    key: "shared_tool_pickaxe_copperfang", file: "shared_tool_pickaxe_copperfang.glb", tris: 2901,
    itemIds: ["wpn_fangbreaker"], fit: { rot: [0, 0, 0], at: [0, -0.15, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
] as const;

const HELD: readonly Weapons01Asset[] = [...WEAPONS01, ...WEAPONS02];

const BY_ITEM: ReadonlyMap<string, Weapons01Asset> = new Map(HELD.flatMap((a) => a.itemIds.map((id) => [id, a] as const)));

/** The held model Game.ts shows for an equipped main-hand item, or null. */
export function resolveWeapons01Held(item: { id: string }): Weapons01Asset | null {
  return BY_ITEM.get(item.id) ?? null;
}

export function weapons01Url(file: string): string {
  return WEAPONS01_MODEL_DIR + file;
}

/** Shipped GLB URLs whose embedded textures are KTX2: models.ts loads these through the KTX2-capable loader. */
export function weapons01Ktx2Urls(): string[] {
  return HELD.map((a) => weapons01Url(a.file));
}
