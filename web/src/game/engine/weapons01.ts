// WEAPONS-01 — three Meshy weapons (CC BY 4.0, attribution in CREDITS.md) as held visuals.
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
    itemIds: ["wpn_iron_sword"], fit: { rot: [0, 0, 0], at: [0, -0.19, 0], scale: 1.1 }, licence: "CC-BY-4.0",
  },
  {
    // the file leans 27° towards -x with its handle foot at x = 0.2: stood upright, the shaft is on x = 0.178
    key: "shared_weapon_mace_dragon", file: "shared_weapon_mace_dragon.glb", tris: 2898,
    itemIds: ["wpn_iron_mace"], fit: { rot: [0, 0, 0], at: [0, -0.12, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
  {
    key: "shared_weapon_spear_stonetipped", file: "shared_weapon_spear_stonetipped.glb", tris: 2850,
    itemIds: ["wpn_iron_spear"], fit: { rot: [0, 0, 0], at: [0, -0.4, 0], scale: 1 }, licence: "CC-BY-4.0",
  },
] as const;

const BY_ITEM: ReadonlyMap<string, Weapons01Asset> = new Map(WEAPONS01.flatMap((a) => a.itemIds.map((id) => [id, a] as const)));

/** The held model Game.ts shows for an equipped main-hand item, or null. */
export function resolveWeapons01Held(item: { id: string }): Weapons01Asset | null {
  return BY_ITEM.get(item.id) ?? null;
}

export function weapons01Url(file: string): string {
  return WEAPONS01_MODEL_DIR + file;
}

/** Shipped GLB URLs whose embedded textures are KTX2: models.ts loads these through the KTX2-capable loader. */
export function weapons01Ktx2Urls(): string[] {
  return WEAPONS01.map((a) => weapons01Url(a.file));
}
